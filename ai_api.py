"""Optional local AI model: reads a question the built-in rules could not, and returns a PLAN.

The model never sees the rows and never produces a number. It is given the column names and a
few values of the open file, and it may only answer with a small JSON plan (what to count, by
which column, for which values). Its output is constrained to that JSON shape, and the column
names are constrained to the real ones; values are checked here against the values the app
sent. The app then calculates the answer itself, exactly as for a question the rules understood.

The model is a quantized GGUF file (Q4_K_M, about 2.5 GB; recommended: Qwen3-4B-Instruct-2507) run on the CPU with llama-cpp-python,
so it fits a computer with 8 GB of RAM. Put the file in <STELLURA_HOME>/models/ or
<app folder>/models/, or point STELLURA_MODEL at it. Without it, everything else still works.

Two ways to run the model, the same questions and answers either way:
  * llama.cpp's own "llama-server" program in runtime/ai/ (what the Windows "AI pack" installs: see ai_pack.py), started on
    demand on this computer's loopback address only and stopped again after a while without questions;
  * the llama-cpp-python library, when it is installed (development, Linux).
"""
import os
import re
import json
import time
import socket
import subprocess
import threading
import unicodedata
import urllib.request
from pathlib import Path

from flask import Blueprint, request, jsonify

bp = Blueprint("ai", __name__)

INTENTS = ["agg", "count", "distinct", "count_by", "agg_by", "top", "trend", "corr", "dist", "rewrite", "none"]
FNS = ["sum", "avg", "median"]
PREFER = ("qwen3-4b", "qwen3", "gemma-3-4b", "gemma3-4b", "gemma", "granite", "llama32", "llama-3.2", "qwen25", "qwen2.5")

_lock = threading.Lock()
_state = {"llm": None, "path": None, "error": None, "load_s": None}


def _dirs():
    out = []
    home = os.environ.get("STELLURA_HOME")
    if home:
        out.append(Path(home) / "models")
    out.append(Path(__file__).resolve().parent / "models")
    out.append(Path.home() / ".stellura" / "models")
    return out


def model_path():
    env = os.environ.get("STELLURA_MODEL")
    if env:
        return Path(env) if Path(env).is_file() else None
    found = []
    for d in _dirs():
        if d.is_dir():
            found += sorted(d.glob("*.gguf"))
    if not found:
        return None
    rank = lambda p: next((i for i, k in enumerate(PREFER) if k in p.name.lower()), len(PREFER))
    return sorted(found, key=rank)[0]


def _runtime_ok():
    try:
        import llama_cpp  # noqa: F401
        return True
    except Exception:
        return False


N_CTX = 4096


def _threads():
    # leave one core for the browser: llama.cpp slows down sharply when its threads have to wait for a busy core
    return int(os.environ.get("STELLURA_AI_THREADS") or max(1, min(8, (os.cpu_count() or 4) - 1)))


def _serve(conn, path, threads):
    """Runs in its own process: loads the model once and answers requests. If llama.cpp aborts,
    only this process dies; the app keeps running and starts a new one for the next question."""
    from llama_cpp import Llama
    llm = Llama(model_path=path, n_ctx=N_CTX, n_threads=threads, n_batch=256, verbose=False, use_mmap=True)
    conn.send({"ready": True})
    while True:
        try:
            req = conn.recv()
        except EOFError:
            return
        try:
            if req.get("op") == "count":
                conn.send({"n": len(llm.tokenize(req["text"].encode("utf-8"), add_bos=True, special=True))})
                continue
            if req.get("op") == "chat":
                out = llm.create_chat_completion(messages=req["messages"], temperature=req.get("temperature", 0.1), max_tokens=req["max_tokens"])
                conn.send({"text": out["choices"][0]["message"]["content"] or ""})
                continue
            out = llm.create_chat_completion(messages=req["messages"],
                                             response_format={"type": "json_object", "schema": req["schema"]},
                                             temperature=0.0, max_tokens=req["max_tokens"])
            conn.send({"text": out["choices"][0]["message"]["content"] or "{}"})
        except Exception as e:  # a normal error is sent back; an abort kills the process (handled by the caller)
            conn.send({"error": str(e)})


