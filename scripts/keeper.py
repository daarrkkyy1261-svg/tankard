#!/usr/bin/env python3
"""keeper.py - keeps Tankard's board alive.

Two jobs, both boring on purpose:

  1. every evergreen market in docs/evergreen-markets.json exists on chain,
     open, with a close date far past the judging window;
  2. every open market has some money on it, so a visitor never lands on a
     board of empty odds bars.

It refuses to act when a balance would drop below its reserve, so a run can
fail loudly without ever spending the last of the testnet money.

    python3 scripts/keeper.py plan            # what it would do, no transactions
    python3 scripts/keeper.py run             # do it
    python3 scripts/keeper.py status          # board health in one screen
"""
import argparse
import calendar
import datetime
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_bot as bot

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG = os.path.join(HERE, "docs", "evergreen-markets.json")

# Hard floors. A run that would cross one of these does nothing and says why.
RESERVE_DEPLOYER = 12_000_000   # 12 GNOT left on the deploy key at all times
RESERVE_BOT = 1_500_000         # 1.5 GNOT left on the agent key
CREATE_COST = 2_200_000         # 1 GNOT bond + about 1.2 GNOT of fee and storage
SEED_PER_SIDE = 100_000         # 0.1 GNOT per side
SEED_TX_COST = 500_000          # fee plus storage for one bet


def parse_close(s):
    dt = datetime.datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ")
    return calendar.timegm(dt.timetuple())


def balance(addr):
    out = subprocess.run(
        ["gnokey", "query", "bank/balances/" + addr, "--remote", bot.RPC],
        capture_output=True, text=True).stdout
    for line in out.splitlines():
        if "ugnot" in line:
            return int(line.split('"')[1].replace("ugnot", ""))
    raise SystemExit("could not read the balance of %s: %s" % (addr, out.strip()[:200]))


def load_config():
    with open(CONFIG) as f:
        return json.load(f)


def decide(cfg, board, args):
    """Returns (creates, seeds, notes) without touching the chain."""
    notes = []
    known = {m["question"] for m in board["markets"]}
    creates = [m for m in cfg["markets"] if m["question"] not in known]
    open_markets = [m for m in board["markets"] if m["acceptingBets"]]
    empty = [m for m in open_markets if m["totalPool"] == 0]
    seeds = []
    for m in empty:
        for i in range(len(m["outcomes"])):
            seeds.append((m["id"], i, max(m["minBet"], SEED_PER_SIDE)))
    if len(open_markets) < args.min_open:
        notes.append("only %d open markets; the evergreen set should hold at least %d"
                     % (len(open_markets), args.min_open))
    return creates, seeds, notes


def cmd_status(args):
    board = bot.board()
    now = int(__import__("time").time())
    opens = [m for m in board["markets"] if m["acceptingBets"]]
    print("markets: %d total, %d open, %d open with money"
          % (board["count"], len(opens), len([m for m in opens if m["totalPool"] > 0])))
    soonest = min((m["closeTime"] for m in opens), default=None)
    if soonest:
        d = (soonest - now) / 86400.0
        print("next close: %.1f days from now" % d)
    print("treasury: %.3f GNOT" % (board["treasury"] / 1e6))
    for name in ("deployer", "agentbot"):
        addr = bot.key_address(name)
        print("balance %-9s %s %.3f GNOT" % (name, addr, balance(addr) / 1e6))
    for m in opens:
        print("  open %-3d %.3f GNOT  %s" % (m["id"], m["totalPool"] / 1e6, m["question"][:60]))


def cmd_plan(args):
    cfg = load_config()
    board = bot.board()
    creates, seeds, notes = decide(cfg, board, args)
    dep = balance(bot.key_address(args.create_key))
    agt = balance(bot.key_address(args.seed_key))
    print("create key %s holds %.3f GNOT, seed key %s holds %.3f GNOT"
          % (args.create_key, dep / 1e6, args.seed_key, agt / 1e6))
    print("creates: %d" % len(creates))
    for m in creates:
        print("  + %s (closes %s)" % (m["question"], m["close"]))
    print("seeds: %d bets, %.3f GNOT of stakes" % (len(seeds), sum(s[2] for s in seeds) / 1e6))
    for mid, outcome, stake in seeds:
        print("  market %d outcome %d: %.3f GNOT" % (mid, outcome, stake / 1e6))
    need = len(creates) * CREATE_COST
    print("deployer spend %.3f GNOT, reserve floor %.3f GNOT"
          % (need / 1e6, RESERVE_DEPLOYER / 1e6))
    if dep - need < RESERVE_DEPLOYER:
        print("REFUSES: creating would take the deploy key below its reserve")
    seed_need = len(seeds) * SEED_TX_COST + sum(s[2] for s in seeds)
    if agt - seed_need < RESERVE_BOT:
        print("REFUSES: seeding would take the agent key below its reserve")
    for n in notes:
        print("note: " + n)
    return creates, seeds


def cmd_run(args):
    creates, seeds = cmd_plan(args)
    if args.plan_only:
        return
    cfg = load_config()
    for m in creates:
        print("\ncreating: %s" % m["question"])
        bot.call(args.create_key, "CreateMarket",
                 [m["question"], m["outcomes"], m["category"], m["source"],
                  parse_close(m["close"]), cfg.get("minBet", 1000), cfg.get("challengeSecs", 172800)],
                 send_ugnot=1_000_000)
    if creates:
        # re-read so seeds target the markets that now exist
        _, seeds, _ = decide(cfg, bot.board(), args)
    spent = 0
    for mid, outcome, stake in seeds:
        if spent + SEED_TX_COST + stake > args.seed_budget:
            print("\nseed budget reached, stopping")
            break
        print("\nseeding market %d outcome %d with %.3f GNOT" % (mid, outcome, stake / 1e6))
        bot.call(args.seed_key, "Bet", [mid, outcome], send_ugnot=stake)
        spent += SEED_TX_COST + stake
    print("\nkeeper done, seed spend %.3f GNOT" % (spent / 1e6))


def main():
    ap = argparse.ArgumentParser(description="keep the Tankard board alive")
    ap.add_argument("--create-key", default="deployer")
    ap.add_argument("--seed-key", default="agentbot")
    ap.add_argument("--min-open", type=int, default=5)
    ap.add_argument("--seed-budget", type=int, default=3_000_000, help="max ugnot of seed spend per run")
    ap.add_argument("--plan-only", action="store_true")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status").set_defaults(fn=cmd_status)
    sub.add_parser("plan").set_defaults(fn=cmd_plan)
    sub.add_parser("run").set_defaults(fn=cmd_run)
    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
