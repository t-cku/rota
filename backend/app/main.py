"""The API. Each endpoint: load from the database -> call the engine -> save."""
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session

from engine import models
from engine.assignment import assign
from engine.explain import explain
from engine.fairness import scoreboard

from .db import Base, engine, get_db
from .schemas import (
    CandidateOut,
    ExplanationOut,
    GenerateIn,
    HouseholdIn,
    HouseholdOut,
    MemberOut,
    ScoreOut,
    SlotOut,
    SwapIn,
    TaskOut,
    UnavailabilityIn,
    UnavailabilityOut,
)
from .tables import HouseholdRow, MemberRow, SlotRow, TaskRow, UnavailabilityRow



@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)  # no migrations: create tables on startup
    yield


app = FastAPI(title="Rota", lifespan=lifespan)

# When hosted, the frontend lives on another address, so the browser needs our permission to call us.
# Any site may: there are no logins or cookies to protect, and the API is public anyway.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# SQLite has no timezones, so we store plain UTC times and add "UTC" back when reading.
def to_db(dt):
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


def from_db(dt):
    return dt.replace(tzinfo=timezone.utc)


def get_now():
    """The current time. Tests replace this so they don't depend on today's date."""
    return datetime.now(timezone.utc)


def start_of_week(now):
    """Midnight UTC on the Sunday of this week (Sunday itself if today is Sunday)."""
    days_since_sunday = (now.weekday() + 1) % 7  # weekday(): Monday = 0 ... Sunday = 6
    return (now - timedelta(days=days_since_sunday)).replace(hour=0, minute=0, second=0, microsecond=0)


def get_household(db, household_id):
    """Load a household, or reply 404 if it doesn't exist."""
    household = db.get(HouseholdRow, household_id)
    if household is None:
        raise HTTPException(status_code=404, detail=f"household {household_id} not found")
    return household


@app.get("/health")
def health():
    return {"status": "ok"}


def household_out(household):
    """Database row -> JSON reply."""
    return HouseholdOut(
        id=household.id,
        name=household.name,
        start=from_db(household.start),
        members=[MemberOut(id=m.id, name=m.name) for m in household.members],
        tasks=[
            TaskOut(id=t.id, name=t.name, weight=t.weight, every_n_days=t.every_n_days)
            for t in household.tasks
        ],
    )


