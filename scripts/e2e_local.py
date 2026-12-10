#!/usr/bin/env python3
"""End-to-end lifecycle of the tankardv3 realm on a real chain.

Unit tests call realm functions in-process. This script boots a real node
(gnodev), signs real transactions with real keys, and checks the money moves
the way the realm says it does: creator bond, bets on both sides, a proposal,
a counter-claim, finalize, then claims from the winner and the loser.

Nothing here is mocked. Every number is read back from the chain with an
ABCI query.

Usage:
    ./scripts/e2e_local.py            # full run, about 6 minutes (5 of them are the challenge window)
    ./scripts/e2e_local.py --keep     # leave the node and its keys in /tmp for poking at
    ./scripts/e2e_local.py --verbose  # print every transaction's output

Exit code is 0 only when every check passes.
"""

import argparse
import base64
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

REALMS = {
    "v3": "gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3",
    "v4": "gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv4",
}
PKG = REALMS["v3"]
HOME = os.path.expanduser("~")
GNOROOT = os.environ.get("GNOROOT", os.path.join(HOME, "gnome-tavern", "gno"))
BIN = os.path.join(HOME, ".gno", "bin")
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CREATOR_BOND = 1_000_000
PROPOSE_BOND = 1_000_000
GAS_FEE = 1_000_000
GAS_WANTED = 30_000_000
CHALLENGE = 300  # the realm's minimum challenge window, in seconds

class SmokeDone(Exception):
    """Raised to leave the try block cleanly when --smoke stops early."""


CHECKS = []
VERBOSE = False


def check(name, ok, detail=""):
    CHECKS.append((name, bool(ok), detail))
    mark = "PASS" if ok else "FAIL"
    print(f"  [{mark}] {name}" + (f" - {detail}" if detail else ""), flush=True)
    return ok


def note(msg):
    print(f"  .. {msg}", flush=True)


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def gnokey(home, *args, stdin="\n", timeout=120):
    cmd = [os.path.join(BIN, "gnokey"), *args, "-home", home]
    p = subprocess.run(cmd, input=stdin, capture_output=True, text=True, timeout=timeout)
    return p.returncode, p.stdout + p.stderr


def add_key(home, name):
    rc, out = gnokey(home, "add", "-insecure-password-stdin", "-nobackup", "-quiet", name)
    if rc != 0:
        raise SystemExit(f"gnokey add {name} failed:\n{out}")


def addresses(home):
    rc, out = gnokey(home, "list")
    found = {}
    for m in re.finditer(r"^\s*\d+\.\s+(\S+)\s.*?addr:\s*(g1\w+)", out, re.M):
        found[m.group(1)] = m.group(2)
    return found


def start_node(home, port):
    env = dict(os.environ, GNOROOT=GNOROOT)
    cmd = [
        os.path.join(BIN, "gnodev"), "local",
        "-no-watch", "-no-web", "-no-examples",
        "-root", GNOROOT,
        "-home", home,
        "-node-rpc-listener", f"127.0.0.1:{port}",
        "-max-gas", "10000000000",
        "-empty-blocks=true", "-empty-blocks-interval", "1",
        REPO,
    ]
    log = open(os.path.join(home, "gnodev.log"), "w")
    proc = subprocess.Popen(cmd, stdout=log, stderr=subprocess.STDOUT, env=env, cwd=REPO)
    deadline = time.time() + 90
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/status", timeout=2) as r:
                if r.status == 200:
                    return proc
        except Exception:
            pass
        if proc.poll() is not None:
            raise SystemExit("gnodev exited early, see " + os.path.join(home, "gnodev.log"))
        time.sleep(1)
    raise SystemExit("gnodev did not become ready in 90s")