class _Worker:
    def __init__(self):
        self.proc = self.conn = self.path = None

    def alive(self):
        return self.proc is not None and self.proc.is_alive()

    def start(self, path):
        import multiprocessing as mp
        self.stop()
        ctx = mp.get_context("spawn")            # the same on Windows and Linux
        a, b = ctx.Pipe()
        self.proc = ctx.Process(target=_serve, args=(b, str(path), _threads()), daemon=True)
        self.proc.start()
        self.conn, self.path = a, str(path)
        if not self.conn.poll(300):
            self.stop()
            raise RuntimeError("The AI model took too long to load.")
        try:
            self.conn.recv()
        except EOFError:
            self.stop()
            raise RuntimeError("The AI model could not be loaded (the model file may be damaged or not supported).")

    def stop(self):
        if self.proc is not None:
            try:
                self.proc.kill()
            except Exception:
                pass
        self.proc = self.conn = None

    def ask(self, req, timeout=180):
        self.conn.send(req)
        if not self.conn.poll(timeout):
            self.stop()
            raise RuntimeError("The AI model did not answer in time.")
        try:
            out = self.conn.recv()
        except EOFError:
            self.stop()
            raise RuntimeError("The AI model stopped while reading this question; it will be restarted for the next one.")
        if "error" in out:
            raise RuntimeError(out["error"])
        return out


def _runner_path():
    env = os.environ.get("STELLURA_RUNNER")
    if env:
        return Path(env) if Path(env).is_file() else None
    exe = Path(__file__).resolve().parent / "runtime" / "ai" / ("llama-server.exe" if os.name == "nt" else "llama-server")
    return exe if exe.is_file() else None


IDLE_STOP_S = int(os.environ.get("STELLURA_AI_IDLE_S") or 900)


class _ServerWorker:
    """Runs llama.cpp's llama-server as a child process and talks to it over HTTP on 127.0.0.1. Same interface as _Worker."""
    def __init__(self):
        self.proc = self.path = self.port = None
        self.last = time.time()
        self._idle = None

    def alive(self):
        return self.proc is not None and self.proc.poll() is None

    def start(self, path):
        self.stop()
        exe = _runner_path()
        s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
        cmd = [str(exe), "-m", str(path), "--host", "127.0.0.1", "--port", str(port), "-c", str(N_CTX), "-t", str(_threads()), "-np", "1"]
        kw = {"stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL, "stdin": subprocess.DEVNULL, "cwd": str(exe.parent)}
        if os.name == "nt":
            kw["creationflags"] = 0x08000000                      # CREATE_NO_WINDOW
        self.proc = subprocess.Popen(cmd, **kw)
        self.port, self.path = port, str(path)
        t0 = time.time()
        while time.time() - t0 < 300:
            if self.proc.poll() is not None:
                self.stop()
                raise RuntimeError("The AI engine stopped while loading the model (the model file may be damaged, or this PC has too little memory).")
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=2) as r:
                    if r.status == 200:
                        break
            except Exception:
                pass
            time.sleep(0.5)
        else:
            self.stop()
            raise RuntimeError("The AI model took too long to load.")
        self.last = time.time()
        if self._idle is None or not self._idle.is_alive():
            self._idle = threading.Thread(target=self._watch, daemon=True)
            self._idle.start()

    def _watch(self):
        """Free the memory (about 3 GB) when nobody has asked anything for a while; the next question starts it again."""
        while self.alive():
            time.sleep(15)
            if time.time() - self.last > IDLE_STOP_S:
                self.stop()

    def stop(self):
        if self.proc is not None:
            try:
                self.proc.kill()
            except Exception:
                pass
        self.proc = self.port = None

    def _post(self, route, body, timeout):
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}{route}", data=json.dumps(body).encode("utf-8"),
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))

    def ask(self, req, timeout=180):
        self.last = time.time()
        if not self.alive():
            raise RuntimeError("The AI engine stopped; it will be restarted for the next question.")
        try:
            if req.get("op") == "count":
                return {"n": len(self._post("/tokenize", {"content": req["text"], "add_special": True}, 30).get("tokens") or [])}
            if req.get("op") == "chat":
                out = self._post("/v1/chat/completions", {"messages": req["messages"], "temperature": req.get("temperature", 0.1), "max_tokens": req["max_tokens"]}, timeout)
                return {"text": out["choices"][0]["message"]["content"] or ""}
            out = self._post("/v1/chat/completions", {"messages": req["messages"], "temperature": 0.0, "max_tokens": req["max_tokens"],
                                                      "response_format": {"type": "json_object", "schema": req["schema"]}}, timeout)
            return {"text": out["choices"][0]["message"]["content"] or "{}"}
        except Exception as e:
            if not self.alive():
                self.stop()
                raise RuntimeError("The AI engine stopped while reading this question; it will be restarted for the next one.")
            raise RuntimeError(str(e))


