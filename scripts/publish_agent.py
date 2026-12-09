#!/usr/bin/env python3
"""publish_agent.py - the data behind the app's /#/agent page.

Two honest things, no invented numbers:

1. The strategy as it is written down: every cap and constant the decision layer
   uses, read straight from scripts/agent_core.py.
2. A replay: for each market the agent has a written belief about, what the edge
   rule said, and how that call looks now that the market has settled. It is a
   paper replay priced at the market's final odds, not a live backtest: we do not
   keep a tick history, so it cannot say what the price was when the agent acted.

Writes web/public/agent/summary.json.
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_bot as bot
import agent_core as core

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "public", "agent", "summary.json")

STRATEGY = [
    ("Minimum edge", "%.0f points over the market price" % (core.MIN_EDGE * 100), "No bet without a real disagreement with the price."),
    ("Sizing", "quarter Kelly", "Beliefs are rough estimates, so the bet is a quarter of what full Kelly would stake."),
    ("Per-bet caps", "%d%% of bankroll, %d%% of the pool, %s GNOT absolute"
     % (core.MAX_BANKROLL_PCT, core.MAX_POOL_PCT, core.MAX_BET / 1e6), "Three caps, whichever binds first."),
    ("Reserve", "%s GNOT" % (core.RESERVE / 1e6), "The agent never trades below this balance."),
    ("Daily cap", "%s GNOT including fees" % (core.DAILY_CAP / 1e6), "A bad day cannot become a bad week."),
    ("Bond budget", "%s GNOT" % (core.BOND_BUDGET / 1e6), "Proposals and disputes share one budget; it refuses a bond that breaks it."),
    ("Transaction cost", "%s GNOT" % (core.TX_COST / 1e6), "Counted against every candidate bet, so small edges are skipped."),
]


def replay(evidence, markets):
    """For each market the agent has a written belief about: what the edge rule
    said about the outcome the belief is about, and how that call looks now."""
    rows = []
    for mid, ev in sorted(evidence.items(), key=lambda kv: int(kv[0])):
        if ev.get("error"):
            continue
        m = markets.get(int(mid))
        if not m or not isinstance(ev.get("belief"), (int, float)):
            continue
        k = int(ev.get("outcome", 0))
        implied = core.implied_probs(m)
        if k >= len(implied) or k >= len(m["outcomes"]):
            continue
        belief = float(ev["belief"])
        e = core.edge(belief, implied[k])
        resolved = m.get("phase") == "resolved"
        win = m.get("winningOutcome") if resolved else None
        try:
            mult = float(str(m["outcomes"][k]["multiplier"]).replace("x", ""))
        except (TypeError, ValueError):
            mult = None
        paper = None
        if resolved and mult:
            paper = round(mult - 1, 3) if k == win else -1.0
        rows.append({
            "market": int(mid),
            "question": m["question"],
            "phase": m.get("phase"),
            "outcome": m["outcomes"][k]["name"],
            "belief": round(belief, 3),
            "implied": round(implied[k], 3),
            "edge": round(e, 3),
            "would_bet": e >= core.MIN_EDGE,
            "settled": resolved,
            "correct": (k == win) if resolved else None,
            "paper_gnot_per_gnot": paper,
            "rationale": ev.get("rationale", ""),
            "sources": ev.get("sources", [])[:3],
        })
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=OUT)
    args = ap.parse_args()

    decisions = []
    if os.path.exists(bot.LOG_PATH):
        with open(bot.LOG_PATH) as f:
            for line in f:
                line = line.strip()
                if line:
                    try:
                        decisions.append(json.loads(line))
                    except ValueError:
                        pass
    evidence = core.load_evidence(bot.EVIDENCE_DIR)
    markets = {m["id"]: m for m in bot.board()["markets"]}
    rows = replay(evidence, markets)

    counts = {}
    for d in decisions:
        counts[d["action"]] = counts.get(d["action"], 0) + 1
    settled = [r for r in rows if r["settled"] and r["correct"] is not None]
    payload = {
        "generated_at": int(__import__("time").time()),
        "address": bot.key_address("agentbot"),
        "realm": bot.REALM,
        "strategy": [{"name": n, "value": v, "why": w} for n, v, w in STRATEGY],
        "actions": counts,
        "replay": rows,
        "replay_summary": {
            "markets": len(rows),
            "settled": len(settled),
            "correct": sum(1 for r in settled if r["correct"]),
            "would_bet": sum(1 for r in rows if r["would_bet"]),
        },
        "decisions": decisions[-40:],
    }
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w") as f:
        json.dump(payload, f, indent=1)
    print("wrote %s: %d replay rows, %d decisions" % (args.out, len(rows), len(payload["decisions"])))


if __name__ == "__main__":
    main()
