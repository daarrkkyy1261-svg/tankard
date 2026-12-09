"""agent_core.py - the decision layer of the Tankard agent, with no network in it.

Everything here is a pure function over plain dicts, so the rules can be tested
without a chain: how a belief becomes an edge, how an edge becomes a stake, and
which action a market deserves.

The agent's beliefs live in evidence files (docs/agent-evidence/<market>.json):

    {
      "market": 9,
      "belief": 0.62,                     // probability the chosen outcome happens
      "outcome": 0,                        // which outcome the belief is about
      "rationale": "why, in one paragraph",
      "sources": ["https://..."],
      "updated": "2026-12-10T00:10:00Z",
      "resolution": {"verdict": 0, "source": "https://...", "checked": "..."}
    }

A belief without a source is not evidence, so the loader rejects it.
"""
import calendar
import glob
import json
import math
import os
import time

# Risk limits. Every one of these is enforced before a transaction is built.
MIN_EDGE = 0.05            # 5 points of probability over the market price
KELLY_FRACTION = 0.25      # quarter Kelly, because our beliefs are rough
MAX_BANKROLL_PCT = 10      # never more than 10% of the trading balance on one bet
MAX_POOL_PCT = 20          # never own more than 20% of a market's pool
MAX_BET = 2_000_000        # 2 GNOT absolute cap on a single bet
TX_COST = 500_000          # what one transaction costs us in fee and storage
RESERVE = 1_500_000        # the balance we never spend below
DAILY_CAP = 5_000_000      # total spend per day, fees included
BOND_BUDGET = 3_000_000    # what we will put behind proposals and disputes today
MAX_MARKET_EXPOSURE = 4_000_000  # open stake we allow in any one market
MAX_TOTAL_EXPOSURE = 10_000_000  # open stake we allow across the whole book

# Strategy v2. Two changes over v1, both about not paying more than a bet is worth.
#
# 1. Thin evidence sizes down instead of betting at face value. A belief backed
#    by one source, or by a file nobody has touched in two days, is pulled
#    halfway back to the market price before it is sized.
# 2. A bet has to earn more than it costs to place. On onyx-1 a transaction is
#    about 0.5 GNOT, so a 1 GNOT bet at a five point edge is a loss after gas.
#    expected_profit() and the cost gate below make that visible instead of
#    hiding it in the bankroll.
THIN_EVIDENCE_WEIGHT = 0.5   # how much of a thin belief we still believe
FRESH_HOURS = 48             # a belief older than this is treated as thin
MIN_EV_COVER = 1.0           # expected profit must cover this multiple of a transaction


def implied_probs(market):
    """Parimutuel implied probabilities, from the realm's own basis points."""
    total = sum(o.get("pool", 0) for o in market["outcomes"])
    if total <= 0:
        return [0.0 for _ in market["outcomes"]]
    return [o.get("probBps", 0) / 10000.0 for o in market["outcomes"]]


def edge(belief, implied):
    return belief - implied


def shrunk_belief(belief, implied, weight=1.0):
    """Pull a belief toward the market price by `weight`. Weight 1.0 leaves it
    alone; 0.0 would mean the price is the only thing we trust."""
    w = max(0.0, min(1.0, weight))
    return implied + (belief - implied) * w


def evidence_weight(ev, now=None):
    """How much to trust one evidence file: 1.0 for two or more sources checked
    recently, THIN_EVIDENCE_WEIGHT for anything less."""
    if not ev or ev.get("error"):
        return 0.0
    sources = [s for s in (ev.get("sources") or []) if s]
    if len(sources) < 2:
        return THIN_EVIDENCE_WEIGHT
    stamp = ev.get("updated")
    if not stamp or now is None:
        return THIN_EVIDENCE_WEIGHT
    try:
        checked = calendar.timegm(time.strptime(stamp, "%Y-%m-%dT%H:%M:%SZ"))
    except (TypeError, ValueError):
        return THIN_EVIDENCE_WEIGHT
    if checked > now:                      # clock skew, or a file from the future
        return 1.0
    if (now - checked) > FRESH_HOURS * 3600:
        return THIN_EVIDENCE_WEIGHT
    return 1.0