_emb = None
_srv = None
_worker = None


def _pick():
    """The worker to use: the llama-server program when it is there, else the llama-cpp-python library."""
    global _emb, _srv, _worker
    use_lib = os.environ.get("STELLURA_AI_BACKEND") == "library"
    if _runner_path() is not None and not use_lib:
        _srv = _srv or _ServerWorker()
        _worker = _srv
    else:
        _emb = _emb or _Worker()
        _worker = _emb
    return _worker




def _load():
    with _lock:
        p = model_path()
        if p is None:
            raise RuntimeError("No model file found. Put a .gguf model in the 'models' folder.")
        w = _pick()
        if w.alive() and w.path == str(p):
            return w
        t0 = time.time()
        w.start(p)
        _state["llm"], _state["path"], _state["load_s"], _state["error"] = True, str(p), round(time.time() - t0, 1), None
        return w


# --------------------------------------------------------------------------- prompt and plan
def _schema(cols):
    names = [c["name"] for c in cols]
    nums = [c["name"] for c in cols if c.get("kind") in ("number", "date")] or names
    vals = sorted({str(v) for c in cols for v in (c.get("values") or [])})[:400]
    return {
        "type": "object",
        "properties": {
            "intent": {"type": "string", "enum": INTENTS},
            "measure": {"anyOf": [{"type": "string", "enum": nums}, {"type": "null"}]},
            "fn": {"type": "string", "enum": FNS},
            "by": {"anyOf": [{"type": "string", "enum": names}, {"type": "null"}]},
            "filters": {"type": "array", "maxItems": 3, "items": {
                "type": "object",
                "properties": {"column": {"type": "string", "enum": names},
                               "value": {"type": "string", "enum": vals} if vals else {"type": "string"}},
                "required": ["column", "value"]}},
            "sort": {"type": "string", "enum": ["desc", "asc"]},
            "sentence": {"type": "string", "maxLength": 200},
        },
        "required": ["intent", "measure", "fn", "by", "filters", "sort", "sentence"],
    }


SYSTEM = """You turn a user's question about a table into a JSON plan. You never calculate anything.
The question may be in English, Hindi (Devanagari) or Hinglish (Hindi in Roman letters).
Use ONLY the column names given, spelled exactly. For a filter value, copy one of the listed values of that column exactly
(the user may spell it in another script, e.g. "jaipur" = "जयपुर", "chini" = "चीनी").

intent:
- "agg": one number from a number column (total/sum, average, median), maybe for some values. e.g. "kota me total amount" -> measure Amount, fn sum, filter District=Kota
- "count": how many rows, maybe for some values. e.g. "kitne aavedan pending hain" -> filter Status=Pending
- "distinct": how many different values a column has -> by = that column
- "count_by": how many rows in each group -> by = group column; also "which group has the most / fewest rows" -> sort desc (most) or asc (fewest)
- "agg_by": total/average of a number column for each group -> measure, fn, by
- "top": which group has the highest/lowest total or average -> measure, fn, by, sort desc (highest) or asc (lowest)
- "trend": a number over time -> measure, fn, by = the date/month column
- "corr": are two number columns related -> measure = one, by = the other
- "dist": spread/distribution of one number column -> measure
- "rewrite": the question is about this table but needs more than the intents above: a number limit ("more than 50000", "below 30"),
  a list of people ("who earns the most"), a share or percentage, a chart/graph/dashboard, a comparison of two groups, or years/months taken from a date.
  Put ONE short, plain English sentence in "sentence", using the exact column names and values of the table (never translate them). e.g. "kitne logo ko 50000 se jyada milta hai" -> sentence "how many rows have Basic pay more than 50000"
- "none": the question is not about this table or you are unsure
Words: headcount / strength / staff / log / karmachari / people / employees mean ROWS (count), never a value such as "Head Constable".
tainat / posted / sthit / shahar / zila / jila all point to a place column. For every intent except "rewrite", "sentence" is "".
fn: "sum" for total/kul/jod/योग/कुल, "avg" for average/ausat/औसत (default for scores, rates, ages, prices), "median" for median/madhyika.
Hinglish words: kitna/kitne/kitni = how much/many, kul = total, ausat = average, har/pratyek ... ke hisab se / ke anusar / wise = by,
sabse zyada/adhik = highest, sabse kam = lowest, me/mein = in, ka/ki/ke = of, dikhao/batao = show/tell.
Reply with the JSON only."""


