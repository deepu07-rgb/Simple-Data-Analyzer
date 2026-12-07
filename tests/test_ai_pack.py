"""The AI pack downloader: resume, checksum, unsafe archives, and the llama.cpp release pick. No network: a fake server and fake openers."""
import hashlib
import http.server
import io
import threading
import zipfile

import pytest

import ai_pack

DATA = bytes(range(256)) * 4000          # about 1 MB
SHA = hashlib.sha256(DATA).hexdigest()


class H(http.server.BaseHTTPRequestHandler):
    drop_after = None

    def log_message(self, *a):
        pass

    def do_GET(self):
        start = 0
        rng = self.headers.get("Range")
        if rng:
            start = int(rng.split("=")[1].split("-")[0])
        body = DATA[start:]
        self.send_response(206 if rng else 200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if H.drop_after is not None and start == 0:           # cut the first connection short
            self.wfile.write(body[:H.drop_after]); self.wfile.flush(); H.drop_after = None
            self.connection.close(); return
        self.wfile.write(body)


@pytest.fixture
def server():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_address[1]}/f.bin"
    srv.shutdown()


def test_download_checks_size_and_checksum(tmp_path, server):
    out = ai_pack.download(server, tmp_path / "m.gguf", len(DATA), SHA, "t")
    assert out.read_bytes() == DATA and not (tmp_path / "m.gguf.part").exists()
    assert ai_pack.download(server, out, len(DATA), SHA, "t") == out        # already there: nothing to do


def test_download_resumes_after_a_cut_connection(tmp_path, server):
    H.drop_after = 300000
    out = ai_pack.download(server, tmp_path / "m.gguf", len(DATA), SHA, "t")
    assert out.read_bytes() == DATA


def test_resume_from_a_part_file(tmp_path, server):
    (tmp_path / "m.gguf.part").write_bytes(DATA[:123456])
    out = ai_pack.download(server, tmp_path / "m.gguf", len(DATA), SHA, "t")
    assert out.read_bytes() == DATA


def test_a_wrong_checksum_removes_the_file(tmp_path, server):
    with pytest.raises(RuntimeError, match="damaged"):
        ai_pack.download(server, tmp_path / "m.gguf", len(DATA), "0" * 64, "t")
    assert not (tmp_path / "m.gguf").exists() and not (tmp_path / "m.gguf.part").exists()


def test_status_and_pin():
    st = ai_pack.status()
    assert st["licence"] == "Apache-2.0" and st["download_mb"] > 2000
    assert len(ai_pack.MODEL["sha256"]) == 64 and "/resolve/" in ai_pack.MODEL["url"] and "/resolve/main/" not in ai_pack.MODEL["url"]


def _zip(files):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        for n, d in files.items():
            z.writestr(n, d)
    return b.getvalue()


def fake_opener(blob):
    def op(url, start=0):
        r = io.BytesIO(blob[start:]); r.status = 206 if start else 200
        r.__enter__ = lambda: r
        return r
    return op


def test_runner_install_picks_the_cpu_build_and_flattens(tmp_path, monkeypatch):
    blob = _zip({"build/bin/llama-server.exe": b"MZ", "build/bin/ggml.dll": b"x"})
    monkeypatch.setattr(ai_pack, "RUNNER_DIR", tmp_path / "ai"); monkeypatch.setattr(ai_pack, "RUNNER_EXE", "llama-server.exe")
    monkeypatch.setattr(ai_pack, "IS_WIN", True)
    rel = {"tag_name": "b9999", "assets": [
        {"name": "llama-b9999-bin-win-cuda-x64.zip", "size": 1, "browser_download_url": "x", "digest": "sha256:" + "0" * 64},
        {"name": "llama-b9999-bin-win-cpu-x64.zip", "size": len(blob), "browser_download_url": "y", "digest": "sha256:" + hashlib.sha256(blob).hexdigest()}]}
    exe = ai_pack.install_runner(api=lambda u: rel, opener=fake_opener(blob))
    assert exe.is_file() and (tmp_path / "ai" / "ggml.dll").is_file() and "b9999" in (tmp_path / "ai" / "RELEASE.txt").read_text()


def test_runner_install_refuses_an_unsafe_archive(tmp_path, monkeypatch):
    blob = _zip({"../evil.txt": b"x", "llama-server.exe": b"MZ"})
    monkeypatch.setattr(ai_pack, "RUNNER_DIR", tmp_path / "ai"); monkeypatch.setattr(ai_pack, "IS_WIN", True)
    rel = {"tag_name": "b1", "assets": [{"name": "llama-b1-bin-win-cpu-x64.zip", "size": len(blob), "browser_download_url": "y", "digest": ""}]}
    with pytest.raises(RuntimeError, match="Unsafe"):
        ai_pack.install_runner(api=lambda u: rel, opener=fake_opener(blob))
    assert not (tmp_path / "evil.txt").exists()
