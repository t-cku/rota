"""How data is stored in the database (the 5 tables).

The engine never sees these. main.py converts rows <-> engine/models.py objects.
"""
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class HouseholdRow(Base):
    __tablename__ = "households"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String)
    start: Mapped[datetime] = mapped_column(DateTime)  # the rota's first day (a Sunday, UTC)
    members: Mapped[list["MemberRow"]] = relationship(order_by="MemberRow.id")
    tasks: Mapped[list["TaskRow"]] = relationship(order_by="TaskRow.id")


class MemberRow(Base):
    __tablename__ = "members"
    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = mapped_column(ForeignKey("households.id"))
    name: Mapped[str] = mapped_column(String)


class TaskRow(Base):
    __tablename__ = "tasks"
    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = mapped_column(ForeignKey("households.id"))
    name: Mapped[str] = mapped_column(String)
    weight: Mapped[int]
    every_n_days: Mapped[int]


class SlotRow(Base):
    __tablename__ = "slots"
    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[int] = mapped_column(ForeignKey("tasks.id"))
    member_id: Mapped[int] = mapped_column(ForeignKey("members.id"))
    start: Mapped[datetime] = mapped_column(DateTime)
    end: Mapped[datetime] = mapped_column(DateTime)
    status: Mapped[str] = mapped_column(String, default="pending")
    swapped: Mapped[bool] = mapped_column(default=False)  # agreed swap: generate leaves it alone


class UnavailabilityRow(Base):
    __tablename__ = "unavailability"
    id: Mapped[int] = mapped_column(primary_key=True)
    member_id: Mapped[int] = mapped_column(ForeignKey("members.id"))
    start: Mapped[datetime] = mapped_column(DateTime)
    end: Mapped[datetime] = mapped_column(DateTime)
