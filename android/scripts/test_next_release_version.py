#!/usr/bin/env python3
import unittest

from next_release_version import increment_name, next_release


class VersionRolloverTest(unittest.TestCase):
    def test_patch_increments_with_two_digits(self):
        self.assertEqual(increment_name("0.1.01"), "0.1.02")
        self.assertEqual(increment_name("0.1.09"), "0.1.10")

    def test_patch_99_flips_the_minor_number(self):
        self.assertEqual(increment_name("0.1.99"), "0.2.01")
        self.assertEqual(increment_name("0.2.99"), "0.3.01")

    def test_minor_99_flips_the_major_number(self):
        self.assertEqual(increment_name("0.99.99"), "1.0.01")

    def test_old_run_number_names_restart(self):
        self.assertEqual(increment_name("1.0.774"), "0.1.01")
        self.assertEqual(increment_name("1.0.100"), "0.1.01")

    def test_first_release_after_reset_keeps_committed_version(self):
        self.assertEqual(
            next_release("1.0.774", 1774, "0.1.01", 1775),
            ("0.1.01", 1775),
        )

    def test_later_release_increments_from_published_apk(self):
        self.assertEqual(
            next_release("0.1.01", 1775, "0.1.01", 1775),
            ("0.1.02", 1776),
        )
        self.assertEqual(
            next_release("0.1.99", 1873, "0.1.01", 1775),
            ("0.2.01", 1874),
        )

    def test_version_code_never_drops(self):
        name, code = next_release("1.0.774", 1774, "0.1.01", 1775)
        self.assertEqual(name, "0.1.01")
        self.assertGreater(code, 1774)


if __name__ == "__main__":
    unittest.main()
