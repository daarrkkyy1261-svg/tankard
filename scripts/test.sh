#!/usr/bin/env bash
# test.sh - every suite in the repo, in one command.
set -u
export GNOROOT=${GNOROOT:-$HOME/gnome-tavern/gno}
export PATH="$PATH:$HOME/.gno/bin"
cd "$(dirname "$0")/.."
fail=0

echo "== pm package"
(cd pm && gno test . 2>&1 | tail -1) || fail=1
echo "== realm3"
(cd realm3 && gno test . 2>&1 | tail -1) || fail=1
echo "== realm2"
(cd realm2 && gno test . 2>&1 | tail -1) || fail=1
echo "== agent decision layer"
python3 scripts/test_agent_core.py 2>&1 | tail -3 || fail=1
echo "== secret audit"
./scripts/check-secrets.sh >/dev/null 2>&1 && echo "clean" || { echo "SECRETS FOUND"; fail=1; }
echo "== web"
(cd web && npx vitest run --reporter=dot 2>&1 | tail -3) || fail=1

if [ "$fail" -eq 0 ]; then echo; echo "all suites passed"; else echo; echo "something failed"; fi
exit "$fail"
