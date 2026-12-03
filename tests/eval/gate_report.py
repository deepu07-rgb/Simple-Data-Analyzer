"""Score 'rules first, then the model' with and without the safeguard, from chat_eval.js result files.

Safeguard: when the rules refuse, the model's plan is used only if every column in it is mentioned by the
question (by name, a synonym, or one of its values), or is the date column of a trend. Otherwise: refuse.
usage: python tests/eval/gate_report.py RESULTS.json [MENTIONS.json]
(MENTIONS: a run whose rows carry 'mentioned'/'mvals', when RESULTS was made before they were recorded)
"""
import json, sys, subprocess
from collections import Counter

# the column names of each evaluation file, read from the question sets
HEAD = json.loads(subprocess.run(["node", "-e", "const a=require('./tests/eval/chat_questions'),b=require('./tests/eval/chat_questions_b');"
    "console.log(JSON.stringify({A:{'hindi-file':a.HINDI.headers,'english-file':a.ENGLISH.headers},B:{'hindi-file':b.HINDI.headers,'english-file':b.ENGLISH.headers}}))"],
    capture_output=True, text=True, check=True).stdout)

res = json.load(open(sys.argv[1]))
SETB = "evalB" in sys.argv[1]
ment = {r["q"]: r for r in json.load(open(sys.argv[2]))} if len(sys.argv) > 2 else {}


def allowed(r):
    m = ment.get(r["q"], r)
    return set(m.get("mentioned") or []) | set(m.get("mvals") or [])


def plan_of(r):
    if r.get("plan"):
        return r["plan"]
    g = (r.get("got") or {}).get("model")
    if not g:
        return None
    H = HEAD["B" if SETB else "A"][r["file"]]
    nm = lambda i: H[i] if i is not None and i >= 0 else None
    it = g["intent"]
    meas = nm(g.get("y")) if it in ("agg", "agg_by", "top", "trend", "corr") else nm(g.get("x")) if it == "dist" else None
    by = nm(g.get("x")) if it in ("count_by", "agg_by", "top", "trend", "corr") else nm(g.get("y")) if it == "distinct" else None
    return {"intent": it, "measure": meas, "by": by, "filters": [{"column": H[c["col"]], "value": c["value"]} for c in g.get("conds") or []]}


def gate_ok(r):
    p = plan_of(r)
    if not p or p.get("intent") == "none":
        return False
    ok = allowed(r)
    need = [p.get("measure"), p.get("by")] + [f["column"] for f in p.get("filters") or []]
    for i, c in enumerate(need):
        if c is None:
            continue
        if i == 1 and p.get("intent") == "trend":
            continue                      # "monthly", "har mahine": the date column need not be named
        if c not in ok:
            return False
    return True


def rules_of(r):
    m = ment.get(r["q"])
    return m["rules"] if m else r["rules"]


rows = {"rules": Counter(), "rules+model": Counter(), "rules+model+safeguard": Counter()}
for r in res:
    ru = rules_of(r)
    rows["rules"][ru] += 1
    rows["rules+model"][ru if ru != "refused" else (r["model"] or "refused")] += 1
    rows["rules+model+safeguard"][ru if ru != "refused" else (r["model"] if gate_ok(r) else "refused")] += 1
n = len(res)
for k, c in rows.items():
    print(f"{k:24} right {c['right']:3}/{n}  wrong {c['wrong']:3}  refused {c['refused']:3}")

# what the person sees with "answer when grounded, otherwise ask first" (the chat's behaviour)
c = Counter()
for r in res:
    ru = rules_of(r)
    if ru != "refused":
        c["rules " + ru] += 1
    elif not plan_of(r) or plan_of(r).get("intent") == "none" or r["model"] in (None, "refused"):
        c["refused"] += 1
    elif gate_ok(r):
        c["model answered, " + r["model"]] += 1
    else:
        c["model asked first, " + r["model"]] += 1
print("chat as built:", ", ".join(f"{k}: {v}" for k, v in sorted(c.items())))
print(f"  -> shown without asking and wrong: {c['rules wrong'] + c['model answered, wrong']}/{n};"
      f" right without asking: {c['rules right'] + c['model answered, right']}/{n}; right after one 'Yes': {c['model asked first, right']}")
