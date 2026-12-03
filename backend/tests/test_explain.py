from backend.tests.test_rota import set_now
from backend.tests.test_households import FLAT  # alice = 1, bob = 2


def make_rota(client):
    set_now("2026-11-01T00:00:00")
    client.post("/households", json=FLAT)
    return client.post("/households/1/generate", json={"weeks": 2}).json()
    # slot 1: mop, alice, Nov 1-8      slot 2: bins, bob, Nov 1-4


def test_explain_first_slot(client):
    make_rota(client)
    response = client.get("/slots/1/explain")
    assert response.status_code == 200
    body = response.json()
    assert body["slot"]["task_name"] == "sweep and mop"
    assert body["weight"] == 3
    assert body["decided_by"] == "lowest_id"  # nobody has done anything yet
    assert body["picked_member_id"] == 1
    assert body["candidates"] == [
        {"member_id": 1, "member_name": "alice", "available": True, "turns": 0, "points": 0},
        {"member_id": 2, "member_name": "bob", "available": True, "turns": 0, "points": 0},
    ]


def test_explain_second_slot_uses_lowest_points(client):
    make_rota(client)
    body = client.get("/slots/2/explain").json()
    # Both have 0 bins turns; alice already has 3 points from mopping.
    assert body["decided_by"] == "lowest_points"
    assert body["picked_member_id"] == 2


def test_explain_agrees_with_every_generated_slot(client):
    rota = make_rota(client)
    for slot in rota:
        assert client.get(f"/slots/{slot['id']}/explain").json()["picked_member_id"] == slot["member_id"]


def test_explain_shows_away_member(client):
    make_rota(client)
    client.post("/households/1/unavailability", json={
        "member_id": 2, "start": "2026-11-01T00:00:00Z", "end": "2026-11-02T00:00:00Z"})
    body = client.get("/slots/2/explain").json()
    assert body["candidates"][1]["available"] is False
    assert body["decided_by"] == "only_one_free"


def test_explain_after_swap_still_shows_the_rule(client):
    make_rota(client)
    client.post("/slots/1/swap", json={"to_member": 2})
    body = client.get("/slots/1/explain").json()
    assert body["slot"]["swapped"] is True
    assert body["slot"]["member_id"] == 2
    assert body["picked_member_id"] == 1  # the rule's pick, before the swap


def test_explain_unknown_slot_is_404(client):
    assert client.get("/slots/99/explain").status_code == 404
