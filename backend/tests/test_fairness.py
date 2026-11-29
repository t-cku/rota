from backend.tests.test_rota import set_now
from backend.tests.test_households import FLAT  # alice = 1, bob = 2


def test_fairness_scoreboard(client):
    set_now("2026-11-01T00:00:00")
    client.post("/households", json=FLAT)
    client.post("/households/1/generate", json={"weeks": 2})
    client.post("/slots/1/complete")  # alice's mop (3 points)

    response = client.get("/households/1/fairness")
    assert response.status_code == 200
    assert response.json() == [
        {"member_id": 1, "member_name": "alice", "points_assigned": 6, "points_done": 3,
         "chores": {"sweep and mop": 1, "bins": 3}},
        {"member_id": 2, "member_name": "bob", "points_assigned": 5, "points_done": 0,
         "chores": {"sweep and mop": 1, "bins": 2}},
    ]


def test_fairness_before_generating_is_all_zero(client):
    client.post("/households", json=FLAT)
    scores = client.get("/households/1/fairness").json()
    assert [s["points_assigned"] for s in scores] == [0, 0]


def test_fairness_unknown_household_is_404(client):
    assert client.get("/households/99/fairness").status_code == 404
