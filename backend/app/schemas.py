"""The shape of JSON going in and out of the API.

FastAPI checks incoming JSON against these and replies 422 with a clear
message if something is missing or invalid.
"""
from datetime import datetime, timedelta

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator, model_validator


def find_duplicate(names):
    """Return the first name that appears twice (ignoring case), or None."""
    seen = set()
    for name in names:
        key = name.lower()
        if key in seen:
            return name
        seen.add(key)
    return None


class TaskIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)  # "  bins " -> "bins"; "   " counts as empty

    name: str = Field(min_length=1)
    weight: int = Field(gt=0)
    every_n_days: int = Field(gt=0)


class HouseholdIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1)
    members: list[str] = Field(min_length=1)  # member names
    tasks: list[TaskIn] = []

    @field_validator("members")
    @classmethod
    def member_names_are_valid(cls, names):
        names = [n.strip() for n in names]
        if any(not n for n in names):
            raise ValueError("member names can't be empty")
        duplicate = find_duplicate(names)
        if duplicate:
            raise ValueError(f"member name '{duplicate}' is used more than once")
        return names

    @field_validator("tasks")
    @classmethod
    def task_names_are_unique(cls, tasks):
        duplicate = find_duplicate([t.name for t in tasks])
        if duplicate:
            raise ValueError(f"task name '{duplicate}' is used more than once")
        return tasks


class MemberOut(BaseModel):
    id: int
    name: str


class TaskOut(BaseModel):
    id: int
    name: str
    weight: int
    every_n_days: int


class HouseholdOut(BaseModel):
    id: int
    name: str
    start: datetime
    members: list[MemberOut]
    tasks: list[TaskOut]


class UnavailabilityIn(BaseModel):
    member_id: int
    start: AwareDatetime  # must include a timezone, e.g. 2026-11-10T00:00:00Z
    end: AwareDatetime

    @field_validator("start", "end")
    @classmethod
    def must_be_utc(cls, dt):
        if dt.utcoffset() != timedelta(0):
            raise ValueError("times must be in UTC, e.g. 2026-11-10T00:00:00Z")
        return dt

    @model_validator(mode="after")
    def end_after_start(self):
        if self.end <= self.start:
            raise ValueError("end must be after start")
        return self


class UnavailabilityOut(BaseModel):
    id: int
    member_id: int
    start: datetime
    end: datetime


class GenerateIn(BaseModel):
    weeks: int = Field(gt=0, le=52)  # 1 to 52 weeks from the rota start


class SlotOut(BaseModel):
    id: int
    task_id: int
    task_name: str
    member_id: int
    member_name: str
    start: datetime
    end: datetime
    status: str
    swapped: bool


class SwapIn(BaseModel):
    to_member: int  # id of the member who will do the chore instead


class ScoreOut(BaseModel):
    member_id: int
    member_name: str
    points_assigned: int
    points_done: int
    chores: dict[str, int]  # chore name -> how many times


class CandidateOut(BaseModel):
    member_id: int
    member_name: str
    available: bool  # False if away during the slot
    turns: int       # times they had this chore before this slot
    points: int      # total points before this slot


class ExplanationOut(BaseModel):
    slot: SlotOut
    weight: int                    # points this chore is worth
    decided_by: str                # only_one_free | fewest_turns | lowest_points | lowest_id | nobody_free
    picked_member_id: int | None   # who the fair rule picks (differs from slot.member_id after a swap)
    candidates: list[CandidateOut]
