"""Create a demo household so the app never opens empty.

Run from the repo root:  python3 scripts/seed_demo.py
It goes through the real API (same checks as the app) and writes to rota.db.
Suite 4B: four roommates, four chores, past chores done, one swap, Sam away.
"""
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))  # so `backend` imports work

from fastapi.testclient import TestClient  # noqa: E402

from backend.app.main import app, get_now  # noqa: E402

SUITE = {
    "name": "Suite 4B",
    "members": ["Maya", "Jordan", "Priya", "Sam"],
    "tasks": [
        {"name": "Bins", "weight": 1, "every_n_days": 2},
        {"name": "Kitchen", "weight": 2, "every_n_days": 3},
        {"name": "Bathroom", "weight": 3, "every_n_days": 7},
        {"name": "Vacuum", "weight": 2, "every_n_days": 7},
    ],
}


def iso(dt):
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def check(response):
    if response.status_code >= 400:
        sys.exit(f"{response.request.method} {response.request.url.path} failed: {response.text}")
    return response.json()


def main():
    now = datetime.now(timezone.utc)
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)

    with TestClient(app) as api:  # `with` runs startup, which creates the tables
        # Mid-semester: the household was set up 5 weeks ago, so there is history to be fair about.
        app.dependency_overrides[get_now] = lambda: now - timedelta(weeks=5)
        household = check(api.post("/households", json=SUITE))
        app.dependency_overrides.clear()
        hid = household["id"]
        members = {m["name"]: m["id"] for m in household["members"]}

        # Sam is away for a long weekend starting today.
        check(api.post(f"/households/{hid}/unavailability", json={
            "member_id": members["Sam"], "start": iso(today), "end": iso(today + timedelta(days=4)),
        }))

        rota = check(api.post(f"/households/{hid}/generate", json={"weeks": 8}))

        # Everything that has finished is done, except the most recent Kitchen turn (real life).
        finished = [s for s in rota if s["end"] <= iso(now)]
        late_kitchen = max((s for s in finished if s["task_name"] == "Kitchen"), key=lambda s: s["end"], default=None)
        for s in finished:
            if s is not late_kitchen:
                check(api.post(f"/slots/{s['id']}/complete"))

        # One agreed swap that keeps things fair: an upcoming turn moves from someone
        # who is ahead on that chore to someone who is behind on it and is free.
        turns = {score["member_name"]: score["chores"] for score in check(api.get(f"/households/{hid}/fairness"))}
        for slot in (s for s in rota if s["start"] > iso(now)):
            chore, giver = slot["task_name"], slot["member_name"]
            behind = sorted((name for name in members if turns[name][chore] < turns[giver][chore]),
                            key=lambda name: turns[name][chore])
            done = False
            for name in behind:
                if api.post(f"/slots/{slot['id']}/swap", json={"to_member": members[name]}).status_code == 200:
                    print(f"Swapped {chore} on {slot['start'][:10]} from {giver} to {name}")
                    done = True
                    break
            if done:
                break

    print(f"Created '{SUITE['name']}' as household {hid}. Open the app with ?h={hid}")


if __name__ == "__main__":
    main()
