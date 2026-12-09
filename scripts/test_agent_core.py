#!/usr/bin/env python3
"""Tests for the agent's decision layer. No chain, no keys, no network.

    python3 scripts/test_agent_core.py
"""
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_core as core


def market(mid=1, pools=(100_000, 100_000), mults=("2.0", "2.0"), **kw):
    m = {
        "id": mid, "question": "q%d" % mid, "acceptingBets": True, "phase": "betting",
        "minBet": 1000, "claims": [], "totalPool": sum(pools),
        "outcomes": [{"name": "Yes", "pool": pools[0], "probBps": 0, "multiplier": mults[0]},
                     {"name": "No", "pool": pools[1], "probBps": 0, "multiplier": mults[1]}],
    }
    total = sum(pools) or 1
    for o, p in zip(m["outcomes"], pools):
        o["probBps"] = int(p * 10000 / total)
    m.update(kw)
    return m


def evidence(belief=0.6, outcome=0, resolution=None, market=1):
    ev = {"market": market, "belief": belief, "outcome": outcome, "rationale": "because",
          "sources": ["https://example.test/x"], "updated": "2026-12-10T00:00:00Z"}
    if resolution:
        ev["resolution"] = resolution
    return ev


class TestOdds(unittest.TestCase):
    def test_implied_from_basis_points(self):
        m = market(pools=(75, 25))
        self.assertAlmostEqual(core.implied_probs(m)[0], 0.75, places=4)
        self.assertAlmostEqual(core.implied_probs(m)[1], 0.25, places=4)

    def test_empty_market_has_no_odds(self):
        self.assertEqual(core.implied_probs(market(pools=(0, 0))), [0.0, 0.0])

    def test_kelly_is_positive_only_with_an_edge(self):
        self.assertEqual(core.kelly_fraction(0.4, 2.0), 0.0)
        self.assertGreater(core.kelly_fraction(0.6, 2.0), 0.0)
        self.assertGreater(core.kelly_fraction(0.7, 2.0), core.kelly_fraction(0.6, 2.0))


class TestSizing(unittest.TestCase):
    def test_below_threshold_does_not_bet(self):
        stake, why = core.size_bet(0.5, market(), 0, 10_000_000)
        self.assertEqual(stake, 0)
        self.assertIn("threshold", why)

    def test_edge_bets_and_respects_the_caps(self):
        stake, _ = core.size_bet(0.9, market(), 0, 10_000_000)
        self.assertGreater(stake, 0)
        self.assertLessEqual(stake, 1_000_000)          # 10% of bankroll
        self.assertLessEqual(stake, core.MAX_BET)

    def test_pool_cap_limits_a_whale(self):
        stake, _ = core.size_bet(0.9, market(pools=(100, 100)), 0, 100_000_000)
        self.assertLessEqual(stake, 40)                  # 20% of a 200 ugnot pool

    def test_reserve_is_never_crossed(self):
        stake, _ = core.size_bet(0.9, market(), 0, core.RESERVE + 1000)
        self.assertEqual(stake, 0)

    def test_under_minimum_does_not_bet(self):
        stake, why = core.size_bet(0.9, market(pools=(100, 100), minBet=10_000), 0, 10_000_000)
        self.assertEqual(stake, 0)


class TestEvidence(unittest.TestCase):
    def write(self, d, name, obj):
        with open(os.path.join(d, name), "w") as f:
            json.dump(obj, f)

    def test_valid_evidence_loads(self):
        with tempfile.TemporaryDirectory() as d:
            self.write(d, "9.json", evidence(market=9))
            got = core.load_evidence(d)
            self.assertEqual(got[9]["belief"], 0.6)

    def test_unsourced_belief_is_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            ev = evidence(market=9)
            ev["sources"] = []
            self.write(d, "9.json", ev)
            self.assertIn("no source", core.load_evidence(d)[9]["error"])

    def test_belief_must_be_a_probability(self):
        with tempfile.TemporaryDirectory() as d:
            self.write(d, "9.json", evidence(belief=1.5, market=9))
            self.assertIn("between 0 and 1", core.load_evidence(d)[9]["error"])

    def test_broken_file_does_not_stop_the_load(self):
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "bad.json"), "w") as f:
                f.write("{not json")
            got = core.load_evidence(d)
            self.assertTrue(any("could not read" in v.get("error", "") for v in got.values()))


