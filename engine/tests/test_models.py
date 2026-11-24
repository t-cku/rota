import unittest
from datetime import datetime, timedelta, timezone

from engine.models import Member, Slot, SlotStatus, Task, Unavailability

START = datetime(2026, 11, 2, 0, 0, tzinfo=timezone.utc)
END = START + timedelta(days=7)


class TestModels(unittest.TestCase):
    def test_valid_objects(self):
        self.assertEqual(Member(id=1, name="alice").name, "alice")
        self.assertEqual(Task(id=1, name="sweep and mop", weight=3, every_n_days=7).weight, 3)
        self.assertEqual(Slot(task_id=1, member_id=1, start=START, end=END).status, SlotStatus.PENDING)
        self.assertEqual(Unavailability(member_id=1, start=START, end=END).member_id, 1)

    def test_typo_in_field_name_is_an_error(self):
        with self.assertRaises(TypeError):
            Task(id=1, name="sweep and mop", wieght=3, every_n_days=7)

    def test_task_weight_must_be_positive(self):
        with self.assertRaises(ValueError):
            Task(id=1, name="sweep and mop", weight=0, every_n_days=7)

    def test_task_every_n_days_must_be_positive(self):
        with self.assertRaises(ValueError):
            Task(id=1, name="sweep and mop", weight=3, every_n_days=0)

    def test_end_must_be_after_start(self):
        with self.assertRaises(ValueError):
            Slot(task_id=1, member_id=1, start=START, end=START)
        with self.assertRaises(ValueError):
            Unavailability(member_id=1, start=END, end=START)

    def test_naive_datetime_is_an_error(self):
        with self.assertRaises(ValueError):
            Unavailability(member_id=1, start=datetime(2026, 11, 2), end=datetime(2026, 11, 9))


if __name__ == "__main__":
    unittest.main()
