"""'Check my installation': says what is missing, in English and Hindi, and passes on a complete folder."""
import os
import shutil
from pathlib import Path

import selfcheck

ROOT = Path(__file__).resolve().parent.parent


def level(r, cid):
    return [c for c in r["checks"] if c["id"] == cid][0]["level"]


def test_complete_folder_passes(monkeypatch, tmp_path):
    monkeypatch.setenv("STELLURA_HOME", str(tmp_path / "home"))
    r = selfcheck.run_checks(ROOT, "9.9.9")
    assert r["app_version"] == "9.9.9" and r["summary"]["fail"] == 0, r["checks"]
    assert level(r, "save") == "ok" and level(r, "libs") == "ok" and level(r, "terms") == "ok"
    assert (tmp_path / "home").exists() and not list((tmp_path / "home").glob("check_*"))   # the test file is removed again


def test_missing_files_are_named_in_both_languages(monkeypatch, tmp_path):
    monkeypatch.setenv("STELLURA_HOME", str(tmp_path / "home"))
    empty = tmp_path / "empty"; (empty / "static" / "js").mkdir(parents=True)
    r = selfcheck.run_checks(empty, "")
    page = [c for c in r["checks"] if c["id"] == "page"][0]
    libs = [c for c in r["checks"] if c["id"] == "libs"][0]
    assert page["level"] == "fail" and "dist/Stellura.html" in page["en"] and "dist/Stellura.html" in page["hi"]
    assert libs["level"] == "fail" and "echarts.min.js" in libs["en"] and "echarts.min.js" in libs["hi"]
    assert level(r, "font") == "warn" and level(r, "terms") == "warn"
    assert r["summary"]["fail"] >= 2
    assert all(c["en"] and c["hi"] for c in r["checks"])


def test_unwritable_data_folder_is_a_failure(monkeypatch, tmp_path):
    blocker = tmp_path / "file"; blocker.write_text("x")
    monkeypatch.setenv("STELLURA_HOME", str(blocker / "inside"))    # a folder cannot be made under a file
    r = selfcheck.run_checks(ROOT, "")
    assert level(r, "save") == "fail"


def test_route(monkeypatch, tmp_path):
    monkeypatch.setenv("STELLURA_HOME", str(tmp_path / "home"))
    import app as appmod
    r = appmod.app.test_client().get("/api/selfcheck")
    j = r.get_json()
    assert r.status_code == 200 and j["app_version"] == appmod.APP_VERSION and j["summary"]["fail"] == 0
