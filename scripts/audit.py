#!/usr/bin/env python3
"""audit.py - numbers for the accessibility and performance claims in the README.

Two halves, both measured rather than asserted:

  perf   the bytes a first visit downloads (raw and gzip, per chunk)
  a11y   the rendered DOM of each route, checked for the failures that are cheap
         to detect and embarrassing to ship: an image with no alt, an input with
         no label, a button with no accessible name, a duplicate id, a missing
         page language

    python3 scripts/audit.py            # both halves, human readable
    python3 scripts/audit.py --json     # the same numbers as JSON

It needs google-chrome on PATH (or CHROME=...) for the DOM half; the perf half
works without it.
"""
import argparse
import glob
import gzip
import json
import os
import subprocess
import sys
import time
import urllib.request
import base64
from html.parser import HTMLParser

SITE = "https://daarrkkyy1261-svg.github.io/tankard/"
DIST = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "dist")
ROUTES = [("board", "#/"), ("market", "#/market/17"), ("court", "#/court"),
          ("agent", "#/agent"), ("how", "#/how")]
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")


def gz_len(path):
    with open(path, "rb") as f:
        return len(gzip.compress(f.read(), 9))


def perf():
    out = {"chunks": [], "site": {}}
    for path in sorted(glob.glob(os.path.join(DIST, "assets", "*.js"))):
        out["chunks"].append({"file": os.path.basename(path), "raw": os.path.getsize(path), "gzip": gz_len(path)})
    for path in sorted(glob.glob(os.path.join(DIST, "assets", "*.css"))):
        out["chunks"].append({"file": os.path.basename(path), "raw": os.path.getsize(path), "gzip": gz_len(path)})
    out["chunks"].sort(key=lambda c: -c["gzip"])
    out["total_raw"] = sum(c["raw"] for c in out["chunks"])
    out["total_gzip"] = sum(c["gzip"] for c in out["chunks"])
    index = os.path.join(DIST, "index.html")
    if os.path.exists(index):
        out["index_raw"] = os.path.getsize(index)
        out["index_gzip"] = gz_len(index)
    main = [c for c in out["chunks"] if c["file"].startswith("index-")]
    css = [c for c in out["chunks"] if c["file"].endswith(".css")]
    out["first_load_gzip"] = (out.get("index_gzip", 0) + sum(c["gzip"] for c in css)
                              + (main[0]["gzip"] if main else 0))
    return out


