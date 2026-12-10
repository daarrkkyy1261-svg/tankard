#!/usr/bin/env python3
"""Capture the live board and activity feed into a static file the app can fall back to.

The app reads onyx-1 directly. If the testnet resets, or the RPC is unreachable,
a visitor gets an error page and the record of what was on the board is gone.
This writes web/public/snapshot.json: the same views the app reads, plus the
block height and the capture time, so the app can show the last known board
under a banner that says it is not live.

It refuses to write a snapshot of an empty board - that is what a reset looks
like - unless --force is passed, so a broken capture cannot overwrite a good one.

Usage:
    ./scripts/snapshot.py             # capture
    ./scripts/snapshot.py --check     # how old is the snapshot on disk
    ./scripts/snapshot.py --force     # capture even when the board is empty
"""

import argparse
import base64
import json
import os
import re
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "public", "snapshot.json")
RPC = os.environ.get("TANKARD_RPC", "https://rpc.onyx.testnets.gno.land:443")
DEPLOYER = "g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq"
REALM = "gno.land/r/%s/tankardv3" % DEPLOYER
MAX_AGE_H = 168  # a snapshot older than a week is history, not a fallback


def rpc(method, params=None, timeout=20):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method,
                       "params": params}).encode()
    req = urllib.request.Request(RPC if "://" in RPC else "http://" + RPC, data=body,
                                 headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def unwrap(raw):
    """qeval answers a typed Go literal, such as ("..." string)."""
    raw = (raw or "").strip()
    m = re.match(r"^\((.*) [A-Za-z0-9_.\[\]]+\)$", raw, re.S)
    if not m:
        return raw
    inner = m.group(1)
    if inner.startswith('"') and inner.endswith('"'):
        try:
            return json.loads(inner)
        except ValueError:
            return inner[1:-1]
    return inner


def qeval(expr, timeout=30):
    body = json.dumps({
        "jsonrpc": "2.0", "id": 1, "method": "abci_query",
        "params": {"path": "vm/qeval", "data": base64.b64encode(expr.encode()).decode()},
    }).encode()
    req = urllib.request.Request(RPC if "://" in RPC else "http://" + RPC, data=body,
                                 headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        resp = json.load(r)
    inner = resp["result"]["response"]["ResponseBase"]
    if inner.get("Error"):
        raise RuntimeError(inner["Error"])
    return unwrap(base64.b64decode(inner["Data"]).decode())


def _find(obj, key):
    """Depth-first search for a key in the node's status answer."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k == key and isinstance(v, (str, int)):
                return v
            hit = _find(v, key)
            if hit is not None:
                return hit
    elif isinstance(obj, list):
        for v in obj:
            hit = _find(v, key)
            if hit is not None:
                return hit
    return None


def block_height():
    try:
        h = _find(rpc("status"), "latest_block_height")
        return int(h) if h is not None else 0
    except Exception:
        return 0


def capture(now=None, details=True):
    """Read the views the app falls back on, and stamp them.

    The board view is deliberately light: it carries no price history and no
    per-bettor stake. Market pages need MarketJSON, so each market is captured
    too, keyed by id, or a fallback market page would render without its chart."""
    board = json.loads(qeval("%s.BoardJSON()" % REALM))
    activity = json.loads(qeval("%s.ActivityJSON()" % REALM)).get("events", [])
    snap = {
        "capturedAt": int(now if now is not None else time.time()),
        "height": block_height(),
        "realm": REALM,
        "board": board,
        "activity": activity,
        "details": {},
    }
    if details:
        for m in board.get("markets") or []:
            mid = m.get("id")
            if not isinstance(mid, int):
                continue
            try:
                snap["details"][str(mid)] = json.loads(
                    qeval('%s.MarketJSON(%d, address(""))' % (REALM, mid)))
            except Exception as exc:  # one unreadable market must not lose the rest
                print("  market %d: %s" % (mid, exc))
    return snap


def validate(snap, now=None):
    """Everything that has to be true before this file may stand in for the chain."""
    problems = []
    if not isinstance(snap, dict):
        return ["snapshot is not an object"]
    if snap.get("realm") != REALM:
        problems.append("realm is %r, expected %r" % (snap.get("realm"), REALM))
    for key in ("capturedAt", "height"):
        if not isinstance(snap.get(key), int) or snap.get(key) < 0:
            problems.append("%s is missing or not a count" % key)
    board = snap.get("board")
    if not isinstance(board, dict):
        problems.append("board is missing")
    else:
        markets = board.get("markets")
        if not isinstance(markets, list) or not markets:
            problems.append("board has no markets")
        else:
            if board.get("count") != len(markets):
                problems.append("count %r does not match %d markets"
                                % (board.get("count"), len(markets)))
            if not all(isinstance(m, dict) and isinstance(m.get("id"), int) for m in markets):
                problems.append("a market is missing its id")
    if not isinstance(snap.get("activity"), list):
        problems.append("activity is not a list")
    details = snap.get("details")
    if not isinstance(details, dict) or not details:
        problems.append("no per-market detail, so a fallback market page would have no chart")
    elif isinstance(board, dict) and isinstance(board.get("markets"), list):
        missing = [str(m.get("id")) for m in board["markets"] if str(m.get("id")) not in details]
        if missing:
            problems.append("no detail for market(s) %s" % ", ".join(missing))
    at = snap.get("capturedAt")
    if isinstance(at, int) and at > (now if now is not None else time.time()) + 300:
        problems.append("capturedAt is in the future")
    return problems


def age_hours(snap, now=None):
    at = snap.get("capturedAt") if isinstance(snap, dict) else None
    if not isinstance(at, int):
        return float("inf")
    return max(0.0, ((now if now is not None else time.time()) - at) / 3600.0)


def summarize(snap):
    board = (snap or {}).get("board") or {}
    markets = board.get("markets") or []
    return "%d markets (%d with detail), %d activity events, block %s" % (
        len(markets), len((snap or {}).get("details") or {}),
        len((snap or {}).get("activity") or []), (snap or {}).get("height") or "?")


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="report the snapshot on disk, write nothing")
    ap.add_argument("--force", action="store_true", help="write even when the board is empty")
    ap.add_argument("--out", default=OUT)
    args = ap.parse_args(argv)

    if args.check:
        if not os.path.exists(args.out):
            print("no snapshot at %s" % os.path.relpath(args.out, ROOT))
            return 1
        with open(args.out, encoding="utf-8") as fh:
            snap = json.load(fh)
        problems = validate(snap)
        print("snapshot %s" % os.path.relpath(args.out, ROOT))
        print("  %s" % summarize(snap))
        print("  %.1f hours old (limit %d)" % (age_hours(snap), MAX_AGE_H))
        for p in problems:
            print("  PROBLEM %s" % p)
        return 0 if not problems else 1

    snap = capture()
    problems = validate(snap)
    if problems and not args.force:
        print("refusing to write a snapshot:")
        for p in problems:
            print("  %s" % p)
        print("(pass --force if this is really the state of the chain)")
        return 1
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(snap, fh, indent=1, sort_keys=True)
        fh.write("\n")
    print("wrote %s" % os.path.relpath(args.out, ROOT))
    print("  %s" % summarize(snap))
    print("  %.1f KB" % (os.path.getsize(args.out) / 1024.0))
    return 0


if __name__ == "__main__":
    sys.exit(main())