def expected_profit(stake, belief, multiplier):
    """What a bet of `stake` is worth in expectation, in ugnot. multiplier is
    the realm's payout per unit staked on a win, so a fair bet returns 1.0."""
    if stake <= 0 or not multiplier:
        return 0.0
    return stake * (belief * float(multiplier) - 1.0)


def cost_gate(stake, belief, multiplier, cost=TX_COST, cover=MIN_EV_COVER):
    """Would a bet this size earn back what it costs to place? Returns
    (ok, needed, reason); `needed` is the stake that would clear the bar."""
    unit = belief * float(multiplier) - 1.0
    if unit <= 0:
        return False, None, "the belief does not beat the price at all"
    need = int(math.ceil(cost * cover / unit))
    got = expected_profit(stake, belief, multiplier)
    if got >= cost * cover:
        return True, need, "expected profit %.0f covers the %.0f it costs to place" % (got, cost * cover)
    return False, need, ("expected profit %.0f does not cover the %.0f it costs to place "
                         "(needs a stake of %d)" % (got, cost * cover, need))


def kelly_fraction(p, multiplier):
    """Fraction of bankroll Kelly would stake. multiplier is payout per unit
    staked on a win (the realm's multiplier string, parsed)."""
    if multiplier is None:
        return 0.0
    b = float(multiplier) - 1.0
    if b <= 0:
        return 0.0
    f = (p * (b + 1.0) - 1.0) / b
    return max(0.0, min(1.0, f))


def size_bet(belief, market, outcome, bankroll, limits=None):
    """The stake in ugnot for one bet, or 0 if the limits say no."""
    lim = dict(
        min_edge=MIN_EDGE, kelly=KELLY_FRACTION, max_bankroll_pct=MAX_BANKROLL_PCT,
        max_pool_pct=MAX_POOL_PCT, max_bet=MAX_BET, reserve=RESERVE, tx_cost=TX_COST,
    )
    lim.update(limits or {})
    probs = implied_probs(market)
    e = edge(belief, probs[outcome])
    if e < lim["min_edge"]:
        return 0, "edge %.3f is below the %.3f threshold" % (e, lim["min_edge"])
    raw = market["outcomes"][outcome].get("multiplier")
    try:
        # the realm renders the payout as "x1.98"; "-" means the side is empty
        mult = float(str(raw).lstrip("x"))
    except (TypeError, ValueError):
        return 0, "market has no usable multiplier"
    f = kelly_fraction(belief, mult) * lim["kelly"]
    if f <= 0:
        return 0, "kelly says no at this price"
    stake = int(bankroll * f)
    stake = min(stake, int(bankroll * lim["max_bankroll_pct"] / 100))
    pool = sum(o.get("pool", 0) for o in market["outcomes"])
    if pool > 0:
        stake = min(stake, int(pool * lim["max_pool_pct"] / 100))
    stake = min(stake, lim["max_bet"])
    spendable = bankroll - lim["reserve"] - lim["tx_cost"]
    stake = min(stake, max(0, spendable))
    if stake < market.get("minBet", 1000):
        return 0, "sized stake %d is under the market minimum" % stake
    return stake, "edge %.3f, kelly %.3f of bankroll, capped by limits" % (e, f)


def open_exposure(markets):
    """What we already have at risk: the stake still riding on unsettled
    markets, per market and in total. Positions that can be claimed are money
    we have won, not risk, so they are left out."""
    by_market = {}
    for m in markets:
        if m.get("phase") in ("resolved", "void"):
            continue
        if m.get("claimable") and not m.get("claimed"):
            continue
        stake = sum(o.get("myStake", 0) for o in m.get("outcomes", []))
        if stake:
            by_market[m["id"]] = stake
    return {"by_market": by_market, "total": sum(by_market.values())}


