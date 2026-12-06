# Rota

A fair chore rota for shared households, such as randomly assigned freshman
roommates who would rather not argue about the bins.

Rota acts as a neutral referee. It hands out chores with one fixed rule, shows
that the result is fair, and explains any decision in plain words ("Why me?").

<!-- TODO: add a 20-second GIF: Now board → Why me? → swap → table updates -->

## What it does

- **Setup:** name the household, add roommates and chores. Each chore has an
  effort (1–3 points) and a frequency (every N days).
- **Now:** every chore due right now and who has it. Tick it off when it's done,
  or swap it to someone else.
- **Why me?:** for any chore, the rule applied step by step, so you can see who
  was free, who had the fewest turns and who had the fewest points.
- **Turns per chore:** how many times each roommate has had each chore, with
  the *spread* (most minus fewest). A spread of 0 or 1 means it's fair.
- **Away dates:** pick a name and days on a calendar; the rota is planned again
  around them. A turn nobody is free for shows as *open*, for anyone to
  volunteer.

## The fair rule

Each chore goes to the roommate who is free and:

1. has done **this chore** the fewest times; if tied,
2. has the fewest **total points**; if still tied,
3. has the lowest id (so the same inputs always give the same rota).

Fair means a fair share of each *type* of work, not just equal points: nobody
gets stuck with the bathroom every week even if their points add up.

The rule lives in one function (`engine/assignment.py: rank`). Both the rota
generator and the "Why me?" explanation use it, so they can't disagree, and a
test checks that on every generated slot.

## Design decisions

- **No leaderboard.** Ranking roommates you met two weeks ago turns a fairness
  tool into a shaming tool. Share of work is alphabetical, and skipped chores
  are shown plainly, not in red.
- **The table is the proof.** "Turns per chore" with a spread row answers "is
  this fair?" faster than a chart.
- **Errors keep what you typed.** A rejected name or date is flagged next to
  the field with a plain-language fix; nothing is cleared.
- **A swap is never undone.** Two people agreed on it, so planning the rota
  again keeps it.
- **No logins.** One shared link per household (`?h=1`). It's a small tool for
  people who share a kitchen.
- **Look:** a transit timetable. IBM Plex Sans and Mono, a warm off-white
  background, black rules, square edges, and one colour per roommate as the
  only colour (always shown with an initial too).

## Architecture

A modular monolith:

| Folder | What | Notes |
|---|---|---|
| `engine/` | Pure Python: assignment, fairness, explanation | No third-party packages, no I/O |
| `backend/` | FastAPI + SQLAlchemy + SQLite (`rota.db`) | Thin: load from DB → call engine → save |
| `frontend/` | React + TypeScript + Vite | One screen; plain CSS with design tokens |
| `scripts/seed_demo.py` | Creates a demo household | Goes through the real API |

### Endpoints

`POST /households` · `GET /households/{id}` · `POST /households/{id}/unavailability` ·
`POST /households/{id}/generate {weeks}` · `GET /households/{id}/rota` ·
`GET /households/{id}/fairness` · `POST /slots/{id}/complete` ·
`POST /slots/{id}/swap {to_member}` · `GET /slots/{id}/explain`

## Run it

Tested with Python 3.12 and Node 24.

```sh
pip install -r backend/requirements.txt
python3 scripts/seed_demo.py            # optional: demo household "Suite 4B"
uvicorn backend.app.main:app --reload   # from the repo root, port 8000

cd frontend
npm install
npm run dev                             # http://localhost:5173/?h=1
```

Without `?h=…` the app opens on setup.

### Hosting

`render.yaml` deploys two free Render services: the API (`rota-api`) and the
frontend as a static site (`rota`). The free API sleeps when idle, so the first
visit after a quiet spell shows "Waking up the demo server" for up to a minute.
Its disk is wiped on each deploy and wake-up, and it re-seeds the Suite 4B demo,
so visitors' clicks don't stick.

### Tests

```sh
pytest                      # engine + backend
cd frontend && npm test     # frontend helpers (Vitest)
```

## Known limitations and trade-offs

- **Setup is one-time.** There's no way to edit chores or roommates after the
  household is created.
- **The shared link is guessable** (`?h=1`, `?h=2`, …), and anyone with it can
  tick, swap or add away dates for anyone. Fine for a demo. To scale it I would
  use unguessable link tokens, light identity without passwords (magic links or
  a PIN), an activity log with undo, and rate limiting.
- **Best for 3+ roommates.** Someone away for any part of a chore's window
  can't get that turn, so a weekly chore skips anyone away even one day of
  that week. If nobody is free, the turn is left **open** and shown as
  "Nobody's free, anyone can volunteer". It's a guide, not a contract. In a
  simulation of 15 weeks with random trips, 4 roommates left 0.2–1.6% of
  turns open; 2 roommates left 5–11%.
- **UTC only,** no time zones.
- **Swaps and fairness:** the generator doesn't know about kept swaps, so its
  counts can be off by a chore or two after one.
- A rota starts on the Sunday of the week the household was made; everyone's counts start at 0.
