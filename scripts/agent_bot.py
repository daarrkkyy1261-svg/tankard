#!/usr/bin/env python3
"""agent_bot.py - a small, real agent for Tankard on Gno.land onyx-1.

It reads the realm over JSON-RPC and writes with gnokey, so it runs on any
machine with Python 3 and the gno toolchain. No SDK, no backend, no keys in
the repo: the key lives in the local gnokey keybase and its password is piped
in from a file you own.

Commands
  board                      print open markets with odds
  trade  --rule fade|seed    place a bet (see the rules below)
  propose --market N --outcome K --evidence TEXT
                             propose a result with the proposal bond
  claim                      claim every position this key can claim
  portfolio                  print this key's positions and net result

Rules the bot actually implements
  fade   the crowd: when one side is priced at or above --fade bps, bet the
         other side. Stakes are capped at --max-bet and at --pool-pct of the
         market's pool. This is a demo rule, not a claim of edge.
  seed   a market nobody has bet on yet: stake the minimum on outcome 0 so the
         board shows odds. Also a demo rule; the bet is real money on a testnet.

Every write prints the transaction hash. Put --dry-run before the command to see
the plan first: python3 scripts/agent_bot.py --dry-run run

Environment
  TANKARD_PW_FILE   file holding the keybase password (default ~/.tankard_keybase_pw)
  TANKARD_KEY       gnokey key name (default agentbot)
  TANKARD_GAS_FEE   gas fee in ugnot per call (default 300000)
"""

import argparse
import base64
import datetime
import json
import os
import subprocess
import sys
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_core as core

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EVIDENCE_DIR = os.path.join(REPO, "docs", "agent-evidence")
LOG_PATH = os.path.join(REPO, "docs", "agent-log", "decisions.jsonl")
STOP_PATH = os.path.join(REPO, "docs", "agent-STOP")

REALM = "gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3"
RPC = "https://rpc.onyx.testnets.gno.land:443"
CHAIN_ID = "onyx-1"
UGNOT = 1_000_000


