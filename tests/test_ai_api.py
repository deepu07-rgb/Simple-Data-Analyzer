"""The optional AI model's plan is kept to the real file: unknown values and missing columns are refused."""
import ai_api

COLS = [{"name": "जिला", "kind": "category", "values": ["अजमेर", "जयपुर"]},
        {"name": "राशि", "kind": "number", "values": []}]


def test_known_value_kept_and_spelling_normalised():
    plan, probs = ai_api._validate({"intent": "agg", "measure": "राशि", "fn": "sum", "by": None,
                                    "filters": [{"column": "जिला", "value": " जयपुर "}]}, COLS)
    assert probs == [] and plan["intent"] == "agg" and plan["filters"] == [{"column": "जिला", "value": "जयपुर"}]


def test_value_not_in_file_refuses_the_plan():
    plan, probs = ai_api._validate({"intent": "agg", "measure": "राशि", "fn": "sum",
                                    "filters": [{"column": "जिला", "value": "दिल्ली"}]}, COLS)
    assert plan["intent"] == "none" and probs


def test_unknown_column_or_missing_measure_refuses():
    plan, _ = ai_api._validate({"intent": "agg_by", "measure": "Amount", "fn": "avg", "by": "जिला", "filters": []}, COLS)
    assert plan["intent"] == "none"
    plan, _ = ai_api._validate({"intent": "count_by", "measure": None, "fn": "sum", "by": "जिला", "filters": []}, COLS)
    assert plan["intent"] == "count_by" and plan["by"] == "जिला"


def test_schema_limits_columns_and_values():
    sc = ai_api._schema(COLS)
    assert sc["properties"]["by"]["anyOf"][0]["enum"] == ["जिला", "राशि"]
    assert sc["properties"]["measure"]["anyOf"][0]["enum"] == ["राशि"]
    assert set(sc["properties"]["filters"]["items"]["properties"]["value"]["enum"]) == {"अजमेर", "जयपुर"}


def test_routes_without_a_model(monkeypatch, tmp_path):
    monkeypatch.setenv("STELLURA_MODEL", str(tmp_path / "missing.gguf"))
    from app import app
    c = app.test_client()
    assert c.get("/api/ai/status").get_json()["available"] is False
    r = c.post("/api/ai/read", json={"question": "kul rashi", "columns": COLS})
    assert r.status_code == 503 and "model" in r.get_json()["error"].lower()
    assert c.post("/api/ai/read", json={}).status_code == 400
