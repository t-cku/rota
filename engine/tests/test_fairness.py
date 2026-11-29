import unittest
from datetime import datetime, timedelta, timezone

from engine.fairness import Score, scoreboard
from engine.models import Member, Slot, SlotStatus, Task

T = datetime(2026, 11, 1, tzinfo=timezone.utc)
WEEK = timedelta(days=7)
ALICE, BOB = Member(1, "alice"), Member(2, "bob")
MOP, BINS = Task(1, "mop", 3, 7), Task(2, "bins", 1, 7)


class TestScoreboard(unittest.TestCase):
    def test_points_and_chore_counts(self):
        slots = [
            Slot(task_id=1, member_id=1, start=T, end=T + WEEK, status=SlotStatus.DONE),
            Slot(task_id=2, member_id=2, start=T, end=T + WEEK),
            Slot(task_id=2, member_id=2, start=T + WEEK, end=T + 2 * WEEK, status=SlotStatus.DONE),
            Slot(task_id=1, member_id=2, start=T + WEEK, end=T + 2 * WEEK, status=SlotStatus.SKIPPED),
        ]
        self.assertEqual(scoreboard([BOB, ALICE], [MOP, BINS], slots), [
            Score(1, "alice", points_assigned=3, points_done=3, chores={"mop": 1, "bins": 0}),
            Score(2, "bob", points_assigned=2, points_done=1, chores={"mop": 0, "bins": 2}),
        ])

    def test_no_slots_means_all_zero(self):
        self.assertEqual(scoreboard([ALICE], [MOP], []), [Score(1, "alice", 0, 0, {"mop": 0})])


if __name__ == "__main__":
    unittest.main()
