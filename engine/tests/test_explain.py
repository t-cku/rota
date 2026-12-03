import unittest
from datetime import datetime, timedelta, timezone

from engine.assignment import assign
from engine.explain import explain
from engine.models import Member, Slot, Task, Unavailability

START = datetime(2026, 11, 1, 0, 0, tzinfo=timezone.utc)
DAY = timedelta(days=1)
ALICE = Member(id=1, name="alice")
BOB = Member(id=2, name="bob")
CARA = Member(id=3, name="cara")
MOP = Task(id=1, name="sweep and mop", weight=3, every_n_days=7)
BINS = Task(id=2, name="bins", weight=1, every_n_days=3)


def slot(task, member, day):
    start = START + day * DAY
    return Slot(task_id=task.id, member_id=member.id, start=start, end=start + task.every_n_days * DAY)


class TestExplain(unittest.TestCase):
    def test_always_agrees_with_assign(self):
        # The key promise: on a rota made by assign(), explain() picks the same person every time.
        members = [ALICE, BOB, CARA]
        tasks = [MOP, BINS]
        away = [Unavailability(member_id=2, start=START + 5 * DAY, end=START + 12 * DAY)]
        rota = assign(members, tasks, away, START, weeks=6)
        for s in rota:
            self.assertEqual(explain(members, tasks, away, rota, s).picked_member_id, s.member_id)

    def test_fewest_turns_decides(self):
        history = [slot(BINS, ALICE, 0)]
        e = explain([ALICE, BOB], [BINS], [], history, slot(BINS, ALICE, 3))
        self.assertEqual(e.decided_by, "fewest_turns")
        self.assertEqual(e.picked_member_id, BOB.id)
        self.assertEqual([(c.turns, c.points) for c in e.candidates], [(1, 1), (0, 0)])

    def test_lowest_points_breaks_a_tie_in_turns(self):
        # Both have done bins once, but alice also mopped, so bob has fewer points.
        history = [slot(MOP, ALICE, 0), slot(BINS, ALICE, 0), slot(BINS, BOB, 3)]
        e = explain([ALICE, BOB], [MOP, BINS], [], history, slot(BINS, ALICE, 6))
        self.assertEqual(e.decided_by, "lowest_points")
        self.assertEqual(e.picked_member_id, BOB.id)

    def test_lowest_id_is_the_last_tie_break(self):
        e = explain([BOB, ALICE], [BINS], [], [], slot(BINS, ALICE, 0))
        self.assertEqual(e.decided_by, "lowest_id")
        self.assertEqual(e.picked_member_id, ALICE.id)
        self.assertEqual([c.member_id for c in e.candidates], [1, 2])  # always in id order

    def test_away_member_is_not_a_candidate(self):
        away = [Unavailability(member_id=1, start=START, end=START + 2 * DAY)]
        e = explain([ALICE, BOB], [BINS], away, [], slot(BINS, BOB, 0))
        self.assertEqual(e.decided_by, "only_one_free")
        self.assertEqual(e.picked_member_id, BOB.id)
        self.assertFalse(e.candidates[0].available)

    def test_nobody_free(self):
        away = [Unavailability(member_id=1, start=START, end=START + 2 * DAY)]
        e = explain([ALICE], [BINS], away, [], slot(BINS, ALICE, 0))
        self.assertEqual(e.decided_by, "nobody_free")
        self.assertIsNone(e.picked_member_id)

    def test_later_slots_are_not_history(self):
        later = [slot(BINS, ALICE, 3), slot(BINS, ALICE, 6)]
        e = explain([ALICE, BOB], [BINS], [], later, slot(BINS, BOB, 0))
        self.assertEqual([c.turns for c in e.candidates], [0, 0])


if __name__ == "__main__":
    unittest.main()
