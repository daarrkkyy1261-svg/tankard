#!/usr/bin/env python3
"""migrate_v4.py - reseed the board on realm v4 from what v3 holds.

This does not move anything. It cannot: bets live in v3's own state and only v3
can pay them out, so v3 stays deployed and every stake, bond and claim in it stays
where it is. What this script does is read v3's board and open the same questions
on v4, with the operator paying each creator bond, so the app has a board to show
the moment v4 is live.

    python3 scripts/migrate_v4.py            # print what it would do
    python3 scripts/migrate_v4.py --apply    # send the CreateMarket calls

It only opens markets that v4 does not already have (matched on the question
text), so running it twice is harmless. It never sends a bet, a proposal or a
bond beyond the creator bond of a market it is creating, and it refuses to run if
the v4 realm does not answer.

See docs/V4_MIGRATION.md for what users of v3 need to know.
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_bot as bot

V3 = bot.REALM
V4 = os.environ.get("TANKARD_V4_PATH",
                    "gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv4")
KEY = os.environ.get("TANKARD_MIGRATE_KEY", "deployer")


def v4_board():
    """The board on v4, or None when the realm is not live yet."""
    try:
        return bot.realm_json(V4 + ".BoardJSON()")
    except (Exception, SystemExit):
        # agent_bot exits on a non-JSON answer, which is exactly what a realm
        # that has not been deployed (or not been enabled) returns.
        return None


def v3_markets():
    """Every market on v3 that is worth opening again: open ones first, then the
    settled ones as history. Voided markets are skipped: there is nothing to
    carry over from a market that was refunded."""
    board = bot.board()
    out = []
    for m in board["markets"]:
        if m.get("phase") == "void":
            continue
        out.append(m)
    return out


def create_args(m):
    """CreateMarket's arguments for one v3 market, in the realm's order."""
    outcomes = ",".join(o["name"] for o in m["outcomes"])
    return [
        m["question"],
        outcomes,
        m.get("category") or "other",
        m.get("source") or "unstated",
        int(m["closeTime"]),
        int(m.get("minBet") or 1000),
        int(m.get("challengeSecs") or 600),
    ]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true", help="send the calls")
    ap.add_argument("--open-only", action="store_true",
                    help="only carry over markets that are still taking bets or settling")
    ap.add_argument("--limit", type=int, default=0,
                    help="carry over at most N markets, cheapest way to get a board up")
    args = ap.parse_args()

    print("v3 realm: %s" % V3)
    print("v4 realm: %s" % V4)
    live = v4_board()
    have = set()
    if live is None:
        print("\nv4 does not answer yet. Nothing can be created on it.")
        if args.apply:
            raise SystemExit("refusing --apply: deploy v4 first (scripts/deploy_v4.sh)")
    else:
        have = {m["question"] for m in live.get("markets", [])}
        print("v4 is live with %d markets" % len(have))

    todo = [m for m in v3_markets() if m["question"] not in have]
    if args.open_only:
        todo = [m for m in todo if m.get("phase") in ("betting", "awaiting", "proposed",
                                                     "disputed", "finalizable", "court")]
    if args.limit:
        todo = todo[: args.limit]
    print("\nv3 holds %d markets worth carrying over; %d are not on v4 yet."
          % (len(v3_markets()), len(todo)))
    bond = 1_000_000
    print("cost: %d creator bonds of %s, about %.3f GNOT plus gas"
          % (len(todo), bot.fmt_gnot(bond), len(todo) * bond / 1e6))
    if len(todo) * bond > 5_000_000:
        print("cheaper ways to get a board up: --open-only (just what is still live),"
              " or --limit 7 (the evergreen questions plus one fresh market)")
    print("not carried over: every bet, bond and claim. Those stay on v3 and only"
          " v3 can pay them out.\n")

    for m in todo:
        print("  #%d %s" % (m["id"], m["question"][:80]))
        print("      %s · closes %s · phase %s" % (
            " / ".join(o["name"] for o in m["outcomes"]),
            bot.time.strftime("%Y-%m-%d", bot.time.gmtime(int(m["closeTime"]))),
            m.get("phase")))
        if args.apply:
            bot.call(KEY, "CreateMarket", create_args(m), send_ugnot=bond, gas_wanted=60_000_000)
    if not args.apply:
        print("\nnothing sent. Re-run with --apply to open these on v4.")


if __name__ == "__main__":
    main()
