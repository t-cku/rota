import pytest

from backend.tests.test_households import FLAT

AWAY = {"member_id": 2, "start": "2026-11-10T00:00:00Z", "end": "2026-11-14T00:00:00Z"}


@pytest.fixture
def household(client):
    return client.post("/households", json=FLAT).json()  # alice = member 1, bob = member 2


def test_add_unavailability(client, household):
    response = client.post("/households/1/unavailability", json=AWAY)
    assert response.status_code == 201
    assert response.json() == {"id": 1, **AWAY}


def test_unknown_household_is_404(client, household):
    assert client.post("/households/99/unavailability", json=AWAY).status_code == 404


def test_member_from_another_household_is_404(client, household):
    client.post("/households", json={**FLAT, "name": "Flat 4"})  # members 3 and 4
    response = client.post("/households/1/unavailability", json={**AWAY, "member_id": 3})
    assert response.status_code == 404
    assert "member 3 is not in household 1" in response.text


def test_end_must_be_after_start(client, household):
    bad = {**AWAY, "end": AWAY["start"]}
    response = client.post("/households/1/unavailability", json=bad)
    assert response.status_code == 422
    assert "end must be after start" in response.text


def test_time_without_timezone_is_rejected(client, household):
    bad = {**AWAY, "start": "2026-11-10T00:00:00"}
    assert client.post("/households/1/unavailability", json=bad).status_code == 422


def test_non_utc_time_is_rejected(client, household):
    bad = {**AWAY, "start": "2026-11-10T00:00:00+01:00"}
    response = client.post("/households/1/unavailability", json=bad)
    assert response.status_code == 422
    assert "times must be in UTC" in response.text
