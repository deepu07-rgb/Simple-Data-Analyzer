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


def test_rewrite_needs_a_sentence_naming_a_real_column():
    ok, probs = ai_api._validate({"intent": "rewrite", "sentence": "how many rows have राशि more than 5000"}, COLS)
    assert ok["intent"] == "rewrite" and "राशि" in ok["sentence"] and not probs
    bad, probs = ai_api._validate({"intent": "rewrite", "sentence": "tell me a joke about cats"}, COLS)
    assert bad["intent"] == "none" and probs
    only, _ = ai_api._validate({"intent": "agg", "measure": "राशि", "fn": "sum", "sentence": "ignored"}, COLS)
    assert only["sentence"] == ""


def test_schema_offers_rewrite_and_requires_the_sentence_field():
    sc = ai_api._schema(COLS)
    assert "rewrite" in sc["properties"]["intent"]["enum"] and "sentence" in sc["required"]


def test_a_model_and_a_way_to_run_it_are_both_needed(tmp_path, monkeypatch):
    monkeypatch.setenv("STELLURA_MODEL", str(tmp_path / "none.gguf"))
    assert ai_api.available() is False


# ---- tidy: the model may only pair values that are really in one column
TCOLS = [{"name": "District", "values": [{"v": "Jaipur", "n": 50}, {"v": "jaipur", "n": 3}, {"v": "Jodhpr", "n": 1}, {"v": "Jodhpur", "n": 30}]},
         {"name": "Level", "values": [{"v": "L5", "n": 40}, {"v": "L6", "n": 30}, {"v": "NA", "n": 2}]}]


def test_tidy_keeps_only_real_pairs_and_the_common_spelling_wins():
    out = ai_api._tidy_validate({"merges": [
        {"column": "District", "from": "jaipur", "to": "Jaipur"},
        {"column": "District", "from": "Jodhpur", "to": "Jodhpr"},          # wrong way round: the common one must win
        {"column": "District", "from": "Jaipur", "to": "Kota"},             # Kota is not in the column
        {"column": "Level", "from": "L5", "to": "L6"},                      # different numbers are never merged
        {"column": "Level", "from": "jaipur", "to": "Jaipur"},              # a value of another column
    ], "blanks": [{"column": "Level", "value": "NA"}, {"column": "District", "value": "Jodhpr"}, {"column": "Nope", "value": "x"}]}, TCOLS)
    assert out["merges"] == [{"column": "District", "from": "jaipur", "to": "Jaipur"}, {"column": "District", "from": "Jodhpr", "to": "Jodhpur"}]
    assert out["blanks"] == [{"column": "Level", "value": "NA"}]            # a misspelt place is not a "no data" marker


def test_tidy_schema_limits_columns_and_values():
    sc = ai_api._tidy_schema(TCOLS)
    item = sc["properties"]["merges"]["items"]["properties"]
    assert item["column"]["enum"] == ["District", "Level"] and "Kota" not in item["from"]["enum"] and "Jaipur" in item["to"]["enum"]
    assert sc["properties"]["merges"]["maxItems"] == 12


def test_tidy_route_needs_columns_and_a_model(monkeypatch, tmp_path):
    monkeypatch.setenv("STELLURA_MODEL", str(tmp_path / "missing.gguf"))
    from app import app
    c = app.test_client()
    assert c.post("/api/ai/tidy", json={}).status_code == 400
    assert c.post("/api/ai/tidy", json={"columns": [{"name": "x", "values": [{"v": "only one", "n": 1}]}]}).status_code == 400
    r = c.post("/api/ai/tidy", json={"columns": [{"name": "x", "values": [{"v": "a", "n": 1}, {"v": "b", "n": 2}]}]})
    assert r.status_code == 503 and "model" in r.get_json()["error"].lower()