def _norm(s):
    s = unicodedata.normalize("NFD", str(s or "")).replace("़", "")
    s = "".join(ch for ch in s if not unicodedata.combining(ch) or "ऀ" <= ch <= "ॿ")
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", s)).strip().lower()


def _table_text(cols, per_col=40):
    lines = []
    for c in cols:
        vals = [str(v) for v in (c.get("values") or [])][:per_col]
        k = c.get("kind") or "category"
        lines.append(f'- "{c["name"]}" ({k})' + (": " + " | ".join(vals) if vals else ""))
    return "\n".join(lines)


def _validate(plan, cols):
    """Keep only what refers to the real file; return (plan, problems)."""
    by_name = {c["name"]: c for c in cols}
    probs = []
    intent = plan.get("intent") if plan.get("intent") in INTENTS else "none"
    sentence = re.sub(r"\s+", " ", str(plan.get("sentence") or "")).strip()[:200] if intent == "rewrite" else ""
    m = plan.get("measure") if plan.get("measure") in by_name else None
    b = plan.get("by") if plan.get("by") in by_name else None
    fn = plan.get("fn") if plan.get("fn") in FNS else "avg"
    fl = []
    for f in plan.get("filters") or []:
        col, val = f.get("column"), str(f.get("value") or "").strip()
        c = by_name.get(col)
        if not c or not val:
            continue
        known = [str(v) for v in (c.get("values") or [])]
        hit = next((v for v in known if _norm(v) == _norm(val)), None)
        if hit is None:
            probs.append(f'value "{val}" is not in column "{col}"')
            continue
        if not any(x["column"] == col and x["value"] == hit for x in fl):
            fl.append({"column": col, "value": hit})
    need_m = intent in ("agg", "agg_by", "top", "trend", "corr", "dist")
    need_b = intent in ("distinct", "count_by", "agg_by", "top", "trend", "corr")
    if need_m and not m:
        probs.append("no number column")
    if need_b and not b:
        probs.append("no group column")
    if intent == "corr" and m == b:
        probs.append("same column twice")
    if intent == "rewrite":
        low = _norm(sentence)
        if len(sentence) < 8 or not any(_norm(n) and _norm(n) in low for n in by_name):
            probs.append("the rewritten sentence names no column of this file")
    if probs and intent != "none":
        intent = "none"
    return {"intent": intent, "measure": m, "fn": fn, "by": b, "filters": fl,
            "sort": "asc" if plan.get("sort") == "asc" else "desc", "sentence": sentence}, probs


SHOT_COLS = [{"name": "Block", "kind": "category", "values": ["Ajmer", "Kishangarh", "Beawar"]},
             {"name": "Scheme", "kind": "category", "values": ["Pension", "Ration", "Housing"]},
             {"name": "Status", "kind": "category", "values": ["Pending", "Approved", "Rejected"]},
             {"name": "Amount", "kind": "number"}, {"name": "Age", "kind": "number"}, {"name": "Applied_On", "kind": "date"}]