class TestDecisions(unittest.TestCase):
    def run_decide(self, markets, ev=None, now=1000, bankroll=10_000_000,
                   daily_left=core.DAILY_CAP, bond_left=core.BOND_BUDGET, exposure=None):
        return core.decide(markets, ev or {}, now, bankroll, daily_left, bond_left,
                           exposure=exposure)

    def test_open_market_without_evidence_is_skipped_with_a_reason(self):
        d = self.run_decide([market()])
        self.assertEqual(d[0]["kind"], "skip")
        self.assertIn("no evidence", d[0]["reason"])

    def test_belief_beats_price_so_it_bets(self):
        d = self.run_decide([market()], {1: evidence(belief=0.9)})
        self.assertEqual(d[0]["kind"], "bet")
        self.assertGreater(d[0]["amount"], 0)

    def test_claimable_position_is_claimed_first(self):
        m = market(acceptingBets=False, phase="resolved", claimable=1234, claimed=False)
        d = self.run_decide([m])
        self.assertEqual(d[0]["kind"], "claim")

    def test_awaiting_market_is_proposed(self):
        m = market(acceptingBets=False, phase="awaiting")
        ev = {1: evidence(resolution={"verdict": 1, "source": "https://example.test/r"})}
        d = self.run_decide([m], ev)
        self.assertEqual(d[0]["kind"], "propose")

    def test_propose_refused_below_the_balance_floor(self):
        m = market(acceptingBets=False, phase="awaiting")
        ev = {1: evidence(resolution={"verdict": 1, "source": "https://example.test/r"})}
        d = self.run_decide([m], ev, bankroll=core.RESERVE + 200_000)
        self.assertEqual(d[0]["kind"], "skip")
        self.assertIn("floor", d[0]["reason"])

    def test_closed_market_with_a_verdict_is_proposed(self):
        m = market(acceptingBets=False, phase="betting")
        ev = {1: evidence(resolution={"verdict": 1, "source": "https://example.test/r"})}
        d = self.run_decide([m], ev)
        self.assertEqual(d[0]["kind"], "propose")
        self.assertEqual(d[0]["outcome"], 1)

    def test_propose_is_refused_when_the_bond_budget_is_gone(self):
        m = market(acceptingBets=False, phase="betting")
        ev = {1: evidence(resolution={"verdict": 1, "source": "https://example.test/r"})}
        d = self.run_decide([m], ev, bond_left=0)
        self.assertEqual(d[0]["kind"], "skip")
        self.assertIn("bond budget", d[0]["reason"])

    def test_dispute_fires_only_against_a_contradicting_claim(self):
        m = market(acceptingBets=False, phase="proposed", nextBond=2_000_000,
                   claims=[{"by": "g1x", "outcome": 0, "at": 900, "endsAt": 2000,
                            "bond": 1_000_000, "note": ""}])
        ev = {1: evidence(resolution={"verdict": 1, "source": "https://example.test/r"})}
        d = self.run_decide([m], ev)
        self.assertEqual(d[0]["kind"], "dispute")
        self.assertEqual(d[0]["amount"], 2_000_000)

    def test_dispute_skips_when_the_claim_agrees(self):
        m = market(acceptingBets=False, phase="proposed", nextBond=2_000_000,
                   claims=[{"by": "g1x", "outcome": 1, "at": 900, "endsAt": 2000,
                            "bond": 1_000_000, "note": ""}])
        ev = {1: evidence(resolution={"verdict": 1, "source": "https://example.test/r"})}
        d = self.run_decide([m], ev)
        self.assertEqual(d[0]["kind"], "skip")
        self.assertIn("matches", d[0]["reason"])

    def test_expired_challenge_window_is_not_disputed(self):
        m = market(acceptingBets=False, phase="proposed", nextBond=2_000_000,
                   claims=[{"by": "g1x", "outcome": 0, "at": 100, "endsAt": 500,
                            "bond": 1_000_000, "note": ""}])
        ev = {1: evidence(resolution={"verdict": 1, "source": "https://example.test/r"})}
        d = self.run_decide([m], ev, now=1000)
        self.assertEqual(d[0]["kind"], "skip")
        self.assertIn("window closed", d[0]["reason"])

    def test_daily_cap_stops_a_second_bet(self):
        markets = [market(1), market(2)]
        ev = {1: evidence(belief=0.9), 2: evidence(belief=0.9)}
        d = self.run_decide(markets, ev, daily_left=600_000)
        self.assertEqual(d[0]["kind"], "bet")
        self.assertEqual(d[1]["kind"], "skip")
        self.assertIn("daily cap", d[1]["reason"])


