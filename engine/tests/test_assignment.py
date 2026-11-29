import unittest
from datetime import datetime, timedelta, timezone

from engine.assignment import assign
from engine.models import Member, Task, Unavailability

START = datetime(2026, 11, 2, 0, 0, tzinfo=timezone.utc)
DAY = timedelta(days=1)
ALICE = Member(id=1, name="alice")
BOB = Member(id=2, name="bob")


def who(slots):
    """Just the member ids, in order - easier to read in assertions."""
    return [s.member_id for s in slots]


class TestAssign(unittest.TestCase):
    def test_slot_times_follow_every_n_days(self):
        task = Task(id=1, name="bins", weight=1, every_n_days=3)
        slots = assign([ALICE], [task], [], START, weeks=1)
        # 7-day window, every 3 days -> slots start on day 0, 3 and 6
        self.assertEqual([(s.start, s.end) for s in slots], [
            (START, START + 3 * DAY),
            (START + 3 * DAY, START + 6 * DAY),
            (START + 6 * DAY, START + 9 * DAY),
        ])

    def test_lowest_load_breaks_a_tie_in_turns(self):
        mop = Task(id=1, name="sweep and mop", weight=3, every_n_days=7)
        bins = Task(id=2, name="bins", weight=1, every_n_days=7)
        slots = assign([ALICE, BOB], [mop, bins], [], START, weeks=2)
        # week 1: mop -> alice (all tied, lower id); bins -> bob (no turns yet, fewer points)
        # week 2: mop -> bob (hasn't mopped); bins -> alice (hasn't done bins)
        self.assertEqual(who(slots), [1, 2, 2, 1])

    def test_each_chore_type_is_shared(self):
        mop = Task(id=1, name="sweep and mop", weight=3, every_n_days=7)
        bins = Task(id=2, name="bins", weight=1, every_n_days=3)
        slots = assign([ALICE, BOB], [mop, bins], [], START, weeks=2)
        # in time order: mop, bins (day 0), bins (3), bins (6), mop (7), bins (9), bins (12)
        self.assertEqual(who(slots), [1, 2, 1, 2, 2, 1, 1])
        # both mop once; bins split 3/2; points alice 6, bob 5

    def test_tie_goes_to_lowest_id(self):
        task = Task(id=1, name="bins", weight=1, every_n_days=7)
        slots = assign([BOB, ALICE], [task], [], START, weeks=1)
        self.assertEqual(who(slots), [1])

    def test_unavailable_member_is_skipped(self):
        task = Task(id=1, name="bins", weight=1, every_n_days=7)
        away = [Unavailability(member_id=1, start=START + DAY, end=START + 2 * DAY)]
        slots = assign([ALICE, BOB], [task], away, START, weeks=1)
        self.assertEqual(who(slots), [2])

    def test_slot_left_out_when_nobody_is_free(self):
        task = Task(id=1, name="bins", weight=1, every_n_days=7)
        away = [Unavailability(member_id=1, start=START, end=START + 7 * DAY)]
        slots = assign([ALICE], [task], away, START, weeks=2)
        # week 1 is dropped, week 2 is still assigned
        self.assertEqual([s.start for s in slots], [START + 7 * DAY])

    def test_zero_weeks_is_an_error(self):
        with self.assertRaises(ValueError):
            assign([ALICE], [], [], START, weeks=0)


if __name__ == "__main__":
    unittest.main()