SHOTS = [
    ("beawar me pension ka kul amount kitna hai", None,
     {"intent": "agg", "measure": "Amount", "fn": "sum", "by": None, "filters": [{"column": "Block", "value": "Beawar"}, {"column": "Scheme", "value": "Pension"}], "sort": "desc", "sentence": ""}),
    ("har yojana me kitne aavedan pending hain", None,
     {"intent": "count_by", "measure": None, "fn": "sum", "by": "Scheme", "filters": [{"column": "Status", "value": "Pending"}], "sort": "desc", "sentence": ""}),
    ("किस ब्लॉक में औसत आयु सबसे कम है", None,
     {"intent": "top", "measure": "Age", "fn": "avg", "by": "Block", "filters": [], "sort": "asc", "sentence": ""}),
    ("mahine ke hisab se rashi", "rashi = Amount",
     {"intent": "trend", "measure": "Amount", "fn": "sum", "by": "Applied_On", "filters": [], "sort": "desc", "sentence": ""}),
    ("kitne aavedan 5000 se upar ke hain", None,
     {"intent": "rewrite", "measure": None, "fn": "sum", "by": None, "filters": [], "sort": "desc", "sentence": "how many rows have Amount more than 5000"}),
    ("sabse kam aavedan kis block me hain", None,
     {"intent": "count_by", "measure": None, "fn": "sum", "by": "Block", "filters": [], "sort": "asc", "sentence": ""}),
    ("what is the capital of france", None,
     {"intent": "none", "measure": None, "fn": "sum", "by": None, "filters": [], "sort": "desc", "sentence": ""}),
]


def _user_msg(cols, question, hints, per_col=40):
    u = "Table columns:\n" + _table_text(cols, per_col) + "\n\nQuestion: " + question.strip()
    if hints:
        u += "\nWords already matched to the table: " + hints
    return u


def _messages(cols, question, hints, per_col, shots):
    msgs = [{"role": "system", "content": SYSTEM}]
    for q, h, a in SHOTS[:shots]:
        msgs += [{"role": "user", "content": _user_msg(SHOT_COLS, q, h)},
                 {"role": "assistant", "content": json.dumps(a, ensure_ascii=False)}]
    msgs.append({"role": "user", "content": _user_msg(cols, question, hints, per_col)})
    return msgs


def _fit(w, cols, question, hints, max_tokens):
    """The prompt must fit the model's window with room for the answer; a too-long prompt used to crash llama.cpp.
    Fewer example values per column first, then fewer worked examples."""
    budget = N_CTX - max_tokens - 96
    for per_col, shots in ((24, len(SHOTS)), (12, len(SHOTS)), (6, len(SHOTS)), (6, 3), (3, 2), (0, 1)):
        msgs = _messages(cols, question, hints, per_col, shots)
        text = "\n".join(m["content"] for m in msgs) + "\n" * (2 * len(msgs))
        if w.ask({"op": "count", "text": text})["n"] * 1.05 + 20 * len(msgs) <= budget:
            return msgs
    raise RuntimeError("This file has too many columns for the AI model to read at once.")


def read_question(question, cols, max_tokens=160, hints=None):
    w = _load()
    msgs = _fit(w, cols, question, hints, max_tokens)
    t0 = time.time()
    text = w.ask({"messages": msgs, "schema": _schema(cols), "max_tokens": max_tokens})["text"]
    try:
        raw = json.loads(text)
    except Exception:
        raw = {"intent": "none"}
    plan, probs = _validate(raw, cols)
    return {"plan": plan, "raw": raw, "problems": probs, "seconds": round(time.time() - t0, 2),
            "model": Path(_state["path"]).name}


