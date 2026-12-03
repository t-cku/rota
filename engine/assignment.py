"""Fair assignment: everyone gets a fair share of each type of chore, and of
the total work. Pure Python, no I/O.

Rules:
- Each slot goes to the available member who has done THIS chore the fewest times.
- If tied: the one with the lowest accumulated weighted load (total points).
- If still tied: the member with the lowest id.
- Every rota starts each member's counts and load at 0 (no memory of earlier rotas).
- A member is unavailable if any unavailability period overlaps the slot.
- If nobody is available, that slot is left out.
"""
from datetime import timedelta

from .models import Slot


def is_available(member_id, slot_start, slot_end, unavailability):
    """True unless one of this member's unavailability periods overlaps the slot."""
    for u in unavailability:
        # Two periods overlap when each one starts before the other ends.
        if u.member_id == member_id and u.start < slot_end and slot_start < u.end:
            return False
    return True


def rank(member_id, task_id, times_done, load):
    """The fair rule as a sort key: the member with the smallest key gets the slot.
    Shared by assign() and explain(), so the two can never disagree."""
    return (
        times_done.get((member_id, task_id), 0),  # 1st: fewest turns at this chore
        load[member_id],                          # 2nd: fewest total points
        member_id,                                # 3rd: lowest id
    )


def assign(members, tasks, unavailability, start, weeks):
    """Build the rota: a list of Slots covering `weeks` weeks from `start`."""
    if weeks < 1:
        raise ValueError("weeks must be at least 1")
    window_end = start + timedelta(weeks=weeks)

    # Step 1: list every occurrence of every task inside the window.
    # A task done every N days gets a slot starting at start, start+N, start+2N, ...
    occurrences = []
    for task in tasks:
        slot_start = start
        while slot_start < window_end:
            occurrences.append((slot_start, task))
            slot_start += timedelta(days=task.every_n_days)

    # Step 2: hand them out in time order, so load builds up the way it would in real life.
    # (Same start time -> lower task id first, so the result is always the same.)
    occurrences.sort(key=lambda o: (o[0], o[1].id))

    # Step 3: for each occurrence, pick the free member who has done this chore least.
    load = {m.id: 0 for m in members}          # total points per member
    times_done = {}                             # (member id, task id) -> how many times so far
    slots = []
    for slot_start, task in occurrences:
        slot_end = slot_start + timedelta(days=task.every_n_days)
        free = [m for m in members if is_available(m.id, slot_start, slot_end, unavailability)]
        if not free:
            continue  # nobody can do it, so leave this slot out
        chosen = min(free, key=lambda m: rank(m.id, task.id, times_done, load))
        load[chosen.id] += task.weight
        times_done[(chosen.id, task.id)] = times_done.get((chosen.id, task.id), 0) + 1
        slots.append(Slot(task_id=task.id, member_id=chosen.id, start=slot_start, end=slot_end))
    return slots
