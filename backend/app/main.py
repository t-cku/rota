"""The API. Each endpoint: load from the database -> call the engine -> save."""
from contextlib import asynccontextmanager
from datetime import timezone

from fastapi import Depends, FastAPI, HTTPException
from sqlalchemy.orm import Session

from .db import Base, engine, get_db
from .schemas import (
    HouseholdIn,
    HouseholdOut,
    MemberOut,
    TaskOut,
    UnavailabilityIn,
    UnavailabilityOut,
)
from .tables import HouseholdRow, MemberRow, TaskRow, UnavailabilityRow


@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)  # no migrations: create tables on startup
    yield


app = FastAPI(title="Rota", lifespan=lifespan)


# SQLite has no timezones, so we store plain UTC times and add "UTC" back when reading.
def to_db(dt):
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


def from_db(dt):
    return dt.replace(tzinfo=timezone.utc)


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
        members=[MemberOut(id=m.id, name=m.name) for m in household.members],
        tasks=[
            TaskOut(id=t.id, name=t.name, weight=t.weight, every_n_days=t.every_n_days)
            for t in household.tasks
        ],
    )


@app.post("/households", response_model=HouseholdOut, status_code=201)
def create_household(body: HouseholdIn, db: Session = Depends(get_db)):
    """Create a household together with its members and tasks."""
    household = HouseholdRow(name=body.name)
    household.members = [MemberRow(name=name) for name in body.members]
    household.tasks = [
        TaskRow(name=t.name, weight=t.weight, every_n_days=t.every_n_days) for t in body.tasks
    ]
    db.add(household)
    db.commit()
    db.refresh(household)
    return household_out(household)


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
