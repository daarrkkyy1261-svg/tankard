#!/usr/bin/env python3
"""proof.py - the numbers behind the claims, generated rather than typed.

Writes web/public/proof.json for the app's Proof page. Everything in it comes
from a live source: the chain (through reconcile.py) or the repo itself (test
functions counted from the files that hold them). Nothing here is a figure
someone typed into a template.

Run it before a deploy, the same way share-cards.py is run:

    ./scripts/proof.py
"""
import glob
import json
import os
import re
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "web", "public", "proof.json")


def count_ran(path="scripts/test_agent_core.py"):
    """Run the Python suite and report what unittest actually collected.

    Counting `def test_` lines is not the same thing: a class defined twice, or
    a method shadowed by a later one of the same name, inflates the count without
    adding a test. That happened here once (a duplicated class made the page say
    50 when 39 ran), so the number now comes from the runner itself."""
    try:
        out = subprocess.run([sys.executable, os.path.join(ROOT, path)], cwd=ROOT,
                             capture_output=True, text=True, timeout=180)
        m = re.search(r"Ran (\d+) tests?", (out.stderr or "") + (out.stdout or ""))
        if m:
            return int(m.group(1))
    except (OSError, subprocess.SubprocessError):
        pass
    return count(path, r"^\s*def test_")


def count(path, pattern):
    n = 0
    for f in glob.glob(os.path.join(ROOT, path), recursive=True):
        with open(f, encoding="utf-8", errors="replace") as fh:
            n += len(re.findall(pattern, fh.read(), re.M))
    return n


def reconcile():
    p = subprocess.run([sys.executable, os.path.join(HERE, "reconcile.py"), "--json"],
                       capture_output=True, text=True, timeout=240)
    return json.loads(p.stdout) if p.stdout.strip() else {}


def main():
    rec = reconcile()
    if not rec.get("ok"):
        print("reconcile did not balance, refusing to publish a proof page:", file=sys.stderr)
        print(json.dumps(rec, indent=2)[:2000], file=sys.stderr)
        return 1

    markets = rec.get("markets", [])
    open_markets = [m for m in markets if m["status"] == "open"]
    unclaimed = sum(m["unclaimed"] for m in markets if m["status"] in ("resolved", "void"))
    bonds = sum(m["bonds"] for m in open_markets)

    fuzz_rounds = 0
    fuzz_path = os.path.join(ROOT, "realm3", "fuzz_test.gno")
    if os.path.exists(fuzz_path):
        with open(fuzz_path, encoding="utf-8") as fh:
            src = fh.read()
        m = re.search(r"rounds\s*:?=\s*(\d+)", src) or re.search(r"for\s+\w+\s*:=\s*0;\s*\w+\s*<\s*(\d+)", src)
        if m:
            fuzz_rounds = int(m.group(1))

    data = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "chain": {
            "realm": rec["realm"],
            "balance_ugnot": rec["actual"],
            "expected_ugnot": rec["expected"],
            "difference_ugnot": rec["diff"],
            "treasury_ugnot": rec["treasury"],
            "markets": len(markets),
            "open_markets": len(open_markets),
            "holders": rec["holders"],
            "unclaimed_ugnot": unclaimed,
            "bonds_ugnot": bonds,
        },
        "tests": [
            {"suite": "realm3, the court", "functions": count("realm3/*_test.gno", r"^func Test")},
            {"suite": "realm2, the two-claim court", "functions": count("realm2/*_test.gno", r"^func Test")},
            {"suite": "pm, the parimutuel package", "functions": count("pm/*_test.gno", r"^func Test")},
            {"suite": "the trading agent's decision layer", "functions": count_ran()},
            {"suite": "the snapshot writer", "functions": count_ran("scripts/test_snapshot.py")},
            {"suite": "the web helpers", "functions": count("web/src/**/*.test.ts", r"\b(?:it|test)\(")},
        ],
        "fuzz_rounds": fuzz_rounds,
        "e2e_checks": count("scripts/e2e_local.py", r'\bcheck\("'),
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2)
        fh.write("\n")
    c = data["chain"]
    print("wrote %s" % os.path.relpath(OUT, ROOT))
    print("  holds %d ugnot, owes %d, difference %d" % (c["balance_ugnot"], c["expected_ugnot"], c["difference_ugnot"]))
    print("  %d markets (%d open), %d holders, %d unclaimed, %d in bonds"
          % (c["markets"], c["open_markets"], c["holders"], c["unclaimed_ugnot"], c["bonds_ugnot"]))
    print("  tests: " + ", ".join("%s %d" % (t["suite"], t["functions"]) for t in data["tests"]))
    print("  fuzz rounds %d, end-to-end checks %d" % (data["fuzz_rounds"], data["e2e_checks"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