# --------------------------------------------------------------------------- tidy: spot values that are the same thing written differently
# The model sees the distinct values of a few columns with how often each occurs (never the rows). It may only answer with pairs of values
# copied from the same column ("from" -> "to") and with values that mean "no data". The app shows them unticked; the person decides.
TIDY_SYSTEM = """You help tidy a table of office records. For each column you get its distinct values and how many rows have each.
Find values that are the SAME thing written differently:
- a spelling mistake ("Sub-Inspecter" and "Sub-Inspector"), capital letters, extra spaces or a code in brackets, an abbreviation ("SI" and "Sub Inspector")
- the same word in English, Hindi or Hinglish ("jaipur", "Jaipur", "जयपुर")
Return "merges": each has the column, "from" (the worse-written value) and "to" (the better or more common value). Copy both EXACTLY from that column's list.
NEVER merge different things: different numbers or levels (L5 and L6), Male and Female, different places, different people, different ranks, Yes and No.
Misspelt names of places and people ARE merges (to the correct spelling that is in the list), never blanks.
Return "blanks": ONLY values that are a placeholder meaning "no data" (NA, N/A, nil, -, ?, not available), copied exactly.
If a column needs nothing, add nothing. Reply with the JSON only."""
TIDY_COLS = [{"name": "Designation", "values": [{"v": "Sub-Inspector", "n": 40}, {"v": "Sub-Inspecter", "n": 2}, {"v": "SI", "n": 3}, {"v": "Constable", "n": 90}, {"v": "NA", "n": 4}]},
             {"name": "District", "values": [{"v": "Jaipur", "n": 50}, {"v": "jaipur", "n": 3}, {"v": "जयपुर", "n": 5}, {"v": "Jodhpur", "n": 30}, {"v": "Jodhpr", "n": 1}, {"v": "Kota", "n": 20}]},
             {"name": "Pay level", "values": [{"v": "L5", "n": 60}, {"v": "L6", "n": 50}, {"v": "L11", "n": 3}]}]
TIDY_SHOT = {"merges": [{"column": "Designation", "from": "Sub-Inspecter", "to": "Sub-Inspector"}, {"column": "Designation", "from": "SI", "to": "Sub-Inspector"},
                        {"column": "District", "from": "jaipur", "to": "Jaipur"}, {"column": "District", "from": "जयपुर", "to": "Jaipur"}, {"column": "District", "from": "Jodhpr", "to": "Jodhpur"}],
             "blanks": [{"column": "Designation", "value": "NA"}]}
_PLACEHOLDER = re.compile(r"(?i)n/?a|n\.a\.?|#n/?a|nan|null|nil|none|-+|[—–]+|\?+|\.+|x{2,}|unknown|not\s+\w+(\s+\w+)?|लागू\s+नहीं|उपलब्ध\s+नहीं|ज्ञात\s+नहीं")


def _tidy_schema(cols):
    names = [c["name"] for c in cols]
    vals = sorted({v["v"] for c in cols for v in c["values"]})[:400]
    val = {"type": "string", "enum": vals} if vals else {"type": "string"}
    return {"type": "object", "properties": {
        "merges": {"type": "array", "maxItems": 12, "items": {"type": "object", "properties": {
            "column": {"type": "string", "enum": names}, "from": val, "to": val}, "required": ["column", "from", "to"]}},
        "blanks": {"type": "array", "maxItems": 6, "items": {"type": "object", "properties": {
            "column": {"type": "string", "enum": names}, "value": val}, "required": ["column", "value"]}}},
        "required": ["merges", "blanks"]}


def _tidy_text(cols):
    return "\n".join(f'Column "{c["name"]}":\n' + "\n".join(f'  {v["v"]}  ({v["n"]})' for v in c["values"]) for c in cols)


def _digits(s):
    return re.findall(r"\d+", _norm(s))


def _tidy_validate(raw, cols):
    """Keep only pairs inside one column's real values; the more frequent value wins; values that differ in their numbers are never merged."""
    by = {c["name"]: {v["v"]: v["n"] for v in c["values"]} for c in cols}
    merges, blanks, seen = [], [], set()
    for m in (raw.get("merges") or []):
        col, a, b = m.get("column"), m.get("from"), m.get("to")
        vals = by.get(col)
        if vals is None or a not in vals or b not in vals or a == b or _digits(a) != _digits(b):
            continue
        if vals[a] > vals[b]:
            a, b = b, a
        key = (col, a)
        if key in seen:
            continue
        seen.add(key)
        merges.append({"column": col, "from": a, "to": b})
    for x in (raw.get("blanks") or []):
        col, v = x.get("column"), x.get("value")
        if col in by and v in by[col] and _PLACEHOLDER.fullmatch(str(v).strip()) and (col, v) not in seen:
            seen.add((col, v))
            blanks.append({"column": col, "value": v})
    return {"merges": merges, "blanks": blanks}


