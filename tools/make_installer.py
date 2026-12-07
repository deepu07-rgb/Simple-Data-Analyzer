#!/usr/bin/env python3
"""Builds the Windows installer  installer/Output/Stellura-Setup-<version>.exe  in one go (Linux, macOS or Windows).

    python3 tools/make_installer.py

Steps: check the bundled Windows Python and its packages (runtime/python; fetch them with tools/prepare_runtime.py),
build the app page, write the Terms-of-Use text and the wizard pictures, then run NSIS 3 (`makensis`, free).
Set MAKENSIS=/path/to/makensis if it is not on the PATH."""
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def run(*cmd, **kw):
    print('>', ' '.join(str(c) for c in cmd), flush=True)
    subprocess.run([str(c) for c in cmd], check=True, **kw)


def main():
    exe = os.environ.get('MAKENSIS') or shutil.which('makensis') or shutil.which('makensis.exe')
    if not exe:
        sys.exit('makensis (NSIS 3) was not found. Install NSIS (https://nsis.sourceforge.io) or set MAKENSIS=<path to makensis>.')
    py = sys.executable
    if subprocess.run([py, str(ROOT / 'tools' / 'prepare_runtime.py'), '--check'], capture_output=True).returncode != 0:
        run(py, ROOT / 'tools' / 'prepare_runtime.py')
    run(py, ROOT / 'tools' / 'build.py')
    run(py, ROOT / 'tools' / 'make_license_txt.py')
    run(py, ROOT / 'tools' / 'make_installer_art.py')
    (ROOT / 'installer' / 'Output').mkdir(exist_ok=True)
    run(exe, '-V2', ROOT / 'installer' / 'Stellura.nsi')
    for f in sorted((ROOT / 'installer' / 'Output').glob('Stellura-Setup-*.exe')):
        print(f'\nReady: {f}  ({f.stat().st_size / 1048576:.0f} MB)')


if __name__ == '__main__':
    main()
