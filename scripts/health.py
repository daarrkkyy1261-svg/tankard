#!/usr/bin/env python3
"""health.py - is Tankard actually up, funded and worth looking at?

Checks the things a judge would hit, plus the things that quietly rot:

  1. the realm renders on gnoweb
  2. the realm's own JSON view answers over RPC, and how long it took
  3. enough open markets, enough of them with money, and no close date inside
     the next few days (an empty board is the failure mode we care about)
  4. the app on GitHub Pages and its share image return 200
  5. our keys are above their reserve floors

Exit code 0 means every check passed, 1 means something needs a human, 2 means
the chain could not be read at all. --json prints the same result as JSON.
"""
import argparse
import json
import os
import subprocess
import sys
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_bot as bot

SITE = "https://daarrkkyy1261-svg.github.io/tankard/"
GNOWEB = "https://onyx.testnets.gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3"
MIN_OPEN = 5
MIN_OPEN_WITH_MONEY = 5
JUDGING_END = 1797897599  # 2026-12-21T23:59:59Z, the last day of judging
MIN_OPEN_THROUGH_JUDGING = 5
RESERVES = {"deployer": 12_000_000, "agentbot": 1_500_000}


def http(url, timeout=20):
    t0 = time.time()
    req = urllib.request.Request(url, headers={"User-Agent": "tankard-health/1"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read(400_000)
            return r.status, r.headers.get("Content-Type", ""), body, time.time() - t0
    except Exception as e:
        return None, str(e), b"", time.time() - t0


def balance(addr):
    out = subprocess.run(["gnokey", "query", "bank/balances/" + addr, "--remote", bot.RPC],
                         capture_output=True, text=True).stdout
    for line in out.splitlines():
        if "ugnot" in line:
            return int(line.split('"')[1].replace("ugnot", ""))
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    checks = []

    def check(name, ok, detail):
        checks.append({"check": name, "ok": bool(ok), "detail": detail})

    status, ctype, body, secs = http(GNOWEB)
    text = body.decode("utf-8", "replace")
    check("gnoweb renders the realm", status == 200 and "Tankard" in text,
          "status %s in %.1fs%s" % (status, secs, "" if status == 200 else ": " + str(ctype)))

    board = None
    t0 = time.time()
    try:
        board = bot.board()
        rpc_secs = time.time() - t0
        check("realm JSON answers over RPC", board.get("count", 0) > 0,
              "%d markets in %.1fs" % (board.get("count", 0), rpc_secs))
    except SystemExit as e:
        check("realm JSON answers over RPC", False, str(e))
        print("chain unreadable, stopping here")
        if args.json:
            print(json.dumps({"ok": False, "checks": checks}, indent=2))
        return 2

    now = int(time.time())
    opens = [m for m in board["markets"] if m["acceptingBets"]]
    funded = [m for m in opens if m["totalPool"] > 0]
    check("enough open markets", len(opens) >= MIN_OPEN, "%d open" % len(opens))
    check("open markets have money", len(funded) >= MIN_OPEN_WITH_MONEY,
          "%d of %d open markets funded" % (len(funded), len(opens)))
    through = [m for m in opens if m["closeTime"] > JUDGING_END]
    check("board stays open through judging", len(through) >= MIN_OPEN_THROUGH_JUDGING,
          "%d markets open past Dec 21" % len(through))
    # A market closing is normal. What matters is that enough stay open after
    # the next few days of closes.
    soon = [m for m in opens if m["closeTime"] - now < 86400]
    check("board survives the next day of closes", len(opens) - len(soon) >= MIN_OPEN,
          "%d open, %d closing within a day" % (len(opens), len(soon)))

    status, ctype, body, secs = http(SITE)
    check("app on Pages answers", status == 200 and b"Tankard" in body,
          "status %s in %.1fs" % (status, secs))
    status, ctype, body, secs = http(SITE + "og.png")
    check("share image answers", status == 200 and ctype.startswith("image/"),
          "status %s, %s" % (status, ctype))

    for key, floor in RESERVES.items():
        try:
            addr = bot.key_address(key)
            bal = balance(addr)
            check("balance %s above reserve" % key, bal is not None and bal >= floor,
                  "%.3f GNOT, floor %.3f" % ((bal or 0) / 1e6, floor / 1e6))
        except SystemExit as e:
            check("balance %s above reserve" % key, False, str(e))

    ok = all(c["ok"] for c in checks)
    if args.json:
        print(json.dumps({"ok": ok, "checks": checks}, indent=2))
    else:
        for c in checks:
            print("%s %-32s %s" % ("PASS" if c["ok"] else "FAIL", c["check"], c["detail"]))
        print("\n%s" % ("all checks passed" if ok else "something needs a human"))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