def rpc(path, data_b64, timeout=45, attempts=3):
    body = json.dumps({
        "jsonrpc": "2.0", "id": 1, "method": "abci_query",
        "params": {"path": path, "data": data_b64},
    }).encode()
    last = None
    for i in range(attempts):
        try:
            req = urllib.request.Request(RPC, data=body, headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                res = json.load(r)["result"]["response"]["ResponseBase"]
            if res.get("Log"):
                return res["Log"]
            return base64.b64decode(res["Data"]).decode()
        except Exception as e:  # a lagging node is normal on onyx-1
            last = e
            time.sleep(2 * (i + 1))
    raise SystemExit("realm read failed after %d attempts: %s" % (attempts, last))


def qeval(expr):
    return rpc("vm/qeval", base64.b64encode(expr.encode()).decode())


def realm_json(expr):
    """Read a realm JSON view. Nodes differ in how many layers of quoting they
    wrap the result in, so peel them off until real JSON comes out."""
    out = qeval(expr)
    for _ in range(8):
        if not isinstance(out, str):
            return out
        s = out.strip()
        # gnokey renders a returned value as a typed Go literal, e.g.
        # ("{\"a\":1}" string) for a string, so peel the type off as well.
        if s.startswith("(") and s.endswith(" string)"):
            s = s[1:-len(" string)")]
        elif s.startswith("(") and s.endswith(")"):
            s = s[1:-1]
        candidates = [s]
        if '\\"' in s:
            candidates.append(s.replace('\\\\"', '"'))
        if '\\' in s:
            candidates.append(s.replace('\\', ''))
        parsed = None
        for cand in candidates:
            try:
                parsed = json.loads(cand)
                break
            except ValueError:
                continue
        if parsed is None:
            raise SystemExit("realm returned something that is not JSON: %r" % s[:200])
        if isinstance(parsed, str):
            out = parsed
            continue
        return parsed
    raise SystemExit("could not unwrap the realm response")


def board():
    return realm_json(REALM + ".BoardJSON()")


def market(mid, bettor=""):
    return realm_json('%s.MarketJSON(%d, "%s")' % (REALM, mid, bettor))


def activity():
    return realm_json(REALM + ".ActivityJSON()")


def leaderboard(n=10):
    return realm_json("%s.LeaderboardJSON(%d)" % (REALM, n))


def key_address(key):
    out = subprocess.run(["gnokey", "list"], capture_output=True, text=True).stdout
    for line in out.splitlines():
        if " %s (local)" % key in line and "addr: " in line:
            return line.split("addr: ")[1].split()[0]
    raise SystemExit("no local gnokey key named %r; create one with: gnokey add %s" % (key, key))


def key_balance(addr):
    out = subprocess.run(["gnokey", "query", "bank/balances/" + addr, "--remote", RPC],
                         capture_output=True, text=True).stdout
    for line in out.splitlines():
        if "ugnot" in line:
            return int(line.split('"')[1].replace("ugnot", ""))
    raise SystemExit("could not read a balance for %s" % addr)


def today():
    return datetime.datetime.utcnow().strftime("%Y-%m-%d")


def spent_today():
    """Fees and stakes we have already spent today, from our own log."""
    total = 0
    if not os.path.exists(LOG_PATH):
        return 0
    with open(LOG_PATH) as f:
        for line in f:
            try:
                row = json.loads(line)
            except ValueError:
                continue
            if row.get("ts", "").startswith(today()) and row.get("executed"):
                total += row.get("cost", 0)
    return total


def log_decision(row):
    os.makedirs(os.path.dirname(LOG_PATH), exist_ok=True)
    with open(LOG_PATH, "a") as f:
        f.write(json.dumps(row, sort_keys=True) + "\n")


def call(key, func, args, send_ugnot=0, gas_wanted=30_000_000, dry_run=False):
    pw_file = os.environ.get("TANKARD_PW_FILE", os.path.expanduser("~/.tankard_keybase_pw"))
    cmd = ["gnokey", "maketx", "call", "-insecure-password-stdin",
           "-pkgpath", REALM, "-func", func]
    for a in args:
        cmd += ["-args", str(a)]
    if send_ugnot:
        cmd += ["-send", "%dugnot" % send_ugnot]
    gas_fee = os.environ.get("TANKARD_GAS_FEE", "300000") + "ugnot"
    cmd += ["-gas-fee", gas_fee, "-gas-wanted", str(gas_wanted),
            "-chainid", CHAIN_ID, "-remote", RPC, "-broadcast", key]
    printable = " ".join(cmd[:2] + ["call", "-pkgpath", REALM, "-func", func] +
                         sum([["-args", str(a)] for a in args], []) +
                         (["-send", "%dugnot" % send_ugnot] if send_ugnot else []))
    if dry_run:
        print("  dry-run: " + printable)
        return None
    with open(pw_file) as f:
        pw = f.read().strip()
    res = subprocess.run(cmd, input=pw + "\n", capture_output=True, text=True, timeout=120)
    out = (res.stdout or "") + (res.stderr or "")
    for line in out.splitlines():
        if line.startswith("OK!") or "hash:" in line.lower() or line.startswith("Error"):
            print("  " + line.strip())
    if "OK!" not in out:
        raise SystemExit("call %s failed: %s" % (func, out.strip()[-400:]))
    return out


def fmt_gnot(ugnot):
    return "%.3f GNOT" % (ugnot / UGNOT)


def onchain_note(ev):
    """What goes on chain with a proposal or a dispute: our reasoning, plus the
    first source, trimmed to the realm's 280 character note limit."""
    if not ev or ev.get("error"):
        return "checked the sources listed in the market"
    text = ev.get("rationale", "").strip()
    src = (ev.get("sources") or [""])[0]
    if src:
        text = "%s (source: %s)" % (text, src)
    return text[:277] + "..." if len(text) > 280 else text


def cmd_run(args):
    if os.path.exists(STOP_PATH):
        print("kill switch present at %s, doing nothing" % STOP_PATH)
        return
    addr = key_address(args.key)
    bankroll = key_balance(addr)
    b = board()
    markets = [market(m["id"], addr) for m in b["markets"]]
    ev = core.load_evidence(EVIDENCE_DIR)
    left = max(0, core.DAILY_CAP - spent_today())
    exp = core.open_exposure(markets)
    decisions = core.decide(markets, ev, int(time.time()), bankroll, left, core.BOND_BUDGET,
                            exposure=exp)

    print("%s holds %.3f GNOT, daily budget left %.3f GNOT, %d evidence files, %.3f GNOT at risk in %d markets"
          % (addr, bankroll / 1e6, left / 1e6,
             len([e for e in ev.values() if not e.get("error")]),
             exp["total"] / 1e6, len(exp["by_market"])))
    acts = 0
    for d in decisions:
        tag = d["kind"].upper()
        line = "%-8s market %-3d %-9s %s" % (tag, d["market"], ("%.3f GNOT" % (d["amount"] / 1e6)) if d["amount"] else "", d["reason"])
        if d["kind"] == "skip":
            print(line)
            continue
        acts += 1
        print(line)
        if args.dry_run:
            continue
        out = ""
        cost = d["amount"] + core.TX_COST
        if d["kind"] == "bet":
            out = call(args.key, "Bet", [d["market"], d["outcome"]], send_ugnot=d["amount"]) or ""
        elif d["kind"] == "claim":
            out = call(args.key, "Claim", [d["market"]]) or ""
            cost = core.TX_COST
        elif d["kind"] in ("propose", "dispute"):
            note = args.evidence_note or onchain_note(ev.get(d["market"]))
            out = call(args.key, "Propose" if d["kind"] == "propose" else "Dispute",
                       [d["market"], d["outcome"], note], send_ugnot=d["amount"]) or ""
        tx = ""
        for l in out.splitlines():
            if "TX HASH" in l:
                tx = l.split("TX HASH:")[-1].strip()
        log_decision({"ts": datetime.datetime.utcnow().isoformat(timespec="seconds") + "Z",
                      "key": args.key, "action": d["kind"], "market": d["market"],
                      "outcome": d["outcome"], "amount": d["amount"], "cost": cost,
                      "reason": d["reason"], "tx": tx, "executed": True})
    if not args.dry_run:
        print("\n%d action(s) executed, log at %s" % (acts, LOG_PATH))


def cmd_explain(args):
    addr = key_address(args.key)
    m = market(args.market, addr)
    if "error" in m:
        raise SystemExit("no such market")
    ev = core.load_evidence(EVIDENCE_DIR).get(args.market)
    probs = core.implied_probs(m)
    print("market %d: %s" % (m["id"], m["question"]))
    print("phase %s, accepting bets %s, pool %.3f GNOT, closes %s"
          % (m["phase"], m["acceptingBets"], m["totalPool"] / 1e6,
             datetime.datetime.utcfromtimestamp(m["closeTime"]).strftime("%Y-%m-%d %H:%M UTC")))
    for i, o in enumerate(m["outcomes"]):
        print("  %-6s %6.2f%% implied, %s per GNOT, pool %.3f GNOT%s"
              % (o["name"], probs[i] * 100, o["multiplier"], o["pool"] / 1e6,
                 ", our stake %.3f" % (o["myStake"] / 1e6) if o.get("myStake") else ""))
    if not ev:
        print("\nno evidence file: the agent will skip this market")
        return
    if ev.get("error"):
        print("\nevidence rejected: %s" % ev["error"])
        return
    e = core.edge(ev["belief"], probs[ev["outcome"]])
    print("\nbelief %.2f on %s, implied %.2f, edge %+.2f" % (ev["belief"], m["outcomes"][ev["outcome"]]["name"], probs[ev["outcome"]], e))
    stake, why = core.size_bet(ev["belief"], m, ev["outcome"], key_balance(addr))
    print("sizing: %s%s" % (("%.3f GNOT, " % (stake / 1e6)) if stake else "", why))
    print("rationale: %s" % ev["rationale"])
    for src in ev["sources"]:
        print("  source: %s" % src)
    if ev.get("resolution"):
        print("resolution verdict: %d (%s)" % (ev["resolution"]["verdict"], ev["resolution"].get("source", "")))


def cmd_board(args):
    b = board()
    now = int(time.time())
    print("realm %s" % REALM)
    print("%-3s %-8s %-9s %s" % ("id", "status", "pool", "question"))
    for m in b["markets"]:
        odds = " / ".join("%s %d%%" % (o["name"], o["probBps"] // 100) for o in m["outcomes"])
        left = m["closeTime"] - now
        tail = "closes in %dd %dh" % (left // 86400, (left % 86400) // 3600) if left > 0 else "closed"
        print("%-3d %-8s %-9s %s" % (m["id"], "open" if m["acceptingBets"] else m["status"],
                                     fmt_gnot(m["totalPool"]), m["question"][:64]))
        print("      %s  |  %s  |  bettors %d" % (odds, tail, m["bettors"]))
    print("\ntreasury %s, %d markets, %d forecasters" % (fmt_gnot(b["treasury"]), b["count"], b["bettors"]))


def plan_bets(args):
    """Returns a list of (market, outcome, stake, reason) the rule wants to place."""
    b = board()
    now = int(time.time())
    picks = []
    for m in b["markets"]:
        if not m["acceptingBets"]:
            continue
        if m["closeTime"] - now < args.min_seconds_left:
            continue
        pools = [o["pool"] for o in m["outcomes"]]
        probs = [o["probBps"] for o in m["outcomes"]]
        if args.rule == "seed":
            if m["totalPool"] != 0:
                continue
            for i in range(len(m["outcomes"])):
                picks.append((m, i, max(m["minBet"], args.min_bet),
                              "no bets yet, seeding every side so the board shows real odds"))
        else:  # fade
            if m["totalPool"] < args.min_pot:
                continue
            top = max(range(len(probs)), key=lambda i: probs[i])
            if probs[top] < args.fade:
                continue
            under = [i for i in range(len(probs)) if i != top and probs[i] > 0] or \
                    [i for i in range(len(probs)) if i != top]
            if not under:
                continue
            pick = min(under, key=lambda i: pools[i])
            stake = min(args.max_bet, max(m["minBet"], m["totalPool"] * args.pool_pct // 100))
            picks.append((m, pick, stake, "outcome %d is priced at %d%% against a %d%% favourite"
                          % (pick, probs[pick] // 100, probs[top] // 100)))
    return picks[: args.max_bets]


def cmd_trade(args):
    addr = key_address(args.key)
    picks = plan_bets(args)
    print("key %s (%s), rule %s, %d bet(s) planned" % (args.key, addr, args.rule, len(picks)))
    for m, outcome, stake, reason in picks:
        print("\nmarket %d: %s" % (m["id"], m["question"]))
        print("  bet %s on %s (%s)" % (fmt_gnot(stake), m["outcomes"][outcome]["name"], reason))
        call(args.key, "Bet", [m["id"], outcome], send_ugnot=stake, dry_run=args.dry_run)
    if not picks:
        print("nothing to do under this rule right now")


def cmd_bet(args):
    addr = key_address(args.key)
    m = market(args.market, addr)
    if "error" in m:
        raise SystemExit("no such market")
    if args.outcome < 0 or args.outcome >= len(m["outcomes"]):
        raise SystemExit("market %d has %d outcomes" % (m["id"], len(m["outcomes"])))
    print("market %d: %s" % (m["id"], m["question"]))
    print("  bet %s on %s (phase %s, accepting bets %s)"
          % (fmt_gnot(args.stake), m["outcomes"][args.outcome]["name"], m["phase"], m["acceptingBets"]))
    call(args.key, "Bet", [args.market, args.outcome], send_ugnot=args.stake, dry_run=args.dry_run)


def cmd_propose(args):
    addr = key_address(args.key)
    m = market(args.market)
    if "error" in m:
        raise SystemExit("no such market")
    print("market %d: %s" % (m["id"], m["question"]))
    print("  current phase %s, claims %d" % (m["phase"], len(m["claims"])))
    print("  proposing %s with %s bond" % (m["outcomes"][args.outcome]["name"], fmt_gnot(1_000_000)))
    call(args.key, "Propose", [args.market, args.outcome, args.evidence],
         send_ugnot=1_000_000, dry_run=args.dry_run)
    print("  anyone can now dispute this inside the challenge window; that is the point of the bond")


def cmd_claim(args):
    addr = key_address(args.key)
    b = board()
    n = 0
    for summary in b["markets"]:
        m = market(summary["id"], addr)
        amount = m.get("claimable", 0)
        if m.get("claimed"):
            continue
        if amount and amount > 0:
            print("market %d: claim %s" % (m["id"], fmt_gnot(amount)))
            call(args.key, "Claim", [m["id"]], dry_run=args.dry_run)
            n += 1
    if not n:
        print("nothing to claim for %s" % addr)


def cmd_portfolio(args):
    addr = key_address(args.key)
    prof = realm_json('%s.ProfileJSON("%s")' % (REALM, addr))
    p = prof["profile"]
    hit = "%d%%" % p["hitRate"] if p["hitRate"] >= 0 else "no settled markets yet"
    print("%s: %d markets, staked %s, net %s, %d won, %d lost, hit rate %s"
          % (addr, p["markets"], fmt_gnot(p["staked"]), fmt_gnot(p["net"]),
             p["won"], p["lost"], hit))
    for mid in prof["marketIds"]:
        m = market(mid, addr)
        mine = ", ".join("%s %s" % (o["name"], fmt_gnot(o["myStake"])) for o in m["outcomes"] if o["myStake"])
        print("  %-3d %-9s %s | %s" % (m["id"], m["phase"], mine or "no stake", m["question"][:56]))


def main():
    ap = argparse.ArgumentParser(description="agent bot for Tankard on Gno.land onyx-1")
    ap.add_argument("--key", default=os.environ.get("TANKARD_KEY", "agentbot"))
    ap.add_argument("--dry-run", action="store_true",
                    help="print the plan and the transactions without sending anything")
    ap.add_argument("--json", action="store_true", help="print raw realm JSON where a command reads")
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("board").set_defaults(fn=cmd_board)
    r = sub.add_parser("run")
    r.add_argument("--evidence-note", default="",
                   help="note stored with a proposal or dispute")
    r.set_defaults(fn=cmd_run)
    x = sub.add_parser("explain")
    x.add_argument("--market", type=int, required=True)
    x.set_defaults(fn=cmd_explain)

    t = sub.add_parser("trade")
    t.add_argument("--rule", choices=["fade", "seed"], default="fade")
    t.add_argument("--max-bet", type=int, default=2_000_000, help="cap per bet in ugnot")
    t.add_argument("--max-bets", type=int, default=1)
    t.add_argument("--fade", type=int, default=9000, help="favourite prob in bps that triggers a fade")
    t.add_argument("--pool-pct", type=int, default=5, help="max share of the pool per bet")
    t.add_argument("--min-pot", type=int, default=1_000_000)
    t.add_argument("--min-bet", type=int, default=100_000)
    t.add_argument("--min-seconds-left", type=int, default=600)
    t.set_defaults(fn=cmd_trade)

    b = sub.add_parser("bet")
    b.add_argument("--market", type=int, required=True)
    b.add_argument("--outcome", type=int, required=True)
    b.add_argument("--stake", type=int, required=True, help="ugnot to stake")
    b.set_defaults(fn=cmd_bet)

    p = sub.add_parser("propose")
    p.add_argument("--market", type=int, required=True)
    p.add_argument("--outcome", type=int, required=True)
    p.add_argument("--evidence", required=True)
    p.set_defaults(fn=cmd_propose)

    sub.add_parser("claim").set_defaults(fn=cmd_claim)
    sub.add_parser("portfolio").set_defaults(fn=cmd_portfolio)

    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