def tidy_read(cols):
    w = _load()
    msgs = [{"role": "system", "content": TIDY_SYSTEM},
            {"role": "user", "content": _tidy_text(TIDY_COLS)}, {"role": "assistant", "content": json.dumps(TIDY_SHOT)},
            {"role": "user", "content": _tidy_text(cols)}]
    n = w.ask({"op": "count", "text": "\n".join(m["content"] for m in msgs) + "\n" * 8})["n"]
    if n * 1.05 + 400 > N_CTX:
        raise RuntimeError("Too many different values in these columns for the AI model to read at once.")
    t0 = time.time()
    text = w.ask({"messages": msgs, "schema": _tidy_schema(cols), "max_tokens": 420})["text"]
    try:
        raw = json.loads(text)
    except Exception:
        raw = {}
    out = _tidy_validate(raw, cols)
    out.update({"seconds": round(time.time() - t0, 2), "model": Path(_state["path"]).name})
    return out


def available():
    """True when a model file and a way to run it are both there."""
    return model_path() is not None and (_runner_path() is not None or _runtime_ok())


def local_chat(system, user, max_tokens=600):
    """Plain written answer from the local model (summaries, report wording). Used by the app's writing features when the
    Ollama service is not there but the AI pack is."""
    w = _load()
    return w.ask({"op": "chat", "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
                  "max_tokens": max_tokens, "temperature": 0.1}, timeout=240)["text"]


# --------------------------------------------------------------------------- routes
@bp.route("/api/ai/status")
def ai_status():
    p = model_path()
    run = _runner_path() is not None or _runtime_ok()
    return jsonify({"available": bool(p) and run, "model": p.name if p else None,
                    "size_mb": round(p.stat().st_size / 1048576) if p else None,
                    "loaded": bool(_worker and _worker.alive()), "runtime": run,
                    "backend": "llama-server" if _runner_path() is not None else ("library" if _runtime_ok() else None),
                    "error": _state["error"]})


@bp.route("/api/ai/warm", methods=["POST"])
def ai_warm():
    """Start loading the model in the background (opening the chat calls this), so the first question is not slow."""
    if not available():
        return jsonify({"started": False})
    if not (_worker and _worker.alive()) and not _lock.locked():
        def go():
            try:
                _load()
            except Exception as e:
                _state["error"] = str(e)
        threading.Thread(target=go, daemon=True).start()
    return jsonify({"started": True})


@bp.route("/api/ai/tidy", methods=["POST"])
def ai_tidy():
    body = request.get_json(silent=True) or {}
    cols = []
    for c in (body.get("columns") or [])[:4]:
        if not isinstance(c, dict) or not c.get("name"):
            continue
        vals = []
        for v in (c.get("values") or [])[:90]:
            if isinstance(v, dict) and str(v.get("v", "")).strip():
                vals.append({"v": str(v["v"])[:60], "n": int(v.get("n") or 1)})
        if len(vals) >= 2:
            cols.append({"name": str(c["name"])[:80], "values": vals})
    if not cols:
        return jsonify({"error": "columns with values are needed"}), 400
    try:
        return jsonify(tidy_read(cols))
    except Exception as e:  # optional: the app already shows the rule-based fixes
        _state["error"] = str(e)
        return jsonify({"error": str(e)}), 503


@bp.route("/api/ai/read", methods=["POST"])
def ai_read():
    body = request.get_json(silent=True) or {}
    q = str(body.get("question") or "").strip()
    cols = [c for c in (body.get("columns") or []) if isinstance(c, dict) and c.get("name")][:200]
    if not q or not cols:
        return jsonify({"error": "question and columns are needed"}), 400
    for c in cols:
        c["name"] = str(c["name"])
        c["values"] = [str(v) for v in (c.get("values") or [])][:60]
    try:
        hints = str(body.get("hints") or "")[:400] or None
        return jsonify(read_question(q[:500], cols, hints=hints))
    except Exception as e:  # the model is optional: say why and let the app carry on
        _state["error"] = str(e)
        return jsonify({"error": str(e)}), 503
