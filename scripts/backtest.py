#!/usr/bin/env python3
"""backtest.py - what four simple rules would have done on Tankard's own odds history.

Every market keeps a snapshot of both pools every time the price moves, and the
realm hands that whole path back in MarketJSON as `history`. That is enough to
price a rule at the moment it would have acted instead of only at settlement,
which is what a real backtest needs and what the paper replay on the agent page
cannot do.

The rules, all staked at the same unit so they can be compared:

  edge     the agent's own rule: bet the side its evidence file has a belief
           about, when that belief clears the price by MIN_EDGE
  fade     bet the underdog while the favourite is priced at 65% or more
  follow   bet the favourite while it is priced at 65% or more
  coin     bet Yes at the first priced snapshot, as a control that costs
           nothing to understand

Each rule gets one bet per market, at the first snapshot where it fires. That is
how an agent with one opinion acts, and it stops a rule that fires on every tick
from being counted eight times for one decision.

Honest limits, printed with the numbers: a handful of settled markets, one
unit per bet, no slippage, and settlement priced at the market's final pools.
Gas is counted separately because on onyx-1 it is large next to a small bet
(0.5 GNOT a transaction), and a rule that looks fine before gas can lose after
it. This is a sanity check on the rules, not proof of edge.

Writes web/public/agent/backtest.json.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_bot as bot
import agent_core as core

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                   "web", "public", "agent", "backtest.json")
UNIT = 1_000_000        # 1 GNOT a bet, close to what the live agent stakes
FAVOURITE = 0.65
RULES = ("edge", "fade", "follow", "coin")


def price(snap, k):
    total = sum(snap["p"])
    return (snap["p"][k] / total) if total else 0.0


def payout(m, k, stake):
    """What the realm would pay for `stake` on outcome k at these final pools."""
    win = m["outcomes"][k]["pool"]
    total = m["totalPool"]
    losing = total - win
    if win <= 0:
        return 0
    return stake + (losing * 0.98 * stake) / (win + stake)


def bets_for(rule, m, snap, ev):
    """The (outcome, reason) a rule takes at one snapshot, or none."""
    p = [price(snap, k) for k in range(len(snap["p"]))]
    if not any(p):
        return []
    if rule == "coin":
        return [(0, "control: Yes at the first priced snapshot")]
    if rule == "edge":
        if not ev or ev.get("error") or not isinstance(ev.get("belief"), (int, float)):
            return []
        k = int(ev.get("outcome", 0))
        if k >= len(p):
            return []
        e = core.edge(float(ev["belief"]), p[k])
        return [(k, "belief %.2f vs price %.2f" % (float(ev["belief"]), p[k]))] if e >= core.MIN_EDGE else []
    lead = max(range(len(p)), key=lambda i: p[i])
    dog = min(range(len(p)), key=lambda i: p[i])
    if p[lead] < FAVOURITE:
        return []
    if rule == "follow":
        return [(lead, "favourite at %.0f%%" % (p[lead] * 100))]
    return [(dog, "underdog at %.0f%% against a %.0f%% favourite" % (p[dog] * 100, p[lead] * 100))]


def main():
    evidence = core.load_evidence(bot.EVIDENCE_DIR)
    board = bot.board()["markets"]
    rows = {r: [] for r in RULES}
    markets_used = set()
    for m0 in board:
        if m0.get("phase") != "resolved":
            continue
        m = bot.market(m0["id"])
        hist = m.get("history") or []
        if len(hist) < 2 or m.get("winningOutcome", -1) < 0:
            continue
        markets_used.add(m["id"])
        ev = evidence.get(m["id"])
        for rule in RULES:
            for snap in hist:                      # first snapshot where the rule fires
                picks = bets_for(rule, m, snap, ev)
                if not picks:
                    continue
                for k, why in picks:
                    paid = payout(m, k, UNIT)
                    rows[rule].append({
                        "market": m["id"], "outcome": m["outcomes"][k]["name"],
                        "at": snap["t"], "why": why, "stake": UNIT,
                        "payout": round(paid), "net": round(paid - UNIT),
                        "won": k == m["winningOutcome"],
                    })
                break
    out = {"generated_at": int(__import__("time").time()), "unit": UNIT,
           "favourite": FAVOURITE, "markets": sorted(markets_used), "rules": {}}
    for rule in RULES:
        rs = rows[rule]
        staked = sum(r["stake"] for r in rs)
        paid = sum(r["payout"] for r in rs)
        out["rules"][rule] = {
            "bets": len(rs),
            "won": sum(1 for r in rs if r["won"]),
            "staked": staked,
            "returned": paid,
            "net": paid - staked,
            "gas": len(rs) * core.TX_COST,
            "net_after_gas": paid - staked - len(rs) * core.TX_COST,
            "detail": rs[:40],
        }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(out, f, indent=1)
    print("%d settled markets with a price path: %s" % (len(markets_used), sorted(markets_used)))
    for rule in RULES:
        r = out["rules"][rule]
        print("%-7s %2d bets, %2d won, staked %.2f GNOT, net %+.2f GNOT, after gas %+.2f GNOT"
              % (rule, r["bets"], r["won"], r["staked"] / 1e6, r["net"] / 1e6, r["net_after_gas"] / 1e6))


if __name__ == "__main__":
    main()