def load_evidence(directory):
    """Every valid evidence file, keyed by market id. Invalid ones are kept
    with an 'error' so the run can log why a belief was ignored."""
    out = {}
    for path in sorted(glob.glob(os.path.join(directory, "*.json"))):
        name = os.path.basename(path)
        try:
            with open(path) as f:
                ev = json.load(f)
            mid = int(ev.get("market", name.replace(".json", "")))
            problems = []
            if not isinstance(ev.get("belief"), (int, float)) or not 0 < ev["belief"] < 1:
                problems.append("belief must be between 0 and 1")
            if not ev.get("sources"):
                problems.append("no source")
            if not ev.get("rationale"):
                problems.append("no rationale")
            if ev.get("resolution") and "verdict" not in ev["resolution"]:
                problems.append("resolution needs a verdict")
            if problems:
                out[mid] = {"market": mid, "error": "; ".join(problems)}
            else:
                ev["market"] = mid
                out[mid] = ev
        except Exception as exc:  # a broken file must never stop a run
            out[-1] = {"market": -1, "error": "could not read %s: %s" % (name, exc)}
    return out


def market_min(m):
    return m.get("minBet", 1000)


def _bond_ok(amount, budget_left):
    return amount + TX_COST <= budget_left


def decide(markets, evidence, now, bankroll, daily_left, bond_left, limits=None,
           exposure=None):
    """The whole decision table. Returns a list of decisions, each with a
    reason, whether it acts or skips. `exposure` is open_exposure() for the
    book as it stands; bets decided in this same run are added to it so one
    run cannot walk past the caps."""
    lim = dict(min_edge=MIN_EDGE, kelly=KELLY_FRACTION, max_bankroll_pct=MAX_BANKROLL_PCT,
               max_pool_pct=MAX_POOL_PCT, max_bet=MAX_BET, reserve=RESERVE,
               tx_cost=TX_COST, daily_cap=DAILY_CAP, bond_budget=BOND_BUDGET,
               max_market_exposure=MAX_MARKET_EXPOSURE,
               max_total_exposure=MAX_TOTAL_EXPOSURE, min_ev_cover=None)
    lim.update(limits or {})
    exp = exposure or {"by_market": {}, "total": 0}
    exp = {"by_market": dict(exp.get("by_market", {})), "total": exp.get("total", 0)}
    decisions = []

    def add(kind, market, reason, outcome=None, amount=0, **extra):
        d = {"kind": kind, "market": market["id"], "question": market["question"],
             "outcome": outcome, "amount": amount, "reason": reason}
        d.update(extra)
        decisions.append(d)

    for m in markets:
        ev = evidence.get(m["id"])
        if ev and ev.get("error"):
            add("skip", m, "evidence rejected: " + ev["error"])
            continue

        # 1. money we can already take
        claimable = m.get("claimable", 0)
        if claimable and not m.get("claimed"):
            add("claim", m, "claimable %d ugnot is sitting unclaimed" % claimable, amount=claimable)
            continue

        # 2. a result we can propose, with our bond behind it
        # "betting" means still taking bets; "awaiting" means closed and nobody
        # has proposed yet, which is exactly when a proposal is useful.
        if (not m["acceptingBets"] and m["phase"] in ("betting", "awaiting")
                and not m.get("claims") and ev and ev.get("resolution")):
            bond = 1_000_000
            if not _bond_ok(bond, bond_left):
                add("skip", m, "wanted to propose but the bond budget is spent")
                continue
            if bankroll - bond - lim["tx_cost"] < lim["reserve"]:
                add("skip", m, "wanted to propose but that would cross the balance floor")
                continue
            add("propose", m, "closed and unsettled, evidence verdict %d from %s"
                % (ev["resolution"]["verdict"], ev["resolution"].get("source", "unstated")),
                outcome=ev["resolution"]["verdict"], amount=bond)
            bond_left -= bond + TX_COST
            continue

        # 3. a claim we think is wrong
        # the realm names this phase "proposed" for one claim and "disputed"
        # once there are more; both are disputable while the window is open.
        if m["phase"] in ("proposed", "disputed") and m.get("claims") and ev and ev.get("resolution"):
            last = m["claims"][-1]
            if now >= last["endsAt"]:
                add("skip", m, "challenge window closed %d seconds ago" % (now - last["endsAt"]))
                continue
            if last["outcome"] == ev["resolution"]["verdict"]:
                add("skip", m, "the standing claim matches our verdict")
                continue
            need = m.get("nextBond", 2 * last["bond"])
            if not _bond_ok(need, bond_left):
                add("skip", m, "dispute would cost %d and the bond budget is %d" % (need, bond_left))
                continue
            add("dispute", m, "standing claim %d contradicts our verdict %d"
                % (last["outcome"], ev["resolution"]["verdict"]),
                outcome=ev["resolution"]["verdict"], amount=need)
            bond_left -= need + TX_COST
            continue

        # 4. a trade where our belief beats the price
        if m["acceptingBets"] and ev:
            # v2: a belief with one source, or one nobody has refreshed in two
            # days, is pulled back toward the price before it is sized.
            weight = evidence_weight(ev, now)
            implied = implied_probs(m)[ev["outcome"]]
            belief = shrunk_belief(ev["belief"], implied, weight)
            stake, why = size_bet(belief, m, ev["outcome"], bankroll, lim)
            if weight < 1.0:
                why = "%s (belief %.2f pulled to %.2f toward the price on thin evidence)" % (
                    why, ev["belief"], belief)
            if stake:
                room_market = lim["max_market_exposure"] - exp["by_market"].get(m["id"], 0)
                room_total = lim["max_total_exposure"] - exp["total"]
                if room_market <= 0:
                    add("skip", m, "exposure cap: already %d ugnot in this market, cap is %d"
                        % (exp["by_market"].get(m["id"], 0), lim["max_market_exposure"]))
                    continue
                if room_total <= 0:
                    add("skip", m, "exposure cap: %d ugnot at risk across the book, cap is %d"
                        % (exp["total"], lim["max_total_exposure"]))
                    continue
                capped = min(stake, room_market, room_total)
                if capped < market_min(m):
                    add("skip", m, "exposure cap leaves %d ugnot, under the %d minimum"
                        % (capped, market_min(m)))
                    continue
                stake = capped
            if stake:
                mult = m["outcomes"][ev["outcome"]].get("multiplier")
                try:
                    mult = float(str(mult).lstrip("x"))
                except (TypeError, ValueError):
                    mult = None
                if mult:
                    ok, need, note = cost_gate(stake, belief, mult, lim["tx_cost"],
                                               lim.get("min_ev_cover") or 0.0)
                    if lim.get("min_ev_cover") is not None and not ok:
                        add("skip", m, "wanted %d but " % stake + note,
                            evAfterCost=expected_profit(stake, belief, mult) - lim["tx_cost"])
                        continue
            if stake and stake + lim["tx_cost"] <= daily_left:
                add("bet", m, why, outcome=ev["outcome"], amount=stake,
                    beliefUsed=round(belief, 4), evidenceWeight=weight,
                    evAfterCost=(round(expected_profit(stake, belief, mult) - lim["tx_cost"])
                                 if mult else None))
                bankroll -= stake + lim["tx_cost"]
                daily_left -= stake + lim["tx_cost"]
                exp["by_market"][m["id"]] = exp["by_market"].get(m["id"], 0) + stake
                exp["total"] += stake
            elif stake:
                add("skip", m, "wanted %d but the daily cap has %d left" % (stake, daily_left))
            else:
                add("skip", m, why)
            continue

        if m["acceptingBets"] and not ev:
            add("skip", m, "open, but we have no evidence file for it")
        elif not m["acceptingBets"]:
            add("skip", m, "closed, nothing for us to do in phase %s" % m["phase"])
        else:
            add("skip", m, "no action")

    return decisions
