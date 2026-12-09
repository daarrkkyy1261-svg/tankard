#!/usr/bin/env python3
"""ops.py - the operator's one-screen view of Tankard.

health.py answers "is anything broken". This answers "what is the state of the
place right now": which realm the app serves, the board broken down by phase,
what is funded through judging, key balances against their floors, what the
agent did last, and whether the kill switch is set.

  python3 scripts/ops.py           # human readable
  python3 scripts/ops.py --json    # same data, for a dashboard or a cron

Exit code 0 when nothing needs a human, 1 when something does (a floor is
crossed, no market survives judging, the agent is stopped).
"""
import argparse
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_bot as bot
import health

JUDGING_END = health.JUDGING_END
STOP = bot.STOP_PATH
LOG = bot.LOG_PATH


def last_decisions(n=5):
    if not os.path.exists(LOG):
        return []
    out = []
    with open(LOG) as f:
        for line in f:
            line = line.strip()
            if line:
                try:
                    out.append(json.loads(line))
                except ValueError:
                    pass
    return out[-n:]


def snapshot():
    board = bot.board()
    markets = board.get("markets", [])
    now = int(time.time())
    opens = [m for m in markets if m.get("phase") == "betting"]
    funded = [m for m in opens if m.get("totalPool", 0) > 0]
    through = [m for m in opens if m.get("closeTime", 0) > JUDGING_END]
    phases = {}
    for m in markets:
        phases[m.get("phase", "?")] = phases.get(m.get("phase", "?"), 0) + 1

    balances = {}
    for key, floor in health.RESERVES.items():
        try:
            addr = bot.key_address(key)
            bal = health.balance(addr)
        except SystemExit:
            addr, bal = None, None
        balances[key] = {
            "address": addr,
            "gnot": round((bal or 0) / 1e6, 3),
            "floor_gnot": round(floor / 1e6, 3),
            "ok": bal is not None and bal >= floor,
        }

    stopped = os.path.exists(STOP)
    problems = []
    if not balances.get("deployer", {}).get("ok"):
        problems.append("deployer below reserve floor")
    if not balances.get("agentbot", {}).get("ok"):
        problems.append("agent wallet below reserve floor")
    if len(through) < health.MIN_OPEN_THROUGH_JUDGING:
        problems.append("fewer than %d markets open past judging" % health.MIN_OPEN_THROUGH_JUDGING)
    if stopped:
        problems.append("agent kill switch is set (docs/agent-STOP)")
    if not funded:
        problems.append("no open market has money in it")

    return {
        "realm": bot.REALM,
        "now": now,
        "board": {
            "markets": len(markets),
            "by_phase": phases,
            "open": len(opens),
            "open_with_money": len(funded),
            "open_past_judging": len(through),
            "total_pool_gnot": round(sum(m.get("totalPool", 0) for m in markets) / 1e6, 3),
            "treasury_gnot": round(board.get("treasury", 0) / 1e6, 3),
            "bettors": board.get("bettors", 0),
        },
        "balances": balances,
        "agent": {"stopped": stopped, "last_decisions": last_decisions()},
        "problems": problems,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()
    try:
        s = snapshot()
    except Exception as e:
        print("cannot read the realm: %s" % e, file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(s, indent=2))
    else:
        b = s["board"]
        print("realm      %s" % s["realm"])
        print("board      %d markets, %d open (%d funded, %d open past judging)"
              % (b["markets"], b["open"], b["open_with_money"], b["open_past_judging"]))
        print("           %s" % ", ".join("%s %d" % (k, v) for k, v in sorted(b["by_phase"].items())))
        print("money      %s GNOT on the board, %s GNOT treasury, %d bettors"
              % (b["total_pool_gnot"], b["treasury_gnot"], b["bettors"]))
        for k, v in s["balances"].items():
            print("wallet     %-9s %8s GNOT (floor %s)%s"
                  % (k, v["gnot"], v["floor_gnot"], "" if v["ok"] else "  BELOW FLOOR"))
        print("agent      %s" % ("STOPPED by kill switch" if s["agent"]["stopped"] else "running"))
        for d in s["agent"]["last_decisions"][-3:]:
            print("           %s" % json.dumps(d)[:160])
        print("\n%s" % ("all good" if not s["problems"] else "needs a human: " + "; ".join(s["problems"])))
    return 0 if not s["problems"] else 1


if __name__ == "__main__":
    sys.exit(main())
