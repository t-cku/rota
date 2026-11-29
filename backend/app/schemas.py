"""The shape of JSON going in and out of the API.

FastAPI checks incoming JSON against these and replies 422 with a clear
message if something is missing or invalid.
"""
from pydantic import BaseModel, ConfigDict, Field, field_validator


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
    members: list[MemberOut]
    tasks: list[TaskOut]
