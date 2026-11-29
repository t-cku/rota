"""Fairness scoreboard: how much work, and which kinds, each member has. Pure Python, no I/O."""
from dataclasses import dataclass

from .models import SlotStatus


@dataclass
class Score:
    member_id: int
    member_name: str
    points_assigned: int   # total weight of their chores (skipped ones don't count)
    points_done: int       # total weight of the chores they've completed
    chores: dict           # chore name -> how many times they have it, e.g. {"bins": 3}


def scoreboard(members, tasks, slots):
    """One Score per member, in member id order."""
    tasks_by_id = {t.id: t for t in tasks}
    scores = {
        m.id: Score(m.id, m.name, 0, 0, {t.name: 0 for t in tasks})
        for m in sorted(members, key=lambda m: m.id)
    }
    for slot in slots:
        if slot.status == SlotStatus.SKIPPED:
            continue
        score = scores[slot.member_id]
        task = tasks_by_id[slot.task_id]
        score.points_assigned += task.weight
        score.chores[task.name] += 1
        if slot.status == SlotStatus.DONE:
            score.points_done += task.weight
    return list(scores.values())
