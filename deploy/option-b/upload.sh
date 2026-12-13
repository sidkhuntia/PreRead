#!/usr/bin/env bash
# Put the exported snapshot (index.json + one pack) into the private R2 bucket.
#   deploy/option-b/upload.sh --local  EXPORT_DIR   rehearsal: Wrangler's local simulation, nothing leaves this machine
#   deploy/option-b/upload.sh --remote EXPORT_DIR   real bucket (needs `wrangler login` and the AGENTS.md exception)
# The pack goes first and index.json last, so a visitor never sees an index that points at a missing pack.
# Every uploaded key is appended to EXPORT_DIR/uploaded-objects.txt so teardown.sh can delete exactly those.
set -euo pipefail

mode="${1:-}"; dir="${2:-}"
[[ ( "$mode" == "--local" || "$mode" == "--remote" ) && -f "$dir/index.json" ]] || {
  echo "usage: $0 --local|--remote EXPORT_DIR   (EXPORT_DIR holds index.json and pack-*.bin)" >&2; exit 2; }

here="$(cd "$(dirname "$0")" && pwd)"
bucket="${PREREAD_R2_BUCKET:-preread-judge-aggregates}"
prefix="${PREREAD_R2_PREFIX:-v1/}"
pack="$(jq -r .pack "$dir/index.json")"
[[ -f "$dir/$pack" ]] || { echo "missing $dir/$pack" >&2; exit 1; }

if [[ "$mode" == "--remote" ]]; then
  if [[ "${PREREAD_EXCEPTION_RECORDED:-}" != "yes" ]]; then
    cat >&2 <<MSG
Refusing to upload. AGENTS.md still says derived data never leaves the owner's machine.
Record the narrow exception in AGENTS.md and designs.decisions.md first (docs/DEPLOYMENT.md, section 3.3, step 0),
then run this again with PREREAD_EXCEPTION_RECORDED=yes.
MSG
    exit 3
  fi
  where="--remote"
  echo "Uploading to the REAL R2 bucket '$bucket'. Press Ctrl-C within 5 seconds to cancel."; sleep 5
else
  where="--local"
fi

cd "$here"   # wrangler.toml lives here; local state goes to ./.wrangler/state, which is gitignored
put() { # key file content-type
  wrangler r2 object put "$bucket/$1" --file "$2" --content-type "$3" "$where" >/dev/null
  echo "${mode#--} $bucket/$1" >>"$dir/uploaded-objects.txt"
  echo "put $1 ($(wc -c <"$2" | tr -d ' ') bytes)"
}
put "$prefix$pack" "$dir/$pack" application/octet-stream
put "${prefix}index.json" "$dir/index.json" application/json
