#!/usr/bin/env python3
"""backtest.py - what four simple rules would have done on Tankard's own odds history.

Every market keeps a snapshot of both pools every time the price moves, and the
realm hands that whole path back in MarketJSON as `history`. That is enough to
price a rule at the moment it would have acted instead of only at settlement,
which is what a real backtest needs and what the paper replay on the agent page
cannot do.

The rules, all staked at the same unit so they can be compared:

  edge     the agent's own rule: bet the side its evidence file has a belief
           about, when that belief clears the price by MIN_EDGE, one unit
  edge_v2  the same rule with strategy v2 on top: a thin evidence file is
           pulled toward the price before it is sized, and the stake is the
           smallest that earns back the transaction it costs to place, so a bet
           that gas would eat is skipped instead of placed
  fade     bet the underdog while the favourite is priced at 65% or more
  follow   bet the favourite while it is priced at 65% or more
  coin     bet Yes at the first priced snapshot, as a control that costs
           nothing to understand

Each rule gets one bet per market, at the first snapshot where it fires. That is
how an agent with one opinion acts, and it stops a rule that fires on every tick
from being counted eight times for one decision.

A bet that loses pays nothing. That sounds obvious, and the first cut of this
script got it wrong: it priced every bet at the winner's rate and then recorded
whether the side had actually won, so a losing bet showed a profit. The numbers
below are the corrected ones.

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
RULES = ("edge", "edge_v2", "fade", "follow", "coin")


def gnot(ugnot):
    return "%.2f GNOT" % (ugnot / 1e6)


def wilson_low(won, bets, z=1.96):
    """Lower end of the 95% Wilson interval for a win rate. With a handful of
    bets the point estimate is noise; this is the honest number to quote."""
    if bets <= 0:
        return 0.0
    p = won / bets
    d = 1 + z * z / bets
    centre = p + z * z / (2 * bets)
    spread = z * ((p * (1 - p) / bets + z * z / (4 * bets * bets)) ** 0.5)
    return max(0.0, (centre - spread) / d)


def price(snap, k):
    total = sum(snap["p"])
    return (snap["p"][k] / total) if total else 0.0


def payout(m, k, stake):
    """What the realm would pay for `stake` on outcome k at these final pools.
    A side that lost pays nothing: there is no consolation in a parimutuel."""
    if k != m.get("winningOutcome", -1):
        return 0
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
        return [(0, "control: Yes at the first priced snapshot", UNIT)]
    if rule in ("edge", "edge_v2"):
        if not ev or ev.get("error") or not isinstance(ev.get("belief"), (int, float)):
            return []
        k = int(ev.get("outcome", 0))
        if k >= len(p):
            return []
        belief = float(ev["belief"])
        if rule == "edge_v2":
            weight = core.evidence_weight(ev, now=snap["t"])
            belief = core.shrunk_belief(belief, p[k], weight)
        e = core.edge(belief, p[k])
        if e < core.MIN_EDGE:
            return []
        why = "belief %.2f vs price %.2f" % (belief, p[k])
        if rule == "edge":
            return [(k, why, UNIT)]
        try:
            mult = float(str(m["outcomes"][k].get("multiplier", "")).lstrip("x"))
        except (TypeError, ValueError):
            return []
        ok, need, note = core.cost_gate(UNIT, belief, mult, core.TX_COST, core.MIN_EV_COVER)
        if ok:
            return [(k, why + ", one unit already clears gas", UNIT)]
        if not need or need > core.MAX_BET:
            return []
        return [(k, why + ", sized to %s to clear gas" % gnot(need), need)]
    lead = max(range(len(p)), key=lambda i: p[i])
    dog = min(range(len(p)), key=lambda i: p[i])
    if p[lead] < FAVOURITE:
        return []
    if rule == "follow":
        return [(lead, "favourite at %.0f%%" % (p[lead] * 100), UNIT)]
    return [(dog, "underdog at %.0f%% against a %.0f%% favourite" % (p[dog] * 100, p[lead] * 100), UNIT)]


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
                for k, why, stake in picks:
                    paid = payout(m, k, stake)
                    rows[rule].append({
                        "market": m["id"], "outcome": m["outcomes"][k]["name"],
                        "at": snap["t"], "why": why, "stake": stake,
                        "payout": round(paid), "net": round(paid - stake),
                        "won": k == m["winningOutcome"],
                    })
                break
    out = {"generated_at": int(__import__("time").time()), "unit": UNIT,
           "favourite": FAVOURITE, "markets": sorted(markets_used), "rules": {}}
    for rule in RULES:
        rs = rows[rule]
        staked = sum(r["stake"] for r in rs)
        paid = sum(r["payout"] for r in rs)
        won = sum(1 for r in rs if r["won"])
        gas = len(rs) * core.TX_COST
        out["rules"][rule] = {
            "bets": len(rs),
            "won": won,
            "staked": staked,
            "returned": paid,
            "net": paid - staked,
            "gas": gas,
            "net_after_gas": paid - staked - gas,
            "roi_after_gas": ((paid - staked - gas) / staked) if staked else 0.0,
            "wilson_low": round(wilson_low(won, len(rs)), 3),
            # The gas bill per bet at which this rule's gross result is exactly
            # spent. Above it the rule loses, below it the rule wins.
            "break_even_gas": round((paid - staked) / len(rs)) if rs else None,
            "detail": rs[:40],
        }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(out, f, indent=1)
    print("%d settled markets with a price path: %s" % (len(markets_used), sorted(markets_used)))
    for rule in RULES:
        r = out["rules"][rule]
        be = r["break_even_gas"]
        print("%-8s %2d bets, %2d won, net %+.2f GNOT, after gas %+.2f GNOT, breaks even under %s a bet"
              % (rule, r["bets"], r["won"], r["net"] / 1e6, r["net_after_gas"] / 1e6,
                 ("%.2f GNOT" % (be / 1e6)) if be is not None else "-"))

    # What did v2 change on the same markets? Compare the v1 bets it would have
    # dropped with the ones it keeps, so the difference is visible either way.
    v1 = out["rules"]["edge"]["detail"]
    v2 = {(r["market"], r["outcome"]): r for r in out["rules"]["edge_v2"]["detail"]}
    kept = [r for r in v1 if (r["market"], r["outcome"]) in v2]
    dropped = [r for r in v1 if (r["market"], r["outcome"]) not in v2]
    out["gate"] = {
        "v1_bets": len(v1),
        "v2_kept": len(kept),
        "v2_dropped": len(dropped),
        "dropped_net_after_gas": sum(r["net"] - core.TX_COST for r in dropped),
        "kept_net_after_gas": sum(r["net"] - core.TX_COST for r in kept),
    }
    with open(OUT, "w") as f:
        json.dump(out, f, indent=1)
    print("v2 gate: kept %d of %d v1 bets, dropped %d worth %+.2f GNOT after gas"
          % (out["gate"]["v2_kept"], out["gate"]["v1_bets"], out["gate"]["v2_dropped"],
             out["gate"]["dropped_net_after_gas"] / 1e6))


if __name__ == "__main__":
    main()
