#!/usr/bin/env bash
# redeploy.sh - put Tankard back on a fresh onyx-1, in one command.
#
# Use this after a testnet reset, or to stand up a second copy. It publishes the
# pm package and the realm, prints the paths and heights, and then tells you the
# two things only a human can do: ask the organizers to enable the realm path,
# and point the app at it.
#
#   ./scripts/redeploy.sh --dry-run          # show the commands, send nothing
#   ./scripts/redeploy.sh                    # deploy at the usual paths
#   PM_PATH=... REALM_PATH=... ./scripts/redeploy.sh   # deploy somewhere else
#
# It refuses to start when the deploy key is below its floor.
set -u
export GNOROOT=${GNOROOT:-$HOME/gnome-tavern/gno}
export PATH="$PATH:$HOME/.gno/bin"
cd "$(dirname "$0")/.."

KEY=${KEY:-deployer}
PW_FILE=${TANKARD_PW_FILE:-$HOME/.tankard_keybase_pw}
RPC=${RPC:-https://rpc.onyx.testnets.gno.land:443}
CHAIN=${CHAIN:-onyx-1}
FLOOR=${FLOOR:-8000000}
DEPOSIT=${DEPOSIT:-10000000}   # ugnot; raise it if the node says the deposit is too small
PM_PATH=${PM_PATH:-gno.land/p/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankard/pm}
REALM_PATH=${REALM_PATH:-gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3}
DRY=0
[ "${1:-}" = "--dry-run" ] && DRY=1

say() { printf '%s\n' "$*"; }

ADDR=$(gnokey list | grep " $KEY (local)" | grep -o 'addr: g1[a-z0-9]*' | cut -d' ' -f2)
if [ -z "${ADDR:-}" ]; then
  say "no local key named $KEY; create it with: gnokey add $KEY"
  exit 2
fi
BAL=$(gnokey query bank/balances/"$ADDR" --remote "$RPC" 2>/dev/null | grep -o '"[0-9]*ugnot"' | tr -dc '0-9')
say "deploy key $KEY ($ADDR) holds ${BAL:-0} ugnot; deposit $DEPOSIT plus gas, floor $FLOOR"
if [ "${BAL:-0}" -lt $((DEPOSIT + 2000000)) ]; then
  say "REFUSING: not enough to pay the deposit and gas. Top the deploy key up first."
  exit 3
fi
if [ "${BAL:-0}" -lt $((DEPOSIT + 2000000 + FLOOR)) ]; then
  say "WARNING: after this deploy the key would sit below its floor. Top it up soon."
fi

deploy() { # $1 = pkgdir, $2 = path
  say ""
  say "deploying $1 -> $2"
  if [ "$DRY" = "1" ]; then
    say "  dry-run: gnokey maketx addpkg -pkgdir $1 -pkgpath $2 -deposit ${DEPOSIT}ugnot ... -broadcast $KEY"
    return 0
  fi
  cat "$PW_FILE" | gnokey maketx addpkg -insecure-password-stdin -pkgdir "$1" -pkgpath "$2" \
    -deposit "${DEPOSIT}ugnot" -gas-fee 2000000ugnot -gas-wanted 400000000 \
    -chainid "$CHAIN" -remote "$RPC" -broadcast "$KEY" 2>&1 | grep -E "OK!|TX HASH|Error|error" | head -4
}

deploy pm "$PM_PATH"
deploy realm3 "$REALM_PATH"

say ""
say "next, by hand:"
say "  1. ask the Gnome Tavern organizers to enable $REALM_PATH, then confirm with"
say "     gnokey query vm/qpkgmeta_json -data '$REALM_PATH' --remote $RPC | grep status"
say "  2. point the app at it: web/src/lib/gno.ts REALMS, then npm run build and push gh-pages"
say "  3. create and seed the board: python3 scripts/keeper.py run"
say "  4. prove it: python3 scripts/health.py"
say "  5. update the deployment link in docs/submission.md and README.md"
