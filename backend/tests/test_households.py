FLAT = {
    "name": "Flat 3",
    "members": ["alice", "bob"],
    "tasks": [
        {"name": "sweep and mop", "weight": 3, "every_n_days": 7},
        {"name": "bins", "weight": 1, "every_n_days": 3},
    ],
}


def test_create_household(client):
    response = client.post("/households", json=FLAT)
    assert response.status_code == 201
    assert response.json() == {
        "id": 1,
        "name": "Flat 3",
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
