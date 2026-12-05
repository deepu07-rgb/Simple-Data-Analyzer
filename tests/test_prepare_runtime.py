"""tools/prepare_runtime.py: the bundled Windows Python gets its packages and a patched ._pth; nothing is checked off that is missing."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import prepare_runtime as P  # noqa: E402


def test_every_requirement_is_covered():
    names = {re.split(r"[<>=!~ ]", l.strip())[0] for l in (ROOT / "requirements.txt").read_text().splitlines() if l.strip() and not l.startswith("#")}
    known = {k.lower() for k in P.REQUIRED}
    assert {n.lower() for n in names} <= known, {n for n in names if n.lower() not in known}      # every package in requirements.txt is checked


def test_pth_patch_adds_packages_and_app_folder_and_is_repeatable():
    original = (ROOT / "runtime" / "python" / "python311._pth").read_text()
    once = P.patch_pth(original)
    lines = [l.strip() for l in once.splitlines()]
    assert "Lib\\site-packages" in lines and "..\\.." in lines and "import site" in lines and "#import site" not in lines
    assert lines.index("Lib\\site-packages") < lines.index("import site")
    assert "python311.zip" in lines and "." in lines                      # what was there stays
    assert P.patch_pth(once) == once                                       # running it twice changes nothing
    assert "import site" in P.patch_pth("python311.zip\n.\n#import site\n")


def fake(tmp, with_pyd=True, so=False):
    d = tmp / "python"; sp = d / "Lib" / "site-packages"; sp.mkdir(parents=True)
    (d / "python.exe").write_text("x"); (d / "python311._pth").write_text(P.patch_pth("python311.zip\n.\n#import site\n"))
    for mod in P.REQUIRED.values():
        (sp / mod).mkdir()
    if with_pyd:
        for mod in P.COMPILED:
            if mod != "duckdb":
                (sp / mod / f"{mod}.cp311-win_amd64.pyd").write_text("x")
        (sp / "_duckdb.cp311-win_amd64.pyd").write_text("x")
    if so:
        (sp / "numpy" / "x.so").write_text("x")
    return d


def test_check_passes_a_complete_runtime(tmp_path):
    assert P.check(fake(tmp_path)) == []


def test_check_names_what_is_missing(tmp_path):
    empty = tmp_path / "e"; empty.mkdir()
    probs = " ".join(P.check(empty))
    assert "python.exe" in probs and "_pth" in probs
    d = fake(tmp_path / "x", with_pyd=False)
    assert any("no Windows" in p for p in P.check(d))
    assert any(".so" in p for p in P.check(fake(tmp_path / "y", so=True)))
    d2 = fake(tmp_path / "z"); import shutil; shutil.rmtree(d2 / "Lib" / "site-packages" / "flask")
    assert any("'flask'" in p for p in P.check(d2))


def test_installer_guard_and_start_bat_tell_people_what_to_do():
    iss = (ROOT / "installer" / "Stellura.iss").read_text(encoding="utf-8")
    assert "#error" in iss and "prepare_runtime.py" in iss and "site-packages" in iss
    assert "prepare_runtime.py" in (ROOT / "README.md").read_text(encoding="utf-8")
    assert "runtime/python/Lib/" in (ROOT / ".gitignore").read_text()
