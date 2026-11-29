"""The API. Each endpoint: load from the database -> call the engine -> save."""
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from sqlalchemy.orm import Session

from .db import Base, engine, get_db
from .schemas import HouseholdIn, HouseholdOut, MemberOut, TaskOut
from .tables import HouseholdRow, MemberRow, TaskRow


@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)  # no migrations: create tables on startup
    yield


app = FastAPI(title="Rota", lifespan=lifespan)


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
