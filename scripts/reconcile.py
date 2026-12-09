#!/usr/bin/env python3
"""Reconcile the tankardv3 realm's bank balance against what it owes.

A judge should be able to ask one question of a prediction market: does the
realm hold exactly the money it says it holds? This script answers it from the
realm's own views, with no reimplementation of the payout math:

    realm balance  ==  treasury
                     + open markets (pot + creator bond + claim bonds)
                     + unclaimed payouts on settled markets
                     + unclaimed refunds on void markets
                     + rounding dust

Every term except the dust is read straight from the realm. The dust is the
integer-division remainder the parimutuel split leaves behind (under one ugnot
per winning position), which the realm keeps and does not book; the script
allows for it and prints the exact amount it had to allow.

Exit code 0 means the books balance. Anything else is a real accounting
problem and the output says where.

Usage:
    ./scripts/reconcile.py            # human readable
    ./scripts/reconcile.py --json     # for scripts and health checks
"""

import argparse
import base64
import json
import os
import re
import sys
import urllib.request

RPC = os.environ.get("TANKARD_RPC", "https://rpc.onyx.testnets.gno.land:443")
PKG = "gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3"
# A realm's account address is derived from its package path, so this is the
# same address on every chain that carries the same path.
REALM = "g1rl47znyl084tzhdthjjmmszel2pmeufjm0277d"
CREATOR_BOND = 1_000_000
ZERO = "g1000000000000000000000000000000000000000"


def abci(path, data, tries=4):
    body = json.dumps({
        "jsonrpc": "2.0", "id": 1, "method": "abci_query",
        "params": {"path": path, "data": base64.b64encode(data.encode()).decode()},
    }).encode()
    req = urllib.request.Request(RPC, data=body, headers={"content-type": "application/json"})
    last = None
    for _ in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                resp = json.load(r)
            inner = resp["result"]["response"]["ResponseBase"]
            if inner.get("Error"):
                raise RuntimeError(str(inner["Error"])[:300])
            return base64.b64decode(inner["Data"]).decode() if inner.get("Data") else ""
        except Exception as e:  # the testnet RPC is load balanced and can lag
            last = e
    raise RuntimeError(f"query failed after {tries} tries: {last}")


def unwrap(raw):
    raw = raw.strip()
    m = re.match(r"^\((.*) [A-Za-z0-9_.\[\]]+\)$", raw, re.S)
    if not m:
        return raw
    inner = m.group(1)
    if inner.startswith('"') and inner.endswith('"'):
        try:
            return json.loads(inner)
        except Exception:
            return inner[1:-1].replace('\\"', '"')
    return inner


def qeval(expr):
    return unwrap(abci("vm/qeval", f"{PKG}.{expr}"))


def balance(addr):
    raw = abci(f"bank/balances/{addr}", "")
    m = re.search(r"(\d+)\s*ugnot", raw)
    return int(m.group(1)) if m else 0


def market(mid, addr=ZERO):
    return json.loads(qeval(f'MarketJSON({mid}, address("{addr}"))'))


def main():
    global RPC
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--realm", default=REALM, help="realm account address")
    ap.add_argument("--rpc", default=RPC)
    args = ap.parse_args()
    RPC = args.rpc

    board = json.loads(qeval("BoardJSON()"))
    holders = json.loads(qeval("LeaderboardJSON(0)"))["leaders"]
    addrs = [p["address"] for p in holders]
    actual = balance(args.realm)

    expected = board["treasury"]
    rows = []
    dust = 0

    for m in sorted(board["markets"], key=lambda x: x["id"]):
        mid = m["id"]
        state = market(mid)
        if state["status"] == "open":
            bonds = sum(c["bond"] for c in state["claims"])
            held = state["totalPool"] + CREATOR_BOND + bonds
            expected += held
            rows.append({"id": mid, "status": "open", "pool": state["totalPool"],
                         "bonds": bonds, "unclaimed": 0, "held": held})
            continue

        unclaimed = 0
        for a in addrs:
            mj = market(mid, a)
            if mj["claimed"]:
                continue
            unclaimed += mj.get("claimable", 0)
        expected += unclaimed
        # Whatever the realm still holds for a settled market beyond the
        # unclaimed payouts is the parimutuel split's rounding dust.
        if state["status"] == "resolved" and state["totalPool"] > 0:
            rows.append({"id": mid, "status": state["status"], "pool": state["totalPool"],
                         "bonds": 0, "unclaimed": unclaimed, "held": unclaimed})
        else:
            rows.append({"id": mid, "status": state["status"], "pool": state["totalPool"],
                         "bonds": 0, "unclaimed": unclaimed, "held": unclaimed})

    diff = actual - expected
    winners = sum(1 for r in rows if r["status"] == "resolved")
    ok = 0 <= diff <= max(winners, 1)
    dust = diff

    result = {
        "ok": ok,
        "realm": args.realm,
        "actual": actual,
        "expected": expected,
        "diff": diff,
        "dust_allowed_under": max(winners, 1),
        "treasury": board["treasury"],
        "markets": rows,
        "holders": len(addrs),
    }
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print(f"realm {args.realm}")
        print(f"  balance on chain      {actual:>14,} ugnot")
        print(f"  treasury bookkeeping  {board['treasury']:>14,}")
        print(f"  markets               {len(rows)}  holders {len(addrs)}")
        print("  per market (what the realm should still hold):")
        for r in rows:
            print(f"    #{r['id']:<3} {r['status']:<9} pool {r['pool']:>10,}  bonds {r['bonds']:>10,}  "
                  f"unclaimed {r['unclaimed']:>10,}  held {r['held']:>10,}")
        print(f"  expected holdings     {expected:>14,} ugnot")
        print(f"  difference            {diff:>14,} ugnot  "
              f"({'rounding dust, within the %d ugnot the split can leave' % max(winners, 1) if ok else 'UNEXPLAINED'})")
        print("\nbooks balance" if ok else "\nbooks do not balance")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
