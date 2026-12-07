#!/usr/bin/env python3
"""The optional "AI pack": an open-source language model that runs on this computer, offline, after a one-time download.

    python ai_pack.py status            # what is installed (JSON)
    python ai_pack.py install           # download the model and the program that runs it (needs internet this one time)
    python ai_pack.py install --model-only

What it fetches (nothing else is ever downloaded, and nothing is sent anywhere):
  * the model  - Qwen3-4B-Instruct-2507 (Alibaba Cloud, Apache-2.0 licence), 4-bit GGUF, about 2.5 GB, from Hugging Face,
                 pinned to one revision and checked against its SHA-256 before use;
  * the runner - llama.cpp's own "llama-server" (MIT licence) from the llama.cpp releases on GitHub (Windows only; checked
                 against the SHA-256 GitHub publishes for the file when it gives one).
Both go into the Stellura folder (models/ and runtime/ai/). A download that is cut off is resumed the next time.
The model never sees your rows and never produces a number: see ai_api.py.
"""
import hashlib
import json
import os
import shutil
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

BASE = Path(__file__).resolve().parent
MODELS_DIR = Path(os.environ.get("STELLURA_MODELS_DIR") or BASE / "models")
RUNNER_DIR = Path(os.environ.get("STELLURA_RUNNER_DIR") or BASE / "runtime" / "ai")
IS_WIN = os.name == "nt"
RUNNER_EXE = "llama-server.exe" if IS_WIN else "llama-server"

MODEL = {
    "name": "Qwen3-4B-Instruct-2507",
    "file": "Qwen3-4B-Instruct-2507-Q4_K_M.gguf",
    "url": "https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf",
    "size": 2497281120,
    "sha256": "3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597",
    "licence": "Apache-2.0",
    "min_ram_gb": 6,
}
RELEASES_API = "https://api.github.com/repos/ggml-org/llama.cpp/releases/latest"
RUNNER_ASSET = r"llama-.*-bin-win-cpu-x64\.zip$"
RUNNER_ASSET_FALLBACK = r"llama-.*-bin-win-avx2-x64\.zip$"
UA = {"User-Agent": "Stellura-AI-pack"}


def say(*a):
    print(*a, flush=True)


def model_file():
    return MODELS_DIR / MODEL["file"]


def runner_file():
    return RUNNER_DIR / RUNNER_EXE


def sha256_of(path, step=1 << 22):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            b = f.read(step)
            if not b:
                return h.hexdigest()
            h.update(b)


def status():
    m = model_file()
    return {"model": MODEL["name"], "model_file": str(m), "model_installed": m.is_file() and m.stat().st_size == MODEL["size"],
            "runner_file": str(runner_file()), "runner_installed": runner_file().is_file(),
            "download_mb": round(MODEL["size"] / 1048576), "licence": MODEL["licence"]}


def ram_gb():
    """Total memory in GB, or None if it cannot be read."""
    try:
        if IS_WIN:
            import ctypes

            class MS(ctypes.Structure):
                _fields_ = [("l", ctypes.c_ulong), ("load", ctypes.c_ulong), ("tp", ctypes.c_ulonglong), ("ap", ctypes.c_ulonglong),
                            ("tpf", ctypes.c_ulonglong), ("apf", ctypes.c_ulonglong), ("tv", ctypes.c_ulonglong), ("av", ctypes.c_ulonglong),
                            ("ae", ctypes.c_ulonglong)]
            s = MS(); s.l = ctypes.sizeof(MS)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(s))
            return s.tp / 2 ** 30
        return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 2 ** 30
    except Exception:
        return None


def _open(url, start=0):
    req = urllib.request.Request(url, headers=dict(UA, **({"Range": f"bytes={start}-"} if start else {})))
    return urllib.request.urlopen(req, timeout=60)


def download(url, dest, size, sha256=None, label="download", opener=_open):
    """Download url to dest (resuming dest.part if it is there), check its size and SHA-256, then rename. Prints progress."""
    dest = Path(dest); dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_name(dest.name + ".part")
    if dest.is_file() and dest.stat().st_size == size and (not sha256 or sha256_of(dest) == sha256):
        say(f"{label}: already downloaded")
        return dest
    have = part.stat().st_size if part.exists() else 0
    if have > size:
        part.unlink(); have = 0
    last = -1; t0 = time.time(); got0 = have
    for attempt in range(6):
        try:
            if have < size:
                with opener(url, have) as r:
                    if have and getattr(r, "status", 206) == 200:        # the server ignored the range: start again
                        have = 0
                    with open(part, "ab" if have else "wb") as f:
                        while True:
                            b = r.read(1 << 20)
                            if not b:
                                break
                            f.write(b); have += len(b)
                            pct = int(have * 100 / size)
                            if pct >= last + 5:
                                last = pct - pct % 5
                                rate = (have - got0) / max(1e-6, time.time() - t0) / 1048576
                                say(f"{label}: {pct}%  ({have // 1048576} of {size // 1048576} MB, {rate:.1f} MB/s)")
            if have == size:
                break
        except Exception as e:                                           # a dropped connection: wait and carry on from where it stopped
            say(f"{label}: connection problem ({e.__class__.__name__}); trying again ...")
            time.sleep(min(30, 3 * (attempt + 1)))
            have = part.stat().st_size if part.exists() else 0
    if have != size:
        raise RuntimeError(f"{label}: the download did not finish (got {have} of {size} bytes). Run the AI pack set-up again to carry on.")
    say(f"{label}: checking the file ...")
    if sha256 and sha256_of(part) != sha256:
        part.unlink()
        raise RuntimeError(f"{label}: the downloaded file is damaged or not the expected one (checksum differs). It was removed; run the set-up again.")
    os.replace(part, dest)
    return dest


