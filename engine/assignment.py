"""Fair assignment: give each slot to the available member with the lowest
accumulated weighted load. Pure Python, no I/O.

Rules:
- Every rota starts each member's load at 0 (no memory of earlier rotas).
- Ties go to the member with the lowest id.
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

    # Step 3: for each occurrence, pick the free member with the lowest load.
    load = {m.id: 0 for m in members}
    slots = []
    for slot_start, task in occurrences:
        slot_end = slot_start + timedelta(days=task.every_n_days)
        free = [m for m in members if is_available(m.id, slot_start, slot_end, unavailability)]
        if not free:
            continue  # nobody can do it, so leave this slot out
        chosen = min(free, key=lambda m: (load[m.id], m.id))  # lowest load, then lowest id
        load[chosen.id] += task.weight
        slots.append(Slot(task_id=task.id, member_id=chosen.id, start=slot_start, end=slot_end))
    return slots
