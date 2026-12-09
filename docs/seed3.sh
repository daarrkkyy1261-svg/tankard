#!/usr/bin/env bash
# usage: seed3.sh KEY FUNC SEND_UGNOT arg...   (calls tankardv3 on onyx-1)
export GNOROOT=$HOME/gnome-tavern/gno PATH="$PATH:$HOME/.gno/bin"
KEY=$1; FN=$2; SEND=$3; shift 3
ARGS=(); for a in "$@"; do ARGS+=(-args "$a"); done
cat ~/.tankard_keybase_pw | gnokey maketx call -insecure-password-stdin -pkgpath gno.land/r/g17l6ppqk8vqwel8h8w8kjysrk0cn78g3786uefq/tankardv3 -func "$FN" "${ARGS[@]}" ${SEND:+-send "${SEND}ugnot"} -gas-fee 1000000ugnot -gas-wanted 100000000 -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 -broadcast "$KEY" 2>&1 | grep -E "OK|Error|error|panic|TX HASH|HEIGHT|Data" | head -5
