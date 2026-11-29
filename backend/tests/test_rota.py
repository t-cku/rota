from datetime import datetime, timezone

import pytest

from backend.app.main import app, get_now
from backend.tests.test_households import FLAT  # alice = 1, bob = 2; mop w3 every 7d, bins w1 every 3d


def set_now(when):
    app.dependency_overrides[get_now] = lambda: datetime.fromisoformat(when).replace(tzinfo=timezone.utc)


@pytest.fixture
def household(client):
    set_now("2026-11-01T00:00:00")  # before the rota starts, so every slot is in the future
    return client.post("/households", json=FLAT).json()


def test_rota_is_empty_before_generating(client, household):
    assert client.get("/households/1/rota").json() == []


def test_generate_two_weeks(client, household):
    response = client.post("/households/1/generate", json={"weeks": 2})
    assert response.status_code == 200
    slots = response.json()
    # mop every 7 days -> 2 slots; bins every 3 days -> days 0, 3, 6, 9, 12 -> 5 slots
    assert len(slots) == 7
    assert slots[0] == {
        "id": 1, "task_id": 1, "task_name": "sweep and mop", "member_id": 1, "member_name": "alice",
        "start": "2026-11-01T00:00:00Z", "end": "2026-11-08T00:00:00Z", "status": "pending",
        "swapped": False,
    }
    assert client.get("/households/1/rota").json() == slots


def test_generate_again_keeps_the_past_and_respects_new_holiday(client, household):
    first = client.post("/households/1/generate", json={"weeks": 2}).json()

    # On 8 Nov, Bob says he's away for the coming week, and we generate again.
    set_now("2026-11-08T00:00:00")
    client.post("/households/1/unavailability",
                json={"member_id": 2, "start": "2026-11-08T00:00:00Z", "end": "2026-11-15T00:00:00Z"})
    second = client.post("/households/1/generate", json={"weeks": 2}).json()

    past_first = [s for s in first if s["start"] < "2026-11-08"]
    past_second = [s for s in second if s["start"] < "2026-11-08"]
    assert past_second == past_first  # the past didn't change at all (same ids too)

    future = [s for s in second if s["start"] >= "2026-11-08"]
    assert future and all(s["member_name"] == "alice" for s in future)  # Bob is away
    assert len(second) == len(first)  # replaced, not duplicated


def test_generate_unknown_household_is_404(client, household):
    assert client.post("/households/99/generate", json={"weeks": 2}).status_code == 404
    assert client.get("/households/99/rota").status_code == 404


@pytest.mark.parametrize("weeks", [0, -1, 53])
def test_weeks_out_of_range_is_rejected(client, household, weeks):
    assert client.post("/households/1/generate", json={"weeks": weeks}).status_code == 422


def test_first_generate_fills_the_past_too(client, household):
    set_now("2026-11-28T00:00:00")  # rota starts 1 Nov, but we only generate on the 28th
    slots = client.post("/households/1/generate", json={"weeks": 2}).json()
    assert len(slots) == 7
    assert slots[0]["start"] == "2026-11-01T00:00:00Z"
