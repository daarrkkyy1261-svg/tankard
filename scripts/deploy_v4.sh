#!/usr/bin/env bash
# deploy_v4.sh - put realm v4 on onyx-1, in one step, when someone says go.
#
# v4 adds two things v3 does not have: the odds chart drawn as SVG inside the
# gnoweb render, and comments on every market. Both are realm-side, so this is a
# new realm path next to v3 rather than an upgrade of it: v3 stays deployed and
# every stake and bond in it stays claimable. See docs/V4_MIGRATION.md for what
# that means for the markets on the board.
#
#   ./scripts/deploy_v4.sh --dry-run     # print the commands and the cost, send nothing
#   ./scripts/deploy_v4.sh --yes         # deploy for real
#
# It refuses to send anything without --yes, refuses when the deploy key cannot
# pay the deposit and gas, and warns when the deploy would leave the key under
# its floor.
set -u
export GNOROOT=${GNOROOT:-$HOME/gnome-tavern/gno}
export PATH="$PATH:$HOME/.gno/bin"
cd "$(dirname "$0")/.."

KEY=${KEY:-deployer}
PW_FILE=${TANKARD_PW_FILE:-$HOME/.tankard_keybase_pw}
RPC=${RPC:-https://rpc.onyx.testnets.gno.land:443}
CHAIN=${CHAIN:-onyx-1}
FLOOR=${FLOOR:-12000000}
# The storage deposit ceiling recorded at submit (-max-deposit). It is a cap, not
# a charge: submit takes gas only, and the priced storage deposit is charged to
# the CREATOR when the organizers enable the path. Enable is refused when the
# priced deposit exceeds this ceiling, so the ceiling has to clear realm4's own
# footprint. Measured on a local chain: realm4 is 107,206 bytes of realm
# storage, which is 10,720,600 ugnot at the chain's 100 ugnot/byte price.
MAX_DEPOSIT=${MAX_DEPOSIT:-20000000}
NEEDED_DEPOSIT=${NEEDED_DEPOSIT:-10720600}
GAS_FEE=2000000
V4_PATH=${V4_PATH:-gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv4}
V4_DIR=${V4_DIR:-realm4}

DRY=1
case "${1:-}" in
  --yes) DRY=0 ;;
  --dry-run|"") DRY=1 ;;
  *) echo "usage: $0 [--dry-run|--yes]"; exit 2 ;;
esac

say() { printf '%s\n' "$*"; }

if [ ! -d "$V4_DIR" ]; then say "no $V4_DIR directory here"; exit 2; fi
say "realm source: $V4_DIR"
say "realm path:   $V4_PATH"

ADDR=$(gnokey list | grep " $KEY (local)" | grep -o 'addr: g1[a-z0-9]*' | cut -d' ' -f2)
if [ -z "${ADDR:-}" ]; then
  say "no local key named $KEY; create it with: gnokey add $KEY"
  exit 2
fi
BAL=$(gnokey query bank/balances/"$ADDR" --remote "$RPC" 2>/dev/null | grep -o '"[0-9]*ugnot"' | tr -dc '0-9')
say "deploy key:   $KEY ($ADDR)"
say "balance:      ${BAL:-0} ugnot"
say "this deploy:  gas only, up to a $GAS_FEE ugnot ceiling (submit takes no storage deposit)"
say "at enable:    about $NEEDED_DEPOSIT ugnot, charged to the creator when the organizers enable it"
say "ceiling:      $MAX_DEPOSIT ugnot (-max-deposit); enable is refused if the priced deposit is larger"
say "floor:        $FLOOR ugnot"
if [ "${BAL:-0}" -lt "$GAS_FEE" ]; then
  say "REFUSING: the key cannot pay the gas ceiling."
  exit 3
fi
if [ "$MAX_DEPOSIT" -lt "$NEEDED_DEPOSIT" ]; then
  say "REFUSING: the ceiling is below realm4's measured storage deposit ($NEEDED_DEPOSIT ugnot)."
  say "The enable would be refused and the package would stay inert at that path."
  exit 3
fi
if [ "${BAL:-0}" -lt $((NEEDED_DEPOSIT + FLOOR)) ]; then
  say "WARNING: at enable the key would sit below its floor by $((NEEDED_DEPOSIT + FLOOR - BAL)) ugnot."
  say "Top it up before asking for the enable; the deposit is taken from the creator at that moment."
fi

if [ "$DRY" = "1" ]; then
  say ""
  say "dry run. Nothing sent. The command this would run:"
  say "  gnokey maketx addpkg -pkgdir $V4_DIR -pkgpath $V4_PATH -max-deposit ${MAX_DEPOSIT}ugnot \\"
  say "    -gas-fee ${GAS_FEE}ugnot -gas-wanted 400000000 -chainid $CHAIN -remote $RPC -broadcast $KEY"
  say ""
  say "after a real deploy, by hand:"
  say "  1. ask the organizers to enable $V4_PATH (a realm renders 404 until they do;"
  say "     enabling charges the creator the priced storage deposit, about $NEEDED_DEPOSIT ugnot)"
  say "  2. point the app at it: web/src/lib/gno.ts REALMS, then npm run build and push gh-pages"
  say "  3. reseed the board: python3 scripts/migrate_v4.py --dry-run, then without the flag"
  say "  4. prove it: python3 scripts/health.py and python3 scripts/proof.py"
  say "  5. update the deployment links in README.md and docs/submission.md"
  exit 0
fi

say ""
say "deploying $V4_DIR -> $V4_PATH"
cat "$PW_FILE" | gnokey maketx addpkg -insecure-password-stdin -pkgdir "$V4_DIR" -pkgpath "$V4_PATH" \
  -max-deposit "${MAX_DEPOSIT}ugnot" -gas-fee "${GAS_FEE}ugnot" -gas-wanted 400000000 \
  -chainid "$CHAIN" -remote "$RPC" -broadcast "$KEY" 2>&1 | grep -E "OK!|TX HASH|Error|error" | head -4

say ""
say "now the five manual steps:"
say "  1. ask the organizers to enable $V4_PATH (they charge the creator the storage"
say "     deposit at that moment), then confirm with"
say "     gnokey query vm/qpkgmeta_json -data '$V4_PATH' --remote $RPC | grep status"
say "  2. point the app at it: web/src/lib/gno.ts REALMS, then npm run build and push gh-pages"
say "  3. reseed the board: python3 scripts/migrate_v4.py"
say "  4. prove it: python3 scripts/health.py && python3 scripts/proof.py"
say "  5. update the links in README.md and docs/submission.md"