def _json(url):
    with _open(url) as r:
        return json.loads(r.read().decode("utf-8"))


def install_runner(api=_json, opener=_open):
    """Windows: fetch llama.cpp's llama-server (the CPU build) into runtime/ai."""
    import re
    if runner_file().is_file():
        say("AI engine: already installed"); return runner_file()
    if not IS_WIN:
        raise RuntimeError("The AI engine download is for Windows. On this system install llama-cpp-python instead.")
    say("AI engine: looking for the current llama.cpp release ...")
    rel = api(RELEASES_API)
    assets = rel.get("assets") or []
    pick = next((a for a in assets if re.search(RUNNER_ASSET, a["name"])), None) or next((a for a in assets if re.search(RUNNER_ASSET_FALLBACK, a["name"])), None)
    if not pick:
        raise RuntimeError("Could not find the Windows CPU build in the llama.cpp release " + str(rel.get("tag_name")))
    digest = (pick.get("digest") or "").split(":", 1)[-1] or None
    RUNNER_DIR.mkdir(parents=True, exist_ok=True)
    z = download(pick["browser_download_url"], RUNNER_DIR / "_runner.zip", int(pick["size"]), digest, "AI engine", opener)
    say("AI engine: unpacking ...")
    with zipfile.ZipFile(z) as zf:
        for n in zf.namelist():
            tgt = (RUNNER_DIR / n).resolve()
            if RUNNER_DIR.resolve() not in tgt.parents and tgt != RUNNER_DIR.resolve():
                raise RuntimeError("Unsafe path in the downloaded archive.")
        zf.extractall(RUNNER_DIR)
    z.unlink()
    exe = next(RUNNER_DIR.rglob(RUNNER_EXE), None)
    if exe is None:
        raise RuntimeError("llama-server was not in the downloaded archive.")
    if exe.parent != RUNNER_DIR:                                         # keep exe and its DLLs side by side in runtime/ai
        for f in exe.parent.iterdir():
            shutil.move(str(f), str(RUNNER_DIR / f.name))
    (RUNNER_DIR / "RELEASE.txt").write_text(f"llama.cpp {rel.get('tag_name')}  {pick['name']}\nMIT licence - https://github.com/ggml-org/llama.cpp\n", encoding="utf-8")
    say(f"AI engine: installed ({rel.get('tag_name')})")
    return runner_file()


def install(model_only=False):
    free = shutil.disk_usage(MODELS_DIR.parent if MODELS_DIR.parent.exists() else BASE).free
    if free < MODEL["size"] * 1.25 and not model_file().is_file():
        raise RuntimeError(f"Not enough free disk space: {MODEL['size'] * 1.25 / 2 ** 30:.1f} GB are needed, {free / 2 ** 30:.1f} GB are free.")
    ram = ram_gb()
    if ram is not None and ram < MODEL["min_ram_gb"]:
        say(f"Note: this PC has {ram:.1f} GB of memory; the AI model works best with {MODEL['min_ram_gb']} GB or more. It may be slow.")
    say(f"AI pack: {MODEL['name']} ({MODEL['licence']}), about {round(MODEL['size'] / 2 ** 30, 1)} GB, one-time download.")
    download(MODEL["url"], model_file(), MODEL["size"], MODEL["sha256"], "AI model")
    if not model_only:
        install_runner()
    say("AI pack: ready.")


def main(argv):
    cmd = argv[1] if len(argv) > 1 else "status"
    try:
        if cmd == "status":
            print(json.dumps(status(), indent=1)); return 0
        if cmd == "install":
            install(model_only="--model-only" in argv); return 0
    except Exception as e:
        say("AI pack: FAILED - " + str(e))
        say("You can run the AI pack set-up again later (Start menu > Stellura > Install AI pack). Everything else in Stellura works without it.")
        return 1
    print(__doc__); return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
