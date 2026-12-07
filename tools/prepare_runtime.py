#!/usr/bin/env python3
"""Fill runtime/python with everything Stellura needs, so the portable folder and the installer work on a PC that has no Python.

Why: the Windows "embeddable" Python in runtime/python has no pip and none of Stellura's packages (Flask, pandas, DuckDB ...).
start.bat cannot install them there. This script downloads the *Windows* builds of the packages in requirements.txt (it can be
run on Windows, Linux or macOS; it needs internet once) and puts them in runtime/python/Lib/site-packages. It also edits the
embeddable Python's python311._pth so Python looks there and in the Stellura folder (the app's own modules).

    python tools/prepare_runtime.py            # download, install, patch, then check
    python tools/prepare_runtime.py --check    # only check what is there (no internet)

Run it BEFORE building the installer (installer/Stellura.nsi stops with a message if the packages are missing).
The result is about 300 MB and is not committed to git (see .gitignore)."""
import argparse
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# requirement name -> the folder (or module) it puts in site-packages
REQUIRED = {
    "flask": "flask", "flask-cors": "flask_cors", "openpyxl": "openpyxl", "pandas": "pandas", "numpy": "numpy",
    "reportlab": "reportlab", "requests": "requests", "python-dotenv": "dotenv", "duckdb": "duckdb", "pyarrow": "pyarrow",
    "python-docx": "docx", "python-pptx": "pptx", "Pillow": "PIL",
}
PTH_LINES = ["Lib\\site-packages", "..\\.."]        # relative to the ._pth file: the packages, and the Stellura folder (app.py's own modules)
COMPILED = ["numpy", "pandas", "pyarrow", "duckdb", "PIL"]   # these must contain Windows .pyd files


def find_pth(pydir):
    found = sorted(Path(pydir).glob("python*._pth"))
    return found[0] if found else None


def python_version(pth):
    m = re.match(r"python(\d)(\d+)\._pth$", pth.name)
    return f"{m.group(1)}.{m.group(2)}" if m else None


def patch_pth(text):
    """Make sure the ._pth file lists the packages folder and the app folder and has 'import site' switched on. Safe to repeat."""
    nl = "\r\n" if "\r\n" in text else "\n"
    lines = text.splitlines()
    lines = [("import site" if re.match(r"#\s*import site\s*$", l) else l) for l in lines]
    if "import site" not in [l.strip() for l in lines]:
        lines.append("import site")
    present = [l.strip() for l in lines]
    at = present.index("import site")                  # paths go before the import line
    for p in reversed(PTH_LINES):
        if p not in present:
            lines.insert(at, p)
    return nl.join(lines) + nl


def check(pydir):
    """What is wrong with runtime/python (an empty list means it is ready)."""
    pydir = Path(pydir); out = []
    if not (pydir / "python.exe").exists():
        out.append("python.exe is missing: unzip the Windows embeddable Python (64-bit) into " + str(pydir))
    pth = find_pth(pydir)
    if not pth:
        out.append("python*._pth is missing")
    else:
        have = [l.strip() for l in pth.read_text(encoding="utf-8", errors="replace").splitlines()]
        for p in PTH_LINES + ["import site"]:
            if p not in have:
                out.append(f"{pth.name} does not contain '{p}' (run this script again)")
    sp = pydir / "Lib" / "site-packages"
    for name, mod in REQUIRED.items():
        if not ((sp / mod).is_dir() or (sp / (mod + ".py")).exists()):
            out.append(f"package '{name}' is not in {sp}")
    for mod in COMPILED:
        if (sp / mod).is_dir() and not (list((sp / mod).rglob("*.pyd")) or list(sp.glob(f"*{mod.lower()}*.pyd"))):   # DuckDB keeps its .pyd next to the folder
            out.append(f"'{mod}' has no Windows (.pyd) files: it was installed for another system")
    if sp.is_dir() and list(sp.rglob("*.so")):
        out.append("Linux/macOS files (.so) found in site-packages: it was installed for another system")
    return out


def install(pydir, platform):
    pydir = Path(pydir); pth = find_pth(pydir)
    if not pth:
        sys.exit(f"No python*._pth in {pydir}: put the Windows embeddable Python there first.")
    version = python_version(pth)
    sp = pydir / "Lib" / "site-packages"; sp.mkdir(parents=True, exist_ok=True)
    cmd = [sys.executable, "-m", "pip", "install", "--target", str(sp), "--platform", platform, "--python-version", version,
           "--only-binary=:all:", "--upgrade", "--no-compile", "-r", str(ROOT / "requirements.txt")]
    print("Downloading the Windows packages for Python", version, "...")
    subprocess.run(cmd, check=True)
    pth.write_text(patch_pth(pth.read_text(encoding="utf-8", errors="replace")), encoding="utf-8")
    print("Patched", pth.name)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--python-dir", default=str(ROOT / "runtime" / "python"))
    ap.add_argument("--platform", default="win_amd64")
    ap.add_argument("--check", action="store_true", help="only check, do not download")
    a = ap.parse_args(argv)
    if not a.check:
        install(a.python_dir, a.platform)
    problems = check(a.python_dir)
    for p in problems:
        print("  PROBLEM:", p)
    print("runtime/python is ready." if not problems else f"{len(problems)} problem(s) found.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
