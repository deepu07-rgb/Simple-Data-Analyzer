"""The AI wording of finished findings: any number that is not in the findings makes the app throw the paragraph away."""
import pytest
from flask import Flask

import ai_narrate as N

FACTS = ["The file has 1,234 rows and 12 columns.",
         "By Level there are 3 different values; the biggest are “L5” 918 (74.4%), “L8” 200 (16.2%).",
         "“Basic pay”: total 2,50,00,000, average 20,259.5, from 18,000 to 1,44,200."]


def test_numbers_are_compared_in_one_form():
    assert N.numbers("1,23,456 and 123456 and 50.50 and 50.5 and 7.0 and .5") == {"123456", "50.5", "7", "0.5"}
    assert N.numbers("१२३ और ४.५") == {"123", "4.5"}                    # Hindi digits are digits
    assert N.extra_numbers("There are 1234 rows and 12 columns, 74.40 percent.", FACTS) == []
    assert N.extra_numbers("There are 1,235 rows.", FACTS) == ["1235"]


def test_a_paragraph_with_only_the_findings_numbers_is_returned():
    calls = []

    def chat(system, user, max_tokens):
        calls.append((system, user))
        return "Here is the paragraph:\nThe file holds 1,234 rows in 12 columns. Most staff, 918 (74.4%), are in L5 and 200 are in L8."
    out = N.narrate(FACTS, "en", chat=chat)
    assert out.startswith("The file holds 1,234 rows")
    assert len(calls) == 1 and "- The file has 1,234 rows" in calls[0][1]
    assert "Devanagari" not in calls[0][0]


def test_hindi_is_asked_for_hindi_and_hindi_digits_are_accepted():
    seen = {}

    def chat(system, user, max_tokens):
        seen["s"] = system
        return "फ़ाइल में १,२३४ पंक्तियाँ और 12 कॉलम हैं।"
    assert "१,२३४" in N.narrate(FACTS, "hi", chat=chat)
    assert "Devanagari" in seen["s"]


def test_an_extra_or_changed_number_is_refused_after_one_stricter_retry():
    answers = iter(["About 1,300 rows, 12 columns.", "The file has 1,234 rows, 12 columns and 40 groups."])
    seen = []

    def chat(system, user, max_tokens):
        seen.append(system)
        return next(answers)
    with pytest.raises(N.NarrateError) as e:
        N.narrate(FACTS, "en", chat=chat)
    assert e.value.status == 422 and "40" in str(e.value)
    assert len(seen) == 2 and seen[1].endswith(N.STRICT)


def test_the_retry_can_succeed():
    answers = iter(["There are 99 rows.", "There are 1,234 rows."])
    assert N.narrate(FACTS, "en", chat=lambda s, u, m: next(answers)) == "There are 1,234 rows."


def test_empty_or_rambling_answers_are_refused():
    with pytest.raises(N.NarrateError):
        N.narrate(FACTS, "en", chat=lambda s, u, m: "   ")
    with pytest.raises(N.NarrateError):
        N.narrate(FACTS, "en", chat=lambda s, u, m: "word " * 400)


def test_bad_input_is_refused():
    for bad in (None, "text", [], ["", "  "]):
        with pytest.raises(N.NarrateError) as e:
            N.narrate(bad, "en", chat=lambda s, u, m: "x")
        assert e.value.status == 400


def test_the_route(monkeypatch):
    app = Flask(__name__)
    app.register_blueprint(N.narrate_bp)
    c = app.test_client()
    monkeypatch.setattr(N, "_default_chat", lambda s, u, m=400: "The file has 1,234 rows.")
    r = c.post("/api/ai/narrate", json={"facts": FACTS, "lang": "en"})
    assert r.status_code == 200 and r.get_json()["text"] == "The file has 1,234 rows."
    monkeypatch.setattr(N, "_default_chat", lambda s, u, m=400: "The file has 5,000 rows.")
    r = c.post("/api/ai/narrate", json={"facts": FACTS})
    assert r.status_code == 422 and "5000" in r.get_json()["error"]
    assert c.post("/api/ai/narrate", json={"facts": []}).status_code == 400
    assert c.post("/api/ai/narrate", data="not json", content_type="text/plain").status_code == 400

    def nomodel(s, u, m=400):
        raise N.NarrateError("The local AI model is not installed.", 503)
    monkeypatch.setattr(N, "_default_chat", nomodel)
    assert c.post("/api/ai/narrate", json={"facts": FACTS}).status_code == 503


def test_without_the_ai_pack_the_default_chat_says_so(monkeypatch):
    import ai_api
    monkeypatch.setattr(ai_api, "available", lambda: False)
    with pytest.raises(N.NarrateError) as e:
        N._default_chat("s", "u")
    assert e.value.status == 503

    def boom(*a, **k):
        raise RuntimeError("out of memory")
    monkeypatch.setattr(ai_api, "available", lambda: True)
    monkeypatch.setattr(ai_api, "local_chat", boom)
    with pytest.raises(N.NarrateError) as e2:
        N._default_chat("s", "u")
    assert e2.value.status == 503 and "out of memory" in str(e2.value)