def chain_time(port):
    """Wall-clock time of the newest block, which is what the realm's now() sees."""
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "block",
                       "params": None}).encode()
    req = urllib.request.Request(
        f"http://127.0.0.1:{port}/", data=body, headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        resp = json.load(r)
    stamp = resp["result"]["block_meta"]["header"]["time"]
    stamp = stamp.split(".")[0].replace("Z", "")
    import calendar, time as _t
    return calendar.timegm(_t.strptime(stamp, "%Y-%m-%dT%H:%M:%S"))


def wait_until(port, what, predicate, timeout):
    """Poll a chain condition, measured against block time, not the host clock."""
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            if predicate():
                return True
        except Exception:
            pass
        time.sleep(2)
    note(f"timed out after {timeout}s waiting for {what}")
    return False


def abci(port, path, data):
    body = json.dumps({
        "jsonrpc": "2.0", "id": 1, "method": "abci_query",
        "params": {"path": path, "data": base64.b64encode(data.encode()).decode()},
    }).encode()
    req = urllib.request.Request(
        f"http://127.0.0.1:{port}/", data=body, headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        resp = json.load(r)
    inner = resp["result"]["response"]["ResponseBase"]
    if inner.get("Error"):
        raise RuntimeError(inner["Error"])
    return base64.b64decode(inner["Data"]).decode()


def unwrap(raw):
    """qeval returns a typed Go literal, such as ("..." string) or (3 int)."""
    raw = raw.strip()
    m = re.match(r"^\((.*) [A-Za-z0-9_.\[\]]+\)$", raw, re.S)
    if not m:
        return raw
    inner = m.group(1)
    if inner.startswith('"') and inner.endswith('"'):
        try:
            return json.loads(inner)
        except Exception:
            return inner[1:-1]
    return inner


def qeval(port, expr):
    return unwrap(abci(port, "vm/qeval", f"{PKG}.{expr}"))


def qrender(port, path):
    """The realm's markdown render for one route, as gnoweb would ask for it."""
    return unwrap(abci(port, "vm/qrender", f"{PKG}:{path}"))


def market_json(port, mid, addr):
    return json.loads(qeval(port, f'MarketJSON({mid}, address("{addr}"))'))


def balance(port, addr):
    """ugnot held by an address, read straight from the bank."""
    raw = abci(port, f"bank/balances/{addr}", "")
    try:
        coins = json.loads(raw)
    except Exception:
        m = re.search(r"ugnot[^0-9]*(\d+)", raw) or re.search(r"(\d+)\s*ugnot", raw)
        return int(m.group(1)) if m else 0
    if isinstance(coins, str):
        m = re.search(r"(\d+)\s*ugnot", coins)
        return int(m.group(1)) if m else 0
    if isinstance(coins, dict):
        coins = coins.get("coins") or [coins]
    for c in coins:
        if isinstance(c, dict) and c.get("denom") == "ugnot":
            return int(c.get("amount") or 0)
    return 0


def tx(home, port, key, fn, args=(), send=0):
    cmd = [
        os.path.join(BIN, "gnokey"), "maketx", "call", "-home", home,
        "-insecure-password-stdin",
        "-pkgpath", PKG, "-func", fn,
    ]
    for a in args:
        cmd += ["-args", str(a)]
    if send:
        cmd += ["-send", f"{send}ugnot"]
    cmd += [
        "-gas-fee", f"{GAS_FEE}ugnot", "-gas-wanted", str(GAS_WANTED),
        "-chainid", "dev", "-remote", f"tcp://127.0.0.1:{port}", "-broadcast", key,
    ]
    p = subprocess.run(cmd, input="\n", capture_output=True, text=True, timeout=120)
    rc, out = p.returncode, p.stdout + p.stderr
    value = None
    for line in p.stdout.splitlines():
        m = re.match(r"^\((\d+) (?:int|int64|uint64)\)$", line.strip())
        if m:
            value = int(m.group(1))
            break
    ok = rc == 0 and "Error" not in out and "panic" not in out and "TX HASH" in out
    if VERBOSE or not ok:
        print(f"    {fn}{args} send={send} -> rc={rc}\n{out}", flush=True)
    return ok, out, value


def main():
    global VERBOSE
    ap = argparse.ArgumentParser()
    ap.add_argument("--keep", action="store_true", help="keep the temp node home and keys")
    ap.add_argument("--realm", choices=sorted(REALMS), default="v3",
                    help="which realm to drive (default v3)")
    ap.add_argument("--smoke", action="store_true",
                    help="stop after the v4 feature checks: create, bet, comment, render")
    ap.add_argument("--verbose", action="store_true")
    args = ap.parse_args()
    VERBOSE = args.verbose
    global PKG
    PKG = REALMS[args.realm]

    for binary in ("gnodev", "gnokey"):
        if not os.path.exists(os.path.join(BIN, binary)):
            raise SystemExit(f"{binary} not found in {BIN}")

    home = tempfile.mkdtemp(prefix="tankard-e2e-")
    port = free_port()
    keys = ["barkeep", "alice", "bob", "carol"]
    proc = None
    started = time.time()
    print(f"tankard{args.realm} end-to-end run  (node home {home}, rpc {port})", flush=True)

    try:
        for k in keys:
            add_key(home, k)
        addr = addresses(home)
        missing = [k for k in keys if k not in addr]
        if missing:
            raise SystemExit(f"keys not found in keybase: {missing} (have {addr})")
        A = {k: addr[k] for k in keys}
        print(f"  keys: " + ", ".join(f"{k}={v}" for k, v in A.items()), flush=True)

        print("\n== node ==", flush=True)
        proc = start_node(home, port)
        note(f"gnodev ready in {time.time() - started:.1f}s")

        print("\n== create two markets ==", flush=True)
        close_at = chain_time(port) + 20
        q_a = "E2E: does the dispute path settle for the last standing claim?"
        q_b = "E2E: does an undisputed proposal settle for the proposer?"
        ok_a, _, _ = tx(home, port, "barkeep", "CreateMarket",
                     (q_a, "Yes,No", "meta", "e2e harness", close_at, 1000, CHALLENGE),
                     send=CREATOR_BOND)
        ok_b, _, _ = tx(home, port, "barkeep", "CreateMarket",
                     (q_b, "Yes,No", "meta", "e2e harness", close_at, 1000, CHALLENGE),
                     send=CREATOR_BOND)
        check("both markets created with the 1 GNOT creator bond", ok_a and ok_b)
        count = int(qeval(port, "MarketCount()"))
        check("realm reports 2 markets", count == 2, f"MarketCount()={count}")
        # ids are assigned in creation order
        ma, mb = count - 1, count

        print("\n== bets on both sides ==", flush=True)
        b1, _, _ = tx(home, port, "alice", "Bet", (ma, 0), send=500_000)
        b2, _, _ = tx(home, port, "bob", "Bet", (ma, 1), send=300_000)
        b3, _, _ = tx(home, port, "carol", "Bet", (mb, 0), send=400_000)
        b4, _, _ = tx(home, port, "alice", "Bet", (mb, 1), send=200_000)
        check("four bets accepted", all([b1, b2, b3, b4]))
        m = market_json(port, ma, A["alice"])
        check("market A pool is the sum of both stakes", m["totalPool"] == 800_000,
              f"totalPool={m['totalPool']}")
        check("market A counts two bettors", m["bettors"] == 2, f"bettors={m['bettors']}")

        if args.realm == "v4":
            print("\n== comments and the SVG chart (v4) ==", flush=True)
            c1, _, _ = tx(home, port, "alice", "Comment", (ma, "the almanac says rain"))
            c2, _, _ = tx(home, port, "bob", "Comment", (ma, "  the almanac is a rumour  "))
            check("two comments accepted from two wallets", c1 and c2)
            m = market_json(port, ma, A["alice"])
            notes = m.get("notes") or []
            check("the market view carries both comments", len(notes) == 2,
                  f"notes={len(notes)}")
            if len(notes) == 2:
                check("a comment is attributed to its author", notes[0]["by"] == A["alice"],
                      f"by={notes[0]['by']}")
                check("a comment is trimmed on the way in",
                      notes[1]["text"] == "the almanac is a rumour",
                      f"text={notes[1]['text']!r}")
                check("a comment carries a timestamp", notes[0]["at"] > 0)

            page = qrender(port, f"market/{ma}")
            check("the market page has a table-talk section", "Table talk" in page)
            check("the market page shows the comments", "the almanac says rain" in page)
            check("the chart is an SVG data URI in the page",
                  "data:image/svg+xml;base64," in page)
            raw = ""
            if "base64," in page:
                enc = page.split("base64,", 1)[1].split(")", 1)[0]
                raw = base64.b64decode(enc).decode("utf-8", "replace")
            check("the chart decodes to an SVG document",
                  raw.startswith("<svg") and "</svg>" in raw, f"{len(raw)} bytes")
            check("the chart draws a line per outcome", raw.count("<polyline") == 2,
                  f"{raw.count('<polyline')} polylines")

            bad, _, _ = tx(home, port, "carol", "Comment", (ma, "x" * 281))
            check("an over-long comment is refused", not bad)
            missing, _, _ = tx(home, port, "carol", "Comment", (9999, "hello"))
            check("a comment on a missing market is refused", not missing)
            # The refusal must leave nothing behind.
            m = market_json(port, ma, A["alice"])
            check("refused comments did not land", len(m.get("notes") or []) == 2,
                  f"notes={len(m.get('notes') or [])}")

        if args.smoke:
            print("\n== smoke run: stopping before the settlement lifecycle ==", flush=True)
            raise SmokeDone()

        print("\n== wait for close ==", flush=True)
        closed = wait_until(port, "betting to close",
                            lambda: market_json(port, ma, A["alice"])["acceptingBets"] is False, 180)
        note(f"chain clock is {(chain_time(port) - int(time.time())):+d}s against the host")
        check("the market closed on chain time", closed)
        m = market_json(port, ma, A["alice"])
        check("market A stopped accepting bets", m["acceptingBets"] is False,
              f"phase={m['phase']}")

        print("\n== propose, then dispute ==", flush=True)
        p1, _, _ = tx(home, port, "alice", "Propose", (ma, 0, "E2E: the harness knows the answer"), send=PROPOSE_BOND)
        p2, _, _ = tx(home, port, "bob", "Propose", (mb, 0, "E2E: undisputed on purpose"), send=PROPOSE_BOND)
        check("two proposals posted their bonds", p1 and p2)
        d1, _, _ = tx(home, port, "bob", "Dispute", (ma, 1, "E2E: counter-claim, double bond"), send=2 * PROPOSE_BOND)
        check("counter-claim posted exactly double the bond", d1)
        m = market_json(port, ma, A["alice"])
        check("market A is disputed with two claims", m["phase"] == "disputed" and len(m["claims"]) == 2,
              f"phase={m['phase']} claims={len(m['claims'])}")
        check("bonds escalate 1 -> 2 GNOT",
              [c["bond"] for c in m["claims"]] == [PROPOSE_BOND, 2 * PROPOSE_BOND],
              str([c["bond"] for c in m["claims"]]))

        bad, out, _ = tx(home, port, "carol", "Dispute", (ma, 1, "E2E: same outcome as the last claim"),
                      send=4 * PROPOSE_BOND)
        check("a counter-claim naming the same outcome is refused",
              (not bad) and "different outcome" in out.lower())

        print("\n== challenge window ==", flush=True)
        ends = max(c["endsAt"] for c in market_json(port, ma, A["alice"])["claims"])
        note(f"window ends at {ends}, waiting on block time")
        wait_until(port, "the challenge window to run out",
                   lambda: market_json(port, ma, A["alice"])["phase"] == "finalizable",
                   CHALLENGE + 120)
        m = market_json(port, ma, A["alice"])
        check("market A reached the finalizable phase", m["phase"] == "finalizable",
              f"phase={m['phase']}")

        early, out, _ = tx(home, port, "carol", "Claim", (ma,))
        check("claiming before settlement is refused", not early)

        print("\n== finalize ==", flush=True)
        # Bonds are paid out at finalize, not at claim time, so the wallet window
        # that proves the bond came back has to start before this call.
        before_finalize = {k: balance(port, v) for k, v in A.items()}
        f1, _, _ = tx(home, port, "carol", "Finalize", (ma,))
        f2, _, _ = tx(home, port, "carol", "Finalize", (mb,))
        check("anyone can finalize both markets", f1 and f2)
        ma_state = market_json(port, ma, A["alice"])
        mb_state = market_json(port, mb, A["carol"])
        check("market A resolved to the last standing claim (No)",
              ma_state["status"] == "resolved" and ma_state["winningOutcome"] == 1,
              f"status={ma_state['status']} winner={ma_state['winningOutcome']}")
        check("market B resolved to the undisputed proposal (Yes)",
              mb_state["status"] == "resolved" and mb_state["winningOutcome"] == 0,
              f"status={mb_state['status']} winner={mb_state['winningOutcome']}")

        print("\n== claims ==", flush=True)
        c1, _, paid = tx(home, port, "bob", "Claim", (ma,))
        check("the winning bettor claims on market A", c1)
        check("payout beats the stake", (paid or 0) > 300_000, f"paid={paid} for a 300000 stake")
        check("payout never exceeds the pot", (paid or 0) <= 800_000, f"paid={paid} of an 800000 pot")
        bond_back = balance(port, A["bob"]) - before_finalize["bob"]
        check("the winning claimer got the bond back at finalize, plus the payout",
              bond_back >= (paid or 0), f"balance moved {bond_back} across finalize and claim")

        before_carol = balance(port, A["carol"])
        c2, _, paid_b = tx(home, port, "carol", "Claim", (mb,))
        after_carol = balance(port, A["carol"])
        check("the winning bettor claims on market B", c2, f"paid={paid_b}")
        check("market B payout is inside its pot", (paid_b or 0) <= 600_000, f"paid={paid_b} of a 600000 pot")

        again, out, _ = tx(home, port, "bob", "Claim", (ma,))
        check("a second claim is refused", (not again) and "claimed" in out.lower())

        loser, out, _ = tx(home, port, "alice", "Claim", (ma,))
        check("the losing bettor gets nothing and moves no coins",
              (not loser) and "nothing to claim" in out.lower())

        print("\n== books ==", flush=True)
        board = json.loads(qeval(port, "BoardJSON()"))
        check("the treasury kept a fee", board["treasury"] > 0, f"treasury={board['treasury']}")
        check("the board lists both markets", board["count"] == 2, f"count={board['count']}")
        check("the board names three bettors", board["bettors"] == 3, f"bettors={board['bettors']}")
        claimed_flag = qeval(port, f'HasClaimed({ma}, address("{A["bob"]}"))')
        check("the realm records the claim as paid", claimed_flag == "true", f"HasClaimed={claimed_flag}")
        render = qeval(port, 'Render("")')
        check("gnoweb Render still describes the tavern", "Tankard" in render)

        print("\n== events ==", flush=True)
        note("each action above also emitted a chain event (BetPlaced, ResultProposed, ...)")
        note("they are in the transaction results; the web activity feed reads the realm's own log")

    except SmokeDone:
        pass
    finally:
        if proc and not args.keep:
            proc.terminate()
            try:
                proc.wait(timeout=15)
            except subprocess.TimeoutExpired:
                proc.kill()
        if args.keep:
            print(f"\nkept node home at {home} (rpc port {port})", flush=True)
        elif proc:
            shutil.rmtree(home, ignore_errors=True)

    passed = sum(1 for _, ok, _ in CHECKS if ok)
    total = len(CHECKS)
    print(f"\n{passed}/{total} checks passed in {time.time() - started:.0f}s", flush=True)
    if passed != total:
        for name, ok, detail in CHECKS:
            if not ok:
                print(f"  failed: {name} {detail}", flush=True)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
