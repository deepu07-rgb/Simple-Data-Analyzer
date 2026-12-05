"""Installation check for the About screen ("Check my installation").

Looks only at this computer: are the files the app needs there, can it save, is there disk space.
Every check has an English and a Hindi sentence; a problem says what to do. Nothing is sent anywhere.
"""
import importlib.util
import os
import platform
import shutil
import sys
import tempfile
import urllib.request
from pathlib import Path

NEEDED_JS = [
    ("echarts.min.js", "charts"), ("xlsx.full.min.js", "Excel files"), ("jspdf.umd.min.js", "PDF export"),
    ("jspdf.plugin.autotable.min.js", "PDF tables"), ("html2canvas.min.js", "print / PDF pictures"),
]
# (module, what it is for, import name for find_spec)
NEEDED_PY = [
    ("flask", "the app itself"), ("flask_cors", "the app itself"), ("pandas", "reading files"), ("openpyxl", "Excel files"),
    ("duckdb", "large files"), ("pyarrow", "large files"), ("docx", "Word letters"), ("pptx", "PowerPoint export"),
    ("PIL", "pictures"), ("reportlab", "PDF export"),
]


def _c(cid, level, en, hi, detail=""):
    return {"id": cid, "level": level, "en": en, "hi": hi, "detail": detail}


def _data_dir():
    base = os.environ.get("STELLURA_HOME")
    return (Path(base) if base else Path.home() / "Stellura")


