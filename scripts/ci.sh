#!/usr/bin/env bash
# ci.sh - every suite, from a clean toolchain, the way a CI runner would.
#
# Fetches the released Gno v1.8.1 binaries and a matching GNOROOT into a cache
# directory (once), then runs the Gno packages, the Python suites and the web
# build, lint and tests. Nothing here depends on this machine's setup beyond
# git, curl, python3 and node.
#
#   ./scripts/ci.sh
#   TANKARD_CI_CACHE=/tmp/ci ./scripts/ci.sh     # reuse an existing cache
set -euo pipefail
cd "$(dirname "$0")/.."

GNOVER=${GNOVER:-v1.8.1}
CACHE=${TANKARD_CI_CACHE:-$HOME/.cache/tankard-ci}
mkdir -p "$CACHE"

if [ ! -x "$CACHE/gno" ]; then
  echo "== fetching the Gno $GNOVER toolchain into $CACHE"
  curl -sL -o "$CACHE/gno" "https://github.com/gnolang/gno/releases/download/$GNOVER/gno_linux_amd64"
  chmod +x "$CACHE/gno"
fi
if [ ! -d "$CACHE/gno-root/gnovm" ]; then
  echo "== fetching GNOROOT for $GNOVER"
  rm -rf "$CACHE/gno-root"
  git clone -q --depth 1 --branch "$GNOVER" https://github.com/gnolang/gno "$CACHE/gno-root"
fi

export GNOROOT="$CACHE/gno-root"
export PATH="$CACHE:$PATH"
gno version

for pkg in pm realm realm2 realm3 realm4; do
  echo "== $pkg"
  (cd "$pkg" && gno test . 2>&1 | tail -1)
done

echo "== agent decision layer"
python3 scripts/test_agent_core.py 2>&1 | tail -2

echo "== secret audit"
./scripts/check-secrets.sh

echo "== web"
if [ ! -d web/node_modules ]; then (cd web && npm ci); fi
(cd web && npm run lint && npm test 2>&1 | tail -3 && npm run build 2>&1 | tail -2)

echo
echo "all suites passed on a clean toolchain"
