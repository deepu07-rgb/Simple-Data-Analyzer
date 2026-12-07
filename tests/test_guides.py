"""The printed quick-start card and the troubleshooting page say what the scripts really do."""
import re
from pathlib import Path

import app as stellura_app

ROOT = Path(__file__).resolve().parent.parent
TS = (ROOT / "static" / "guide" / "troubleshooting.html").read_text(encoding="utf-8")
START = (ROOT / "start.bat").read_text(encoding="utf-8", errors="replace")


def test_pages_are_served():
    c = stellura_app.app.test_client()
    for page in ("troubleshooting.html", "quickstart.html"):
        r = c.get("/static/guide/" + page)
        assert r.status_code == 200 and "Neeraj Purohit" in r.get_data(as_text=True), page


def test_troubleshooting_in_both_languages_with_eight_cases():
    assert len(re.findall(r'<section id="s\d">', TS)) == 8
    assert "समस्या समाधान" in TS and "Troubleshooting" in TS
    for n in range(1, 9):                                        # every contents link points at a real section
        assert f'href="#s{n}"' in TS and f'id="s{n}"' in TS
    assert "purohitneeraj87@gmail.com" in TS and "Senior Assistant" not in TS


def test_port_and_messages_match_start_bat():
    port = re.search(r"set PORT=(\d+)", START).group(1)
    assert f"localhost:{port}" in TS and f"set PORT={port}" in TS                         # the default address and the line to edit
    assert "Python runtime not found" in START and "Python runtime not found" in TS         # the real message
    assert "Package install failed" in START and "Package install failed" in TS
    assert "run without AI" in START.replace("App will run without AI features", "run without AI")
    assert (ROOT / "stop.bat").exists() and "stop.bat" in TS


def test_accepted_file_types_match_the_app():
    layout = (ROOT / "web" / "html" / "10-layout.html").read_text(encoding="utf-8")
    accept = re.search(r'id="fileInput" accept="([^"]+)"', layout).group(1)
    for ext in accept.split(","):
        assert ext.lstrip(".") in TS, ext


def test_the_app_links_to_both_pages():
    layout = (ROOT / "web" / "html" / "10-layout.html").read_text(encoding="utf-8")
    terms = (ROOT / "web" / "js" / "tasks" / "51-terms.js").read_text(encoding="utf-8")
    assert "/static/guide/troubleshooting.html" in layout and "/static/guide/troubleshooting.html" in terms
    assert "/static/guide/quickstart.html" in layout


def test_installer_ships_them():
    nsi = (ROOT / "installer" / "Stellura.nsi").read_text(encoding="utf-8")
    assert "troubleshooting.html" in nsi and "Stellura-QuickStart.pdf" in nsi


def test_installer_checks_and_fetches_the_windows_runtime_and_ships_the_checking_launcher():
    nsi = (ROOT / "installer" / "Stellura.nsi").read_text(encoding="utf-8")
    assert "EnsureRuntime" in nsi and "vc_redist.x64.exe" in nsi and "Get-AuthenticodeSignature" in nsi and "Microsoft Corporation" in nsi
    assert "RunningX64" in nsi and 'File "..\\launch.bat"' in nsi
    bat = (ROOT / "launch.bat").read_text(encoding="utf-8")
    assert "import flask" in bat and "pythonw.exe" in bat and "troubleshooting.html" in bat
