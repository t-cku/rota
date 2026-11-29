import pytest

from backend.tests.test_rota import set_now
from backend.tests.test_households import FLAT  # alice = 1, bob = 2


@pytest.fixture
def rota(client):
    set_now("2026-11-01T00:00:00")
    client.post("/households", json=FLAT)
    return client.post("/households/1/generate", json={"weeks": 2}).json()
    # slot 1: mop, alice, Nov 1-8      slot 2: bins, bob, Nov 1-4


def test_complete(client, rota):
    response = client.post("/slots/1/complete")
    assert response.status_code == 200
    assert response.json()["status"] == "done"
    assert client.get("/households/1/rota").json()[0]["status"] == "done"


def test_complete_twice_is_harmless(client, rota):
    client.post("/slots/1/complete")
    assert client.post("/slots/1/complete").json()["status"] == "done"


def test_unknown_slot_is_404(client, rota):
    assert client.post("/slots/99/complete").status_code == 404
    assert client.post("/slots/99/swap", json={"to_member": 2}).status_code == 404


def test_swap(client, rota):
    response = client.post("/slots/1/swap", json={"to_member": 2})
    assert response.status_code == 200
    assert response.json()["member_name"] == "bob"
    assert client.get("/households/1/rota").json()[0]["member_name"] == "bob"


def test_swap_to_member_of_another_household_is_404(client, rota):
    client.post("/households", json={**FLAT, "name": "Flat 4"})  # members 3 and 4
    response = client.post("/slots/1/swap", json={"to_member": 3})
    assert response.status_code == 404
    assert "member 3 is not in household 1" in response.text


def test_swap_done_slot_is_409(client, rota):
    client.post("/slots/1/complete")
    response = client.post("/slots/1/swap", json={"to_member": 2})
    assert response.status_code == 409
    assert "slot 1 is done" in response.text


def test_swap_to_same_member_is_409(client, rota):
    response = client.post("/slots/1/swap", json={"to_member": 1})
    assert response.status_code == 409
    assert "already alice's" in response.text


def test_swap_to_unavailable_member_is_409(client, rota):
    client.post("/households/1/unavailability",
                json={"member_id": 2, "start": "2026-11-05T00:00:00Z", "end": "2026-11-06T00:00:00Z"})
    response = client.post("/slots/1/swap", json={"to_member": 2})  # Nov 1-8 overlaps Bob's day away
    assert response.status_code == 409
    assert "bob is unavailable" in response.text


def test_generate_again_keeps_an_agreed_swap(client, rota):
    # slot 5 = mop, Nov 8-15. On Nov 2 its owner swaps just that one chore.
    set_now("2026-11-02T00:00:00")
    owner = client.get("/households/1/rota").json()[4]
    other = 1 if owner["member_id"] == 2 else 2
    client.post("/slots/5/swap", json={"to_member": other})

    second = client.post("/households/1/generate", json={"weeks": 2}).json()
    swapped = [s for s in second if s["id"] == 5]
    assert swapped and swapped[0]["member_id"] == other and swapped[0]["swapped"] is True
    assert len(second) == len(rota)  # no duplicate mop slot for Nov 8