class TestExposure(unittest.TestCase):
    """A4: the agent must not quietly pile the whole bankroll into one market."""

    def decide(self, markets, ev, exposure=None, **lim):
        return core.decide(markets, ev, 1000, 10_000_000, core.DAILY_CAP,
                           core.BOND_BUDGET, limits=lim or None, exposure=exposure)

    def test_open_exposure_counts_only_money_still_at_risk(self):
        markets = [
            market(1, myStake=None),
            market(2, acceptingBets=False, phase="resolved", claimable=5_000),
            market(3, acceptingBets=False, phase="court"),
        ]
        markets[0]["outcomes"][0]["myStake"] = 1_000
        markets[0]["outcomes"][1]["myStake"] = 500
        markets[1]["outcomes"][0]["myStake"] = 5_000
        markets[2]["outcomes"][0]["myStake"] = 2_000
        exp = core.open_exposure(markets)
        self.assertEqual(exp["by_market"], {1: 1_500, 3: 2_000})
        self.assertEqual(exp["total"], 3_500)

    def test_market_cap_stops_a_bet_and_says_why(self):
        d = self.decide([market()], {1: evidence(belief=0.9)},
                        exposure={"by_market": {1: 4_000_000}, "total": 4_000_000})
        self.assertEqual(d[0]["kind"], "skip")
        self.assertIn("exposure cap", d[0]["reason"])

    def test_total_cap_stops_a_bet_in_a_fresh_market(self):
        d = self.decide([market(7)], {7: evidence(belief=0.9, market=7)},
                        exposure={"by_market": {}, "total": 10_000_000})
        self.assertEqual(d[0]["kind"], "skip")
        self.assertIn("across the book", d[0]["reason"])

    def test_bet_is_trimmed_to_the_room_left(self):
        d = self.decide([market(pools=(5_000_000, 5_000_000))], {1: evidence(belief=0.9)},
                        exposure={"by_market": {1: 3_800_000}, "total": 3_800_000})
        self.assertEqual(d[0]["kind"], "bet")
        self.assertEqual(d[0]["amount"], 200_000)

    def test_two_bets_in_one_run_cannot_pass_the_total_cap(self):
        ev = {1: evidence(belief=0.9, market=1), 2: evidence(belief=0.9, market=2)}
        big = dict(pools=(5_000_000, 5_000_000))
        d = self.decide([market(1, **big), market(2, **big)], ev,
                        exposure={"by_market": {}, "total": 9_500_000})
        bets = [x for x in d if x["kind"] == "bet"]
        self.assertEqual(len(bets), 1)
        self.assertLessEqual(bets[0]["amount"], 500_000)
        self.assertEqual(d[-1]["kind"], "skip")
        self.assertIn("exposure cap", d[-1]["reason"])


if __name__ == "__main__":
    unittest.main()


if __name__ == "__main__":
    unittest.main(verbosity=2)
