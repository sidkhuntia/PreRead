#!/usr/bin/env bash
# Take the judges' snapshot down. Run after the winners are announced (or earlier if the licence ends).
#   deploy/option-b/teardown.sh --local  EXPORT_DIR   remove the local rehearsal state
#   deploy/option-b/teardown.sh --remote EXPORT_DIR   delete objects, bucket and Worker (asks first)
# Local files (web/dist-judge, the export directory) are removed by the commands printed at the end.
set -euo pipefail

mode="${1:-}"; dir="${2:-}"
[[ "$mode" == "--local" || "$mode" == "--remote" ]] || { echo "usage: $0 --local|--remote EXPORT_DIR" >&2; exit 2; }
here="$(cd "$(dirname "$0")" && pwd)"
bucket="${PREREAD_R2_BUCKET:-preread-judge-aggregates}"
worker="${PREREAD_WORKER_NAME:-preread-judge-r2}"
prefix="${PREREAD_R2_PREFIX:-v1/}"
cd "$here"

if [[ "$mode" == "--local" ]]; then
  rm -rf "$here/.wrangler"
  echo "removed local Wrangler state"
else
  read -r -p "Delete Worker '$worker', bucket '$bucket' and its objects on Cloudflare? Type yes: " ok
  [[ "$ok" == "yes" ]] || { echo "cancelled"; exit 1; }
  list="$(mktemp)"
  [[ -f "$dir/uploaded-objects.txt" ]] && awk '$1 == "remote" {print $2}' "$dir/uploaded-objects.txt" | sed "s|^$bucket/||" >>"$list"
  if [[ -f "$dir/index.json" ]]; then
    echo "${prefix}index.json" >>"$list"; echo "$prefix$(jq -r .pack "$dir/index.json")" >>"$list"
  fi
  while read -r k; do
    wrangler r2 object delete "$bucket/$k" --remote || echo "could not delete $k (already gone?)"
  done < <(sort -u "$list")
  rm -f "$list"
  wrangler r2 bucket delete "$bucket" || echo "Bucket not deleted. If it still holds objects, empty it in the dashboard (R2 > $bucket > Settings) and delete it there."
  wrangler delete "$worker" || echo "Worker not deleted; remove it in the dashboard (Workers & Pages)."
fi
cat <<MSG

Still to do by hand:
  rm -rf "$dir" "$here/../../web/dist-judge"
  Cloudflare dashboard: remove the custom domain / route if you added one, and check R2 and Workers are empty.
  Remove the password from the Devpost testing instructions.
MSG
