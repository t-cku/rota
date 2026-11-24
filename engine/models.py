"""Typed data for the engine. Pure Python, no I/O.

All datetimes must be timezone-aware UTC.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import Enum


def _check_utc(name, dt):
    if dt.tzinfo is None or dt.utcoffset() != timedelta(0):
        raise ValueError(f"{name} must be a timezone-aware UTC datetime")


def _check_period(start, end):
    _check_utc("start", start)
    _check_utc("end", end)
    if end <= start:
        raise ValueError("end must be after start")


@dataclass(frozen=True)
class Member:
    """A person in the household."""
    id: int
    name: str


@dataclass(frozen=True)
class Task:
    """A chore, e.g. 'sweeping and mopping the floor', done every N days."""
    id: int
    name: str
    weight: int
    every_n_days: int

    def __post_init__(self):
        if self.weight <= 0:
            raise ValueError("weight must be greater than 0")
        if self.every_n_days <= 0:
            raise ValueError("every_n_days must be greater than 0")


class SlotStatus(str, Enum):
    PENDING = "pending"
    DONE = "done"
    SKIPPED = "skipped"


@dataclass
class Slot:
    """One occurrence of a task, assigned to a member, between start and end."""
    task_id: int
    member_id: int
    start: datetime
    end: datetime
    status: SlotStatus = SlotStatus.PENDING

    def __post_init__(self):
        _check_period(self.start, self.end)


@dataclass(frozen=True)
class Unavailability:
    """A member can't do chores between start and end."""
    member_id: int
    start: datetime
    end: datetime

    def __post_init__(self):
        _check_period(self.start, self.end)
