#!/usr/bin/env bash
# Take the judges' snapshot down. Run after the winners are announced (or earlier if the licence ends).
#   deploy/option-b/teardown.sh --local  EXPORT_DIR   remove the local rehearsal state
#   deploy/option-b/teardown.sh --remote EXPORT_DIR   delete the Worker and the KV namespace with everything in it (asks first)
# Deleting the namespace removes every key at once. Local files (web/dist-judge, the export directory) are removed
# by the commands printed at the end.
set -euo pipefail

mode="${1:-}"; dir="${2:-}"
[[ "$mode" == "--local" || "$mode" == "--remote" ]] || { echo "usage: $0 --local|--remote EXPORT_DIR" >&2; exit 2; }
here="$(cd "$(dirname "$0")" && pwd)"
ns_title="${PREREAD_KV_NAMESPACE:-preread-judge-aggregates}"
worker="${PREREAD_WORKER_NAME:-preread-judge-r2}"
cd "$here"

if [[ "$mode" == "--local" ]]; then
  rm -rf "$here/.wrangler" "$here/wrangler.deploy.toml"
  echo "removed local Wrangler state"
else
  read -r -p "Delete Worker '$worker' and KV namespace '$ns_title' (all keys) on Cloudflare? Type yes: " ok
  [[ "$ok" == "yes" ]] || { echo "cancelled"; exit 1; }
  wrangler delete --name "$worker" || echo "Worker not deleted; remove it in the dashboard (Workers & Pages)."
  ns_id="$(wrangler kv namespace list 2>/dev/null | jq -r --arg t "$ns_title" '[.[] | select(.title == $t)][0].id // empty')"
  if [[ -n "$ns_id" ]]; then
    wrangler kv namespace delete --namespace-id "$ns_id" || echo "Namespace not deleted; remove it in the dashboard (Workers & Pages > KV)."
  else
    echo "no KV namespace titled '$ns_title' found (already gone?)"
  fi
  rm -f "$here/wrangler.deploy.toml"
fi
cat <<MSG

Still to do by hand:
  rm -rf "$dir" "$here/../../web/dist-judge"
  Cloudflare dashboard: remove the custom domain / route if you added one, and check Workers and KV are empty.
  Delete ~/.config/preread/judge-password and remove the password from the Devpost testing instructions.
MSG
