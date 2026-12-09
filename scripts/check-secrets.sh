#!/usr/bin/env bash
# check-secrets.sh - fail if anything secret-looking is tracked or in history.
# Run from the repo root: ./scripts/check-secrets.sh
set -u
fail=0

patterns='ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gsec1[a-z0-9]{20,}|BEGIN [A-Z ]*PRIVATE KEY|MNEMONIC|mnemonic phrase'

echo "tracked files with secret-shaped names:"
if git ls-files | grep -qiE '(^|/)(\.env|secrets?|credentials?|mnemonic|.*\.pem|.*\.key)$'; then
  git ls-files | grep -iE '(^|/)(\.env|secrets?|credentials?|mnemonic|.*\.pem|.*\.key)$'
  fail=1
else
  echo "  none"
fi

echo "working tree matches:"
if git grep -nIE "$patterns" -- . ':!node_modules' ':!dist' 2>/dev/null | grep -v 'check-secrets.sh'; then
  fail=1
else
  echo "  none"
fi

echo "history matches (added lines):"
# This script's own pattern line is the one string in the repo that looks like a
# secret by design, so the scan skips its own definition.
hits=$(git log --all -p --pretty=format: 2>/dev/null | grep -E '^\+' \
  | grep -vE 'check-secrets|^\+patterns=|^\+\s*git (log|grep)' \
  | grep -E "$patterns" | head -5)
if [ -n "$hits" ]; then
  echo "$hits"
  fail=1
else
  echo "  none"
fi

if [ "$fail" -ne 0 ]; then
  echo "FAIL: secret-shaped content found"
  exit 1
fi
echo "OK: no secrets found"