class Audit(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.nodes = 0
        self.ids = {}
        self.dup_ids = []
        self.img_no_alt = 0
        self.inputs = []
        self.buttons = []
        self.links = []
        self.html_lang = None
        self._stack = []

    def handle_starttag(self, tag, attrs):
        self.nodes += 1
        a = dict(attrs)
        if tag == "html":
            self.html_lang = a.get("lang")
        if "id" in a:
            self.ids[a["id"]] = self.ids.get(a["id"], 0) + 1
            if self.ids[a["id"]] == 2:
                self.dup_ids.append(a["id"])
        if tag == "img" and not a.get("alt"):
            self.img_no_alt += 1
        if tag == "input":
            self.inputs.append({"id": a.get("id"), "aria": a.get("aria-label"), "type": a.get("type", "text")})
        if tag in ("button", "a"):
            rec = {"aria": a.get("aria-label") or a.get("title"), "text": ""}
            (self.buttons if tag == "button" else self.links).append(rec)
            self._stack.append((tag, rec))

    def handle_data(self, data):
        if self._stack:
            self._stack[-1][1]["text"] += data.strip()

    def handle_endtag(self, tag):
        if self._stack and self._stack[-1][0] == tag:
            self._stack.pop()


def dom(route):
    url = SITE + route
    cmd = [CHROME, "--headless", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
           "--force-prefers-reduced-motion", "--virtual-time-budget=9000", "--dump-dom", url]
    try:
        html = subprocess.run(cmd, capture_output=True, text=True, timeout=90).stdout
    except Exception as e:
        return {"route": route, "error": str(e)}
    a = Audit()
    a.feed(html)
    return {
        "route": route, "bytes": len(html), "nodes": a.nodes, "html_lang": a.html_lang,
        "img_no_alt": a.img_no_alt, "dup_ids": a.dup_ids[:10],
        "inputs_no_label": sum(1 for i in a.inputs if not i["aria"] and not i["id"]),
        "buttons_no_name": sum(1 for b in a.buttons if not b["aria"] and not b["text"]),
        "links_no_name": sum(1 for l in a.links if not l["aria"] and not l["text"]),
        "inputs": len(a.inputs), "buttons": len(a.buttons),
    }


RPC = os.environ.get("TANKARD_RPC", "https://rpc.onyx.testnets.gno.land:443")
PKG = "gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3"


def chain_reads(n=12):
    """What one board read costs a visitor: latency and payload from the real node."""
    body = json.dumps({
        "jsonrpc": "2.0", "id": 1, "method": "abci_query",
        "params": {"path": "vm/qeval",
                   "data": base64.b64encode(f"{PKG}.BoardJSON()".encode()).decode()},
    }).encode()
    times, sizes, failures = [], [], 0
    for _ in range(n):
        t0 = time.time()
        try:
            req = urllib.request.Request(RPC, data=body, headers={"content-type": "application/json"})
            with urllib.request.urlopen(req, timeout=25) as r:
                resp = json.load(r)
            data = base64.b64decode(resp["result"]["response"]["ResponseBase"]["Data"])
            times.append((time.time() - t0) * 1000)
            sizes.append(len(data))
        except Exception:
            failures += 1
        time.sleep(0.2)
    if not times:
        return {"error": "no successful reads", "failures": failures, "calls": n}
    times.sort()
    return {
        "calls": n,
        "failures": failures,
        "p50_ms": round(times[len(times) // 2], 1),
        "p95_ms": round(times[min(len(times) - 1, int(len(times) * 0.95))], 1),
        "min_ms": round(times[0], 1),
        "max_ms": round(times[-1], 1),
        "payload_bytes": sizes[len(sizes) // 2],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--no-dom", action="store_true")
    args = ap.parse_args()
    p = perf()
    routes = [] if args.no_dom else [dom(r) for _, r in ROUTES]
    chain = chain_reads()
    if args.json:
        print(json.dumps({"perf": p, "routes": routes, "chain": chain}, indent=1))
        return 0
    print("perf: first load %.1f kB gzip, whole bundle %.1f kB gzip"
          % (p["first_load_gzip"] / 1024, p["total_gzip"] / 1024))
    for c in p["chunks"][:6]:
        print("  %-30s %7.1f kB raw %6.1f kB gzip" % (c["file"], c["raw"] / 1024, c["gzip"] / 1024))
    if chain.get("error"):
        print("chain: %s (%d of %d calls failed)" % (chain["error"], chain["failures"], chain["calls"]))
    else:
        print("chain: one board read over %d calls: p50 %.0f ms, p95 %.0f ms, %d kB payload, %d failed"
              % (chain["calls"], chain["p50_ms"], chain["p95_ms"], chain["payload_bytes"] / 1024, chain["failures"]))
    print("a11y: rendered DOM per route")
    bad = 0
    for r in routes:
        if r.get("error"):
            print("  %-8s ERROR %s" % (r["route"], r["error"]))
            bad += 1
            continue
        issues = (r["img_no_alt"] + len(r["dup_ids"]) + r["inputs_no_label"]
                  + r["buttons_no_name"] + r["links_no_name"] + (0 if r["html_lang"] else 1))
        bad += issues
        print("  %-8s %4d nodes, %2d inputs, %2d buttons, %d issues%s"
              % (r["route"], r["nodes"], r["inputs"], r["buttons"], issues,
                 "" if not issues else " -> " + json.dumps({k: r[k] for k in
                 ("img_no_alt", "dup_ids", "inputs_no_label", "buttons_no_name", "links_no_name", "html_lang")})))
    return 0 if bad == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
