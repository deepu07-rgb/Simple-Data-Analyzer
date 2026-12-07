"""Put findings that the app has ALREADY counted into a short written paragraph, with the local AI model (optional).

The model never sees rows and never produces a figure: it is given the finished list of findings ("The file has 1,234 rows ...") and may only
re-word them. The reply is checked by the app before anyone sees it: every number in the paragraph must also be written in the findings
(commas, a trailing .0 and Hindi digits are not counted as a difference). One extra or changed number and the whole paragraph is thrown away.

    POST /api/ai/narrate   {"facts": ["...", "..."], "lang": "en" | "hi"}   ->   {"text": "..."}      422 when the check fails, 503 when there is no model
"""
import re
from decimal import Decimal, InvalidOperation

from flask import Blueprint, jsonify, request

narrate_bp = Blueprint("narrate", __name__)

MAX_FACTS, MAX_FACT_CHARS, MAX_WORDS = 40, 500, 160
_NUM = re.compile(r"\d[\d,]*(?:\.\d+)?|\.\d+")
_DEVA = str.maketrans("०१२३४५६७८९", "0123456789")


class NarrateError(Exception):
    def __init__(self, message, status=422):
        super().__init__(message)
        self.status = status


def _canon(token):
    """'1,23,456' -> '123456', '50.50' -> '50.5', '.5' -> '0.5', '7.0' -> '7'."""
    t = token.replace(",", "")
    try:
        d = Decimal(t)
    except InvalidOperation:
        return t
    s = format(d.normalize(), "f")
    return s


def numbers(text):
    """The set of numbers written in a text, in one canonical form (Hindi digits are read as digits)."""
    return {_canon(m.group(0)) for m in _NUM.finditer(str(text).translate(_DEVA))}


def extra_numbers(paragraph, facts):
    allowed = set()
    for f in facts:
        allowed |= numbers(f)
    return sorted(numbers(paragraph) - allowed)


SYSTEM = {
    "en": ("You help an office write a short summary of a data file. You are given findings that were already counted. "
           "Re-word them as ONE short paragraph (at most 110 words) for a senior reader. Rules: use only the findings; copy every number exactly as written "
           "(do not round, convert, add, subtract or work out any new number); do not use lists or headings; do not give advice or reasons that are not in the findings."),
    "hi": ("You help an office write a short summary of a data file. You are given findings that were already counted. "
           "Re-word them as ONE short paragraph (at most 110 words) in simple Hindi (Devanagari) for a senior reader. Rules: use only the findings; copy every number exactly as written "
           "(do not round, convert, add, subtract or work out any new number); do not use lists or headings; do not give advice or reasons that are not in the findings."),
}
STRICT = " Your last answer contained a number that is not in the findings. Write it again and use ONLY numbers that appear in the findings."


def _default_chat(system, user, max_tokens=400):
    try:
        import ai_api
    except Exception as e:                                   # the AI pack is optional
        raise NarrateError("The local AI model is not installed.", 503) from e
    try:
        if not ai_api.available():
            raise NarrateError("The local AI model is not installed. Use Start menu > Stellura > Install AI pack.", 503)
        return ai_api.local_chat(system, user, max_tokens=max_tokens)
    except NarrateError:
        raise
    except Exception as e:
        raise NarrateError("The local AI model could not answer: " + str(e), 503) from e


def narrate(facts, lang="en", chat=None):
    """facts: list of finished sentences. Returns the paragraph, or raises NarrateError (422 = the model's wording was refused, 503 = no model)."""
    if not isinstance(facts, list):
        raise NarrateError("facts must be a list of sentences", 400)
    facts = [str(f).strip()[:MAX_FACT_CHARS] for f in facts if str(f).strip()][:MAX_FACTS]
    if not facts:
        raise NarrateError("There are no findings to word.", 400)
    chat = chat or _default_chat
    system = SYSTEM["hi" if lang == "hi" else "en"]
    user = "Findings:\n" + "\n".join("- " + f for f in facts)
    last = []
    for attempt in range(2):
        text = (chat(system + (STRICT if attempt else ""), user, 400) or "").strip()
        text = re.sub(r"^(?:here is|here's)[^\n:]*:\s*", "", text, flags=re.I).strip()
        if not text or len(text.split()) > MAX_WORDS * 2:
            last = ["(empty or too long)"]
            continue
        last = extra_numbers(text, facts)
        if not last:
            return text
    raise NarrateError("The AI wording was thrown away because it used a number that is not in the findings (" + ", ".join(last[:4]) + "). The findings above are unchanged.", 422)


@narrate_bp.route("/api/ai/narrate", methods=["POST"])
def ai_narrate():
    body = request.get_json(silent=True) or {}
    try:
        text = narrate(body.get("facts"), "hi" if body.get("lang") == "hi" else "en")
    except NarrateError as e:
        return jsonify({"error": str(e)}), e.status
    return jsonify({"text": text})
