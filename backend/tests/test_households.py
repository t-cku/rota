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
