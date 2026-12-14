#!/usr/bin/env bash
# Deploy the judges' Worker to workers.dev with the real KV namespace id and the password secret.
#   deploy/option-b/deploy.sh PASSWORD_FILE
# The Worker never runs without a password: the secret is set BEFORE the code that reads it is public, and the Worker
# answers 503 until it exists. PASSWORD_FILE holds the password on one line; it is piped to wrangler and never
# printed. The web build must exist (cd web && pnpm build:judge). The real KV namespace id goes into the
# gitignored wrangler.deploy.toml only.
set -euo pipefail

pwfile="${1:-}"
[[ -s "$pwfile" ]] || { echo "usage: $0 PASSWORD_FILE" >&2; exit 2; }
here="$(cd "$(dirname "$0")" && pwd)"
ns_title="${PREREAD_KV_NAMESPACE:-preread-judge-aggregates}"
cd "$here"
[[ -f ../../web/dist-judge/index.html ]] || { echo "build the judge web app first: cd web && pnpm build:judge" >&2; exit 1; }

ns_id="$(wrangler kv namespace list 2>/dev/null | jq -r --arg t "$ns_title" '[.[] | select(.title == $t)][0].id // empty')"
[[ -n "$ns_id" ]] || { echo "KV namespace '$ns_title' not found; run upload.sh --remote first" >&2; exit 1; }
sed "s/00000000000000000000000000000000/$ns_id/" wrangler.toml >wrangler.deploy.toml

# The secret travels WITH the deploy (--secrets-file), so the Worker never exists without a password. JSON, so a "$" in
# the password is not expanded. The file is mode 600 and removed on exit.
secret_dir="$(mktemp -d /tmp/preread-deploy.XXXXXX)"
sf="$secret_dir/secrets.json"
trap 'rm -f "$sf"; rmdir "$secret_dir"' EXIT
( umask 077; jq -n --rawfile p "$pwfile" '{JUDGE_PASS: ($p | rtrimstr("\n") | rtrimstr("\r"))}' >"$sf" )
wrangler deploy -c wrangler.deploy.toml --secrets-file "$sf" 2>&1 | grep -v -i "JUDGE_PASS" | tail -12