def run_checks(base_dir, app_version=""):
    base = Path(base_dir)
    out = []

    # the app page
    page = base / "dist" / "Stellura.html"
    if page.exists() and page.stat().st_size > 100_000:
        out.append(_c("page", "ok", "The app page is there.", "ऐप का पेज मौजूद है।"))
    elif (base / "web" / "manifest.txt").exists():
        out.append(_c("page", "ok", "The app page will be built when you open the app.", "ऐप खोलने पर उसका पेज बन जाएगा।"))
    else:
        out.append(_c("page", "fail", "The app page (dist/Stellura.html) is missing. Please copy the complete Stellura folder again.",
                      "ऐप का पेज (dist/Stellura.html) नहीं मिला। कृपया पूरा Stellura फ़ोल्डर दोबारा कॉपी करें।", str(page)))

    # chart / export libraries
    js = base / "static" / "js"
    missing = [(n, what) for n, what in NEEDED_JS if not (js / n).exists() or (js / n).stat().st_size < 1000]
    if missing:
        out.append(_c("libs", "fail", "Missing files in static/js: " + ", ".join("%s (%s)" % m for m in missing) + ". Please copy the complete Stellura folder again.",
                      "static/js में ये फ़ाइलें नहीं मिलीं: " + ", ".join(m[0] for m in missing) + "। कृपया पूरा Stellura फ़ोल्डर दोबारा कॉपी करें।"))
    else:
        out.append(_c("libs", "ok", "Chart, Excel and PDF libraries are there.", "चार्ट, Excel और PDF की लाइब्रेरियाँ मौजूद हैं।"))

    # Hindi font for PDFs
    font = base / "static" / "fonts" / "NotoSansDevanagari-Regular.ttf"
    if font.exists() and font.stat().st_size > 10_000:
        out.append(_c("font", "ok", "The Hindi font for PDF and PowerPoint is there.", "PDF और PowerPoint के लिए हिन्दी फ़ॉन्ट मौजूद है।"))
    else:
        out.append(_c("font", "warn", "The Hindi font (static/fonts/NotoSansDevanagari-Regular.ttf) is missing: Hindi text in PDFs may show as boxes.",
                      "हिन्दी फ़ॉन्ट (static/fonts/NotoSansDevanagari-Regular.ttf) नहीं मिला: PDF में हिन्दी अक्षर डिब्बों जैसे दिख सकते हैं।"))

    # Python modules
    absent = [(m, what) for m, what in NEEDED_PY if importlib.util.find_spec(m) is None]
    if absent:
        out.append(_c("python", "fail", "Missing Python parts: " + ", ".join("%s (%s)" % a for a in absent) + ". Use the Python that came with Stellura (runtime\\python) and start with start.bat.",
                      "Python के ये हिस्से नहीं मिले: " + ", ".join(a[0] for a in absent) + "। Stellura के साथ आया Python (runtime\\python) उपयोग करें और start.bat से शुरू करें।"))
    else:
        out.append(_c("python", "ok", "All Python parts are there (Python %s)." % platform.python_version(), "Python के सभी हिस्से मौजूद हैं (Python %s)।" % platform.python_version()))
    if (base / "start.bat").exists():
        rt = base / "runtime" / "python" / ("python.exe" if os.name == "nt" else "bin/python3")
        if not (base / "runtime" / "python").exists() or (os.name == "nt" and not rt.exists()):
            out.append(_c("runtime", "warn", "The Python that comes with Stellura (runtime\\python) was not found; this computer's own Python is being used.",
                          "Stellura के साथ आया Python (runtime\\python) नहीं मिला; इस कंप्यूटर का अपना Python चल रहा है।"))

    # saving work
    data = _data_dir()
    try:
        data.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=str(data), prefix="check_", delete=True) as f:
            f.write(b"ok")
        out.append(_c("save", "ok", "Your work can be saved in %s." % data, "आपका काम %s में सहेजा जा सकता है।" % data, str(data)))
    except Exception as exc:
        out.append(_c("save", "fail", "Stellura cannot save in %s (%s). Choose a folder you can write to." % (data, exc.__class__.__name__),
                      "Stellura %s में सहेज नहीं सकता (%s)। ऐसा फ़ोल्डर चुनें जिसमें आप लिख सकते हों।" % (data, exc.__class__.__name__), str(data)))
    try:
        free_mb = shutil.disk_usage(str(data if data.exists() else base)).free // (1024 * 1024)
        if free_mb < 100:
            out.append(_c("disk", "fail", "Only %d MB of disk space is free. Free some space before opening large files." % free_mb,
                          "डिस्क पर केवल %d MB जगह खाली है। बड़ी फ़ाइलें खोलने से पहले जगह खाली करें।" % free_mb))
        elif free_mb < 1000:
            out.append(_c("disk", "warn", "%d MB of disk space is free; large files need more." % free_mb, "%d MB जगह खाली है; बड़ी फ़ाइलों को अधिक चाहिए।" % free_mb))
        else:
            out.append(_c("disk", "ok", "%.1f GB of disk space is free." % (free_mb / 1024), "%.1f GB जगह खाली है।" % (free_mb / 1024)))
    except Exception:
        pass

    # the Terms text
    lost = [n for n in ("EULA.md", "EULA.hi.md") if not (base / n).exists()]
    if lost:
        out.append(_c("terms", "warn", "Terms of Use file missing: " + ", ".join(lost) + ".", "उपयोग की शर्तों की फ़ाइल नहीं मिली: " + ", ".join(lost) + "।"))
    else:
        out.append(_c("terms", "ok", "The Terms of Use (English and Hindi) are there.", "उपयोग की शर्तें (अंग्रेज़ी और हिन्दी) मौजूद हैं।"))

    # optional local AI: information only
    try:
        urllib.request.urlopen("http://127.0.0.1:11434/api/tags", timeout=0.8).close()
        out.append(_c("ai", "info", "The optional local AI engine (Ollama) is running.", "वैकल्पिक स्थानीय AI इंजन (Ollama) चल रहा है।"))
    except Exception:
        out.append(_c("ai", "info", "The optional local AI engine (Ollama) is not running. Everything that is calculated works without it.",
                      "वैकल्पिक स्थानीय AI इंजन (Ollama) नहीं चल रहा। गणना से होने वाला हर काम उसके बिना चलता है।"))

    summary = {k: sum(1 for c in out if c["level"] == k) for k in ("ok", "warn", "fail", "info")}
    return {"app_version": app_version, "python": platform.python_version(), "platform": platform.platform(), "folder": str(base),
            "data_folder": str(data), "checks": out, "summary": summary}
