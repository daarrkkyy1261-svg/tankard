#!/usr/bin/env python3
"""Tests for the snapshot writer: what may stand in for the chain, and what may not.

The dangerous case is a capture that looks fine but is empty, because a testnet
reset produces exactly that and the app would show an empty board as if it were
the board. Every rule below exists to refuse that.
"""

import json
import os
import unittest

import snapshot


def good():
    return {
        "capturedAt": 1796877831,
        "height": 1749880,
        "realm": snapshot.REALM,
        "board": {"count": 2, "markets": [{"id": 1}, {"id": 17}], "treasury": 0, "bettors": 2},
        "activity": [{"kind": "bet", "market": 17}],
        "details": {"1": {"id": 1}, "17": {"id": 17}},
    }


class TestValidate(unittest.TestCase):
    def test_accepts_a_capture_with_markets_and_a_stamp(self):
        self.assertEqual(snapshot.validate(good(), now=1796877831), [])

    def test_refuses_an_empty_board(self):
        s = good()
        s["board"] = {"count": 0, "markets": []}
        problems = snapshot.validate(s)
        self.assertTrue(any("no markets" in p for p in problems), problems)

    def test_refuses_a_count_that_disagrees_with_the_markets(self):
        s = good()
        s["board"]["count"] = 9
        self.assertTrue(any("does not match" in p for p in snapshot.validate(s)))

    def test_refuses_another_realm(self):
        s = good()
        s["realm"] = "gno.land/r/someoneelse/tankardv3"
        self.assertTrue(any("realm is" in p for p in snapshot.validate(s)))

    def test_refuses_a_missing_height_or_time(self):
        s = good()
        del s["height"]
        del s["capturedAt"]
        problems = snapshot.validate(s)
        self.assertEqual(len([p for p in problems if "missing" in p or "not a count" in p]), 2, problems)

    def test_refuses_a_capture_from_the_future(self):
        s = good()
        s["capturedAt"] = 1796877831 + 3600
        self.assertTrue(any("future" in p for p in snapshot.validate(s)))

    def test_refuses_a_capture_without_per_market_detail(self):
        s = good()
        del s["details"]
        self.assertTrue(any("no per-market detail" in p for p in snapshot.validate(s)))

    def test_refuses_when_one_market_has_no_detail(self):
        s = good()
        s["details"] = {"1": {"id": 1}}
        self.assertTrue(any("no detail for market" in p for p in snapshot.validate(s)))

    def test_a_market_without_an_id_is_refused(self):
        s = good()
        s["board"]["markets"] = [{"id": 1}, {"question": "no id"}]
        self.assertTrue(any("missing its id" in p for p in snapshot.validate(s)))


class TestAgeAndSummary(unittest.TestCase):
    def test_age_is_hours_since_the_capture(self):
        self.assertAlmostEqual(snapshot.age_hours(good(), now=1796877831 + 7200), 2.0, places=3)

    def test_age_of_a_broken_capture_is_infinite_so_it_never_passes_a_freshness_check(self):
        self.assertEqual(snapshot.age_hours({"capturedAt": "yesterday"}), float("inf"))

    def test_summary_names_the_markets_events_and_block(self):
        text = snapshot.summarize(good())
        self.assertIn("2 markets (2 with detail)", text)
        self.assertIn("1 activity events", text)
        self.assertIn("1749880", text)


class TestCommittedSnapshot(unittest.TestCase):
    """The file the app actually serves has to satisfy the same rules."""

    def test_the_repo_snapshot_is_usable(self):
        path = snapshot.OUT
        if not os.path.exists(path):
            self.skipTest("no snapshot captured yet")
        with open(path, encoding="utf-8") as fh:
            snap = json.load(fh)
        self.assertEqual(snapshot.validate(snap), [])
        self.assertEqual(snap["realm"], snapshot.REALM)
        self.assertGreater(snap["height"], 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
