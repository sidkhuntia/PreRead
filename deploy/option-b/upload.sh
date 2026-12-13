#!/usr/bin/env bash
# Put the exported snapshot (index.json + one pack) into the private Workers KV namespace, cut into verified chunks.
#   deploy/option-b/upload.sh --local  EXPORT_DIR   rehearsal: Wrangler's local KV simulation, nothing leaves this machine
#   deploy/option-b/upload.sh --remote EXPORT_DIR   real namespace (needs `wrangler login` and the AGENTS.md exception)
# Steps: stage and verify (kv-pack.mjs) -> write every immutable chunk, the index and the manifest -> read each one
# back and compare bytes -> only then write the `active` pointer, and read that back too. A visitor therefore sees
# the old complete snapshot, the new complete snapshot, or a 503, never a mix. Free plan only: it stops if the
# number of writes would come near the free daily limit. Every KV key is appended to EXPORT_DIR/uploaded-objects.txt.
set -euo pipefail

mode="${1:-}"; dir="${2:-}"
[[ ( "$mode" == "--local" || "$mode" == "--remote" ) && -f "$dir/index.json" ]] || {
  echo "usage: $0 --local|--remote EXPORT_DIR   (EXPORT_DIR holds index.json and pack-*.bin)" >&2; exit 2; }

here="$(cd "$(dirname "$0")" && pwd)"
ns_title="${PREREAD_KV_NAMESPACE:-preread-judge-aggregates}"
cd "$here"   # wrangler.toml lives here; local state goes to ./.wrangler/state, which is gitignored

stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
node kv-pack.mjs prepare "$dir" "$stage"

if [[ "$mode" == "--remote" ]]; then
  if [[ "${PREREAD_EXCEPTION_RECORDED:-}" != "yes" ]]; then
    cat >&2 <<MSG
Refusing to upload. AGENTS.md says derived data never leaves the owner's machine, except for the narrow exception
(one private Workers KV namespace, judging only). Check the exception is recorded in AGENTS.md and designs.decisions.md,
then run this again with PREREAD_EXCEPTION_RECORDED=yes.
MSG
    exit 3
  fi
  ns_id="$(wrangler kv namespace list 2>/dev/null | jq -r --arg t "$ns_title" '[.[] | select(.title == $t)][0].id // empty')"
  if [[ -z "$ns_id" ]]; then
    wrangler kv namespace create "$ns_title" >/dev/null
    ns_id="$(wrangler kv namespace list 2>/dev/null | jq -r --arg t "$ns_title" '[.[] | select(.title == $t)][0].id // empty')"
  fi
  [[ -n "$ns_id" ]] || { echo "could not find or create the KV namespace '$ns_title'" >&2; exit 1; }
  target=(--namespace-id "$ns_id" --remote)
  echo "Uploading to the REAL private KV namespace '$ns_title'. Press Ctrl-C within 5 seconds to cancel."; sleep 5
else
  target=(--binding SNAPSHOT --local)
fi

put() { wrangler kv key put "$1" --path "$2" "${target[@]}" >/dev/null; }
check() { # key staged-file: read the value back and compare the bytes
  local got="$stage/.readback"
  wrangler kv key get "$1" "${target[@]}" >"$got" 2>/dev/null
  cmp -s "$got" "$2" || { echo "read-back mismatch for $1; not activating" >&2; exit 1; }
}

total="$(wc -l <"$stage/plan.tsv" | tr -d ' ')"
n=0
while IFS=$'\t' read -r key file bytes; do
  n=$((n + 1))
  [[ "$key" == "active" ]] && continue
  put "$key" "$file"
  echo "${mode#--} $ns_title/$key" >>"$dir/uploaded-objects.txt"
  echo "put $n/$total $key ($bytes bytes)"
done <"$stage/plan.tsv"

echo "verifying every written key"
while IFS=$'\t' read -r key file bytes; do
  [[ "$key" == "active" ]] && continue
  check "$key" "$file"
done <"$stage/plan.tsv"

active_file="$(awk -F'\t' '$1 == "active" {print $2}' "$stage/plan.tsv")"
put active "$active_file"
check active "$active_file"
echo "${mode#--} $ns_title/active" >>"$dir/uploaded-objects.txt"
echo "activated snapshot $(jq -r .id "$active_file") ($((total)) writes)"
