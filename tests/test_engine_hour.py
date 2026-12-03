"""Hour-of-day grain for a date-time column: equal to what plain Python counts, as a chart and as a click filter."""
import random
from collections import Counter

import pytest

import engine as eng_mod


@pytest.fixture()
def eng():
    e = eng_mod.Engine(memory_limit="500MB")
    yield e
    e.close()


def make(n=5000, seed=5):
    r = random.Random(seed)
    rows, hours = [], []
    for i in range(n):
        h = r.choice([0, 1, 7, 8, 8, 8, 9, 17, 18, 18, 23])
        rows.append([f"2025-01-{1 + i % 28:02d} {h:02d}:{r.randint(0, 59):02d}:{r.randint(0, 59):02d}", str(round(r.uniform(5, 80), 2))])
        hours.append(h)
    return rows, hours


def test_hour_chart_and_filter(eng):
    rows, hours = make()
    info = eng.load_rows(["pickup", "fare"], rows, "t")
    i = info["id"]
    res = eng.chart_agg(i, x=0, time="hour", measures=[{"col": -1, "fn": "count"}], rank="label", max_cats=100)
    got = {r[0]: r[1] for r in res["rows"]}
    want = Counter(f"{h:02d}:00" for h in hours)
    assert got == dict(want)
    n = eng.rows(i, 0, 1, filters=[{"col": 0, "op": "bucket", "value": "hour", "value2": "08:00"}], count=True)["matched"]
    assert n == sum(1 for h in hours if h == 8)
