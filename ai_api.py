"""Optional local AI model: reads a question the built-in rules could not, and returns a PLAN.

The model never sees the rows and never produces a number. It is given the column names and a
few values of the open file, and it may only answer with a small JSON plan (what to count, by
which column, for which values). Its output is constrained to that JSON shape, and the column
names are constrained to the real ones; values are checked here against the values the app
sent. The app then calculates the answer itself, exactly as for a question the rules understood.

The model is a quantized GGUF file (Q4_K_M, about 2.5 GB; recommended: Qwen3-4B-Instruct-2507) run on the CPU with llama-cpp-python,
so it fits a computer with 8 GB of RAM. Put the file in <STELLURA_HOME>/models/ or
<app folder>/models/, or point STELLURA_MODEL at it. Without it, everything else still works.
"""
import os
import re
import json
import time
import threading
import unicodedata
from pathlib import Path

from flask import Blueprint, request, jsonify

bp = Blueprint("ai", __name__)

INTENTS = ["agg", "count", "distinct", "count_by", "agg_by", "top", "trend", "corr", "dist", "none"]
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


_worker = _Worker()


def _load():
    with _lock:
        p = model_path()
        if p is None:
            raise RuntimeError("No model file found. Put a .gguf model in the 'models' folder.")
        if _worker.alive() and _worker.path == str(p):
            return _worker
        t0 = time.time()
        _worker.start(p)
        _state["llm"], _state["path"], _state["load_s"], _state["error"] = True, str(p), round(time.time() - t0, 1), None
        return _worker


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
        },
        "required": ["intent", "measure", "fn", "by", "filters", "sort"],
    }


SYSTEM = """You turn a user's question about a table into a JSON plan. You never calculate anything.
The question may be in English, Hindi (Devanagari) or Hinglish (Hindi in Roman letters).
Use ONLY the column names given, spelled exactly. For a filter value, copy one of the listed values of that column exactly
(the user may spell it in another script, e.g. "jaipur" = "जयपुर", "chini" = "चीनी").

intent:
- "agg": one number from a number column (total/sum, average, median), maybe for some values. e.g. "kota me total amount" -> measure Amount, fn sum, filter District=Kota
- "count": how many rows, maybe for some values. e.g. "kitne aavedan pending hain" -> filter Status=Pending
- "distinct": how many different values a column has -> by = that column
- "count_by": how many rows in each group -> by = group column
- "agg_by": total/average of a number column for each group -> measure, fn, by
- "top": which group has the highest/lowest total or average -> measure, fn, by, sort desc (highest) or asc (lowest)
- "trend": a number over time -> measure, fn, by = the date/month column
- "corr": are two number columns related -> measure = one, by = the other
- "dist": spread/distribution of one number column -> measure
- "none": the question is not about this table or you are unsure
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
    if probs and intent != "none":
        intent = "none"
    return {"intent": intent, "measure": m, "fn": fn, "by": b, "filters": fl,
            "sort": "asc" if plan.get("sort") == "asc" else "desc"}, probs


SHOT_COLS = [{"name": "Block", "kind": "category", "values": ["Ajmer", "Kishangarh", "Beawar"]},
             {"name": "Scheme", "kind": "category", "values": ["Pension", "Ration", "Housing"]},
             {"name": "Status", "kind": "category", "values": ["Pending", "Approved", "Rejected"]},
             {"name": "Amount", "kind": "number"}, {"name": "Age", "kind": "number"}, {"name": "Applied_On", "kind": "date"}]
SHOTS = [
    ("beawar me pension ka kul amount kitna hai", None,
     {"intent": "agg", "measure": "Amount", "fn": "sum", "by": None, "filters": [{"column": "Block", "value": "Beawar"}, {"column": "Scheme", "value": "Pension"}], "sort": "desc"}),
    ("har yojana me kitne aavedan pending hain", None,
     {"intent": "count_by", "measure": None, "fn": "sum", "by": "Scheme", "filters": [{"column": "Status", "value": "Pending"}], "sort": "desc"}),
    ("किस ब्लॉक में औसत आयु सबसे कम है", None,
     {"intent": "top", "measure": "Age", "fn": "avg", "by": "Block", "filters": [], "sort": "asc"}),
    ("mahine ke hisab se rashi", "rashi = Amount",
     {"intent": "trend", "measure": "Amount", "fn": "sum", "by": "Applied_On", "filters": [], "sort": "desc"}),
    ("what is the capital of france", None,
     {"intent": "none", "measure": None, "fn": "sum", "by": None, "filters": [], "sort": "desc"}),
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


# --------------------------------------------------------------------------- routes
@bp.route("/api/ai/status")
def ai_status():
    p = model_path()
    return jsonify({"available": bool(p) and _runtime_ok(), "model": p.name if p else None,
                    "size_mb": round(p.stat().st_size / 1048576) if p else None,
                    "loaded": _worker.alive(), "runtime": _runtime_ok(), "error": _state["error"]})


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
