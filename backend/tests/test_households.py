from datetime import datetime, timezone

from backend.app.main import app, get_now

FLAT = {
    "name": "Flat 3",
    "members": ["alice", "bob"],
    "tasks": [
        {"name": "sweep and mop", "weight": 3, "every_n_days": 7},
        {"name": "bins", "weight": 1, "every_n_days": 3},
    ],
}


def created_on(client, when):
    """Create FLAT as if today were `when`."""
    app.dependency_overrides[get_now] = lambda: datetime.fromisoformat(when).replace(tzinfo=timezone.utc)
    return client.post("/households", json=FLAT)


def test_create_household(client):
    response = created_on(client, "2026-11-01T09:00:00")  # a Sunday
    assert response.status_code == 201
    assert response.json() == {
        "id": 1,
        "name": "Flat 3",
        "start": "2026-11-01T00:00:00Z",
        "members": [{"id": 1, "name": "alice"}, {"id": 2, "name": "bob"}],
        "tasks": [
            {"id": 1, "name": "sweep and mop", "weight": 3, "every_n_days": 7},
            {"id": 2, "name": "bins", "weight": 1, "every_n_days": 3},
        ],
    }


def test_zero_weight_is_rejected(client):
    bad = {**FLAT, "tasks": [{"name": "bins", "weight": 0, "every_n_days": 7}]}
    assert client.post("/households", json=bad).status_code == 422


def test_no_members_is_rejected(client):
    assert client.post("/households", json={**FLAT, "members": []}).status_code == 422


def test_typo_in_field_name_is_rejected(client):
    bad = {**FLAT, "tasks": [{"name": "bins", "wieght": 1, "every_n_days": 7}]}
    assert client.post("/households", json=bad).status_code == 422


def test_duplicate_member_names_are_rejected(client):
    response = client.post("/households", json={**FLAT, "members": ["alice", "bob", "Alice "]})
    assert response.status_code == 422
    assert "member name 'Alice' is used more than once" in response.text


def test_duplicate_task_names_are_rejected(client):
    tasks = [{"name": "bins", "weight": 1, "every_n_days": 7}, {"name": "Bins", "weight": 2, "every_n_days": 3}]
    response = client.post("/households", json={**FLAT, "tasks": tasks})
    assert response.status_code == 422
    assert "task name 'Bins' is used more than once" in response.text


def test_blank_names_are_rejected(client):
    assert client.post("/households", json={**FLAT, "members": ["alice", "   "]}).status_code == 422
    assert client.post("/households", json={**FLAT, "name": "   "}).status_code == 422


def test_names_are_trimmed(client):
    response = client.post("/households", json={**FLAT, "name": " Flat 3 ", "members": [" alice ", "bob"]})
    assert response.json()["name"] == "Flat 3"
    assert response.json()["members"][0]["name"] == "alice"


def test_read_household(client):
    created = client.post("/households", json=FLAT).json()
    response = client.get("/households/1")
    assert response.status_code == 200
    assert response.json() == created


def test_read_unknown_household_is_404(client):
    response = client.get("/households/99")
    assert response.status_code == 404
    assert "household 99 not found" in response.text


def test_rota_starts_on_the_sunday_of_the_week_it_was_created(client):
    created = created_on(client, "2027-03-10T15:30:00").json()  # a Wednesday
    assert created["start"] == "2027-03-07T00:00:00Z"
    slots = client.post("/households/1/generate", json={"weeks": 1}).json()
    assert slots[0]["start"] == "2027-03-07T00:00:00Z"


def test_generating_again_later_keeps_the_same_start(client):
    created_on(client, "2027-03-10T15:30:00")
    client.post("/households/1/generate", json={"weeks": 4})
    app.dependency_overrides[get_now] = lambda: datetime(2027, 3, 24, tzinfo=timezone.utc)  # two weeks on
    slots = client.post("/households/1/generate", json={"weeks": 4}).json()
    assert slots[0]["start"] == "2027-03-07T00:00:00Z"
    assert client.get("/households/1").json()["start"] == "2027-03-07T00:00:00Z"
