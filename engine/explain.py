"""Why me? Shows how the fair rule decides who gets one slot. Pure Python, no I/O.

It applies the same rule as assign() (the shared rank()) to the real history:
every slot handed out before this one. For a rota straight from assign(), the
member it picks is always the member the slot was given to.
"""
from dataclasses import dataclass

from .assignment import is_available, rank


@dataclass
class Candidate:
    member_id: int
    member_name: str
    available: bool   # False if they are away during the slot
    turns: int        # how many times they had this chore before this slot
    points: int       # their total points before this slot


@dataclass
class Explanation:
    candidates: list       # one Candidate per member, in member id order
    decided_by: str        # which rule settled it: "only_one_free", "fewest_turns",
                           # "lowest_points", "lowest_id" or "nobody_free"
    picked_member_id: int | None  # who the rule picks (None if nobody is free)


def explain(members, tasks, unavailability, slots, slot):
    """Explain who the fair rule gives `slot` to, given everything in `slots`."""
    tasks_by_id = {t.id: t for t in tasks}

    # Step 1: the history is every slot handed out before this one, in the same
    # order assign() uses (earlier start first; same start -> lower task id first).
    before = [s for s in slots if (s.start, s.task_id) < (slot.start, slot.task_id)]

    # Step 2: add up what everyone had at that moment.
    load = {m.id: 0 for m in members}   # total points per member
    times_done = {}                      # (member id, task id) -> how many times
    for s in before:
        load[s.member_id] += tasks_by_id[s.task_id].weight
        key = (s.member_id, s.task_id)
        times_done[key] = times_done.get(key, 0) + 1

    candidates = [
        Candidate(
            member_id=m.id,
            member_name=m.name,
            available=is_available(m.id, slot.start, slot.end, unavailability),
            turns=times_done.get((m.id, slot.task_id), 0),
            points=load[m.id],
        )
        for m in sorted(members, key=lambda m: m.id)
    ]

    # Step 3: the rule picks the free member with the smallest rank.
    free = [c for c in candidates if c.available]
    if not free:
        return Explanation(candidates, "nobody_free", None)
    picked = min(free, key=lambda c: rank(c.member_id, slot.task_id, times_done, load))

    # Step 4: say which rule settled it, by narrowing the field one rule at a time.
    if len(free) == 1:
        decided_by = "only_one_free"
    else:
        fewest_turns = min(c.turns for c in free)
        tied = [c for c in free if c.turns == fewest_turns]
        if len(tied) == 1:
            decided_by = "fewest_turns"
        else:
            lowest_points = min(c.points for c in tied)
            tied = [c for c in tied if c.points == lowest_points]
            decided_by = "lowest_points" if len(tied) == 1 else "lowest_id"

    return Explanation(candidates, decided_by, picked.member_id)