@app.post("/households", response_model=HouseholdOut, status_code=201)
def create_household(body: HouseholdIn, db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    """Create a household together with its members and tasks. Its rota starts this week."""
    household = HouseholdRow(name=body.name, start=to_db(start_of_week(now)))
    household.members = [MemberRow(name=name) for name in body.members]
    household.tasks = [
        TaskRow(name=t.name, weight=t.weight, every_n_days=t.every_n_days) for t in body.tasks
    ]
    db.add(household)
    db.commit()
    db.refresh(household)
    return household_out(household)


@app.get("/households/{household_id}", response_model=HouseholdOut)
def read_household(household_id: int, db: Session = Depends(get_db)):
    """One household with its members and tasks, so the shared link can reload it."""
    return household_out(get_household(db, household_id))


@app.post(
    "/households/{household_id}/unavailability",
    response_model=UnavailabilityOut,
    status_code=201,
)
def add_unavailability(household_id: int, body: UnavailabilityIn, db: Session = Depends(get_db)):
    """Mark a member as unable to do chores between start and end."""
    household = get_household(db, household_id)
    if body.member_id not in [m.id for m in household.members]:
        raise HTTPException(
            status_code=404,
            detail=f"member {body.member_id} is not in household {household_id}",
        )
    row = UnavailabilityRow(member_id=body.member_id, start=to_db(body.start), end=to_db(body.end))
    db.add(row)
    db.commit()
    return UnavailabilityOut(
        id=row.id, member_id=row.member_id, start=from_db(row.start), end=from_db(row.end)
    )


def household_slots(db, household):
    """All slots for this household's tasks, in time order."""
    task_ids = [t.id for t in household.tasks]
    query = select(SlotRow).where(SlotRow.task_id.in_(task_ids)).order_by(SlotRow.start, SlotRow.task_id)
    return list(db.scalars(query))


def slot_out(slot, household):
    tasks = {t.id: t.name for t in household.tasks}
    members = {m.id: m.name for m in household.members}
    return SlotOut(
        id=slot.id,
        task_id=slot.task_id,
        task_name=tasks[slot.task_id],
        member_id=slot.member_id,
        member_name=members[slot.member_id],
        start=from_db(slot.start),
        end=from_db(slot.end),
        status=slot.status,
        swapped=slot.swapped,
    )


@app.post("/households/{household_id}/generate", response_model=list[SlotOut])
def generate(
    household_id: int,
    body: GenerateIn,
    db: Session = Depends(get_db),
    now: datetime = Depends(get_now),
):
    """Make the rota from the household's start for `weeks` weeks.
    - Slots that have started, are done, or were swapped are kept exactly as they are.
    - Future pending slots are replaced by a fresh rota (e.g. to respect a new holiday).
    - Any gaps (no slot yet for that chore at that time) are filled, past or future."""
    household = get_household(db, household_id)

    # 1. Load: database rows -> engine objects
    members = [models.Member(id=m.id, name=m.name) for m in household.members]
    tasks = [
        models.Task(id=t.id, name=t.name, weight=t.weight, every_n_days=t.every_n_days)
        for t in household.tasks
    ]
    member_ids = [m.id for m in household.members]
    away_rows = db.scalars(select(UnavailabilityRow).where(UnavailabilityRow.member_id.in_(member_ids)))
    away = [
        models.Unavailability(member_id=u.member_id, start=from_db(u.start), end=from_db(u.end))
        for u in away_rows
    ]

    # 2. Engine: the fair rota for the whole period
    new_slots = assign(members, tasks, away, from_db(household.start), body.weeks)

    # 3. Save: keep the past, anything done and agreed swaps; replace the rest of the future; fill gaps
    kept = set()
    for slot in household_slots(db, household):
        if from_db(slot.start) >= now and slot.status == "pending" and not slot.swapped:
            db.delete(slot)
        else:
            kept.add((slot.task_id, from_db(slot.start)))
    for s in new_slots:
        if (s.task_id, s.start) not in kept:
            db.add(SlotRow(task_id=s.task_id, member_id=s.member_id, start=to_db(s.start), end=to_db(s.end)))
    db.commit()

    return [slot_out(slot, household) for slot in household_slots(db, household)]


@app.get("/households/{household_id}/rota", response_model=list[SlotOut])
def get_rota(household_id: int, db: Session = Depends(get_db)):
    """Every slot in the household's rota, in time order."""
    household = get_household(db, household_id)
    return [slot_out(slot, household) for slot in household_slots(db, household)]


def get_slot(db, slot_id):
    """Load a slot and its household, or reply 404 if the slot doesn't exist."""
    slot = db.get(SlotRow, slot_id)
    if slot is None:
        raise HTTPException(status_code=404, detail=f"slot {slot_id} not found")
    household = db.get(HouseholdRow, db.get(TaskRow, slot.task_id).household_id)
    return slot, household


@app.post("/slots/{slot_id}/complete", response_model=SlotOut)
def complete_slot(slot_id: int, db: Session = Depends(get_db)):
    """Mark a chore as done. Doing it twice is harmless (e.g. a double click)."""
    slot, household = get_slot(db, slot_id)
    slot.status = "done"
    db.commit()
    return slot_out(slot, household)


@app.post("/slots/{slot_id}/swap", response_model=SlotOut)
def swap_slot(slot_id: int, body: SwapIn, db: Session = Depends(get_db)):
    """Give a chore to another member of the same household."""
    slot, household = get_slot(db, slot_id)
    members = {m.id: m.name for m in household.members}
    if body.to_member not in members:
        raise HTTPException(
            status_code=404, detail=f"member {body.to_member} is not in household {household.id}"
        )
    name = members[body.to_member]
    if slot.status != "pending":
        raise HTTPException(status_code=409, detail=f"slot {slot_id} is {slot.status}, so it can't be swapped")
    if body.to_member == slot.member_id:
        raise HTTPException(status_code=409, detail=f"slot {slot_id} is already {name}'s")
    away = db.scalars(select(UnavailabilityRow).where(UnavailabilityRow.member_id == body.to_member))
    if any(u.start < slot.end and slot.start < u.end for u in away):  # same overlap rule as the engine
        raise HTTPException(status_code=409, detail=f"{name} is unavailable during this slot")
    slot.member_id = body.to_member
    slot.swapped = True  # only this one chore; generate won't undo it
    db.commit()
    return slot_out(slot, household)


@app.get("/slots/{slot_id}/explain", response_model=ExplanationOut)
def explain_slot(slot_id: int, db: Session = Depends(get_db)):
    """Why me? How the fair rule decides who gets this slot."""
    slot, household = get_slot(db, slot_id)

    # 1. Load: database rows -> engine objects
    members = [models.Member(id=m.id, name=m.name) for m in household.members]
    tasks = [
        models.Task(id=t.id, name=t.name, weight=t.weight, every_n_days=t.every_n_days)
        for t in household.tasks
    ]
    member_ids = [m.id for m in household.members]
    away_rows = db.scalars(select(UnavailabilityRow).where(UnavailabilityRow.member_id.in_(member_ids)))
    away = [
        models.Unavailability(member_id=u.member_id, start=from_db(u.start), end=from_db(u.end))
        for u in away_rows
    ]
    slots = [
        models.Slot(task_id=s.task_id, member_id=s.member_id, start=from_db(s.start), end=from_db(s.end))
        for s in household_slots(db, household)
    ]
    this = models.Slot(task_id=slot.task_id, member_id=slot.member_id, start=from_db(slot.start), end=from_db(slot.end))

    # 2. Engine: apply the rule to this slot
    result = explain(members, tasks, away, slots, this)

    # 3. Reply
    weight = next(t.weight for t in household.tasks if t.id == slot.task_id)
    return ExplanationOut(
        slot=slot_out(slot, household),
        weight=weight,
        decided_by=result.decided_by,
        picked_member_id=result.picked_member_id,
        candidates=[CandidateOut(**vars(c)) for c in result.candidates],
    )


@app.get("/households/{household_id}/fairness", response_model=list[ScoreOut])
def fairness(household_id: int, db: Session = Depends(get_db)):
    """Scoreboard: points assigned, points done, and chore counts per member."""
    household = get_household(db, household_id)

    # 1. Load: database rows -> engine objects
    members = [models.Member(id=m.id, name=m.name) for m in household.members]
    tasks = [
        models.Task(id=t.id, name=t.name, weight=t.weight, every_n_days=t.every_n_days)
        for t in household.tasks
    ]
    slots = [
        models.Slot(
            task_id=s.task_id, member_id=s.member_id, start=from_db(s.start), end=from_db(s.end),
            status=models.SlotStatus(s.status),
        )
        for s in household_slots(db, household)
    ]

    # 2. Engine: add it all up
    return [ScoreOut(**vars(score)) for score in scoreboard(members, tasks, slots)]
