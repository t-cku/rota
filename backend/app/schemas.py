"""The shape of JSON going in and out of the API.

FastAPI checks incoming JSON against these and replies 422 with a clear
message if something is missing or invalid.
"""
from pydantic import BaseModel, Field


class TaskIn(BaseModel):
    name: str = Field(min_length=1)
    weight: int = Field(gt=0)
    every_n_days: int = Field(gt=0)


class HouseholdIn(BaseModel):
    name: str = Field(min_length=1)
    members: list[str] = Field(min_length=1)  # member names
    tasks: list[TaskIn] = []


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
    members: list[MemberOut]
    tasks: list[TaskOut]
