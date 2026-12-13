#!/usr/bin/env bash
# Full local rehearsal of the judges' deployment with a SYNTHETIC league. Nothing is uploaded: KV and the
# Worker run in Wrangler's local simulation on this machine, the password is a throwaway made up per run.
#   deploy/option-b/rehearse.sh [--keep]     --keep leaves the server running for a manual look (Ctrl-C to stop)
#   REHEARSE_SKIP_TYPECHECK=1 builds the web app without tsc (rehearsal only; a real deploy needs `pnpm build:judge`)
# Steps: synthetic cache -> export -> verify -> build web with VITE_JUDGE=1 -> local KV (chunked) -> wrangler dev -> smoke test
# and web/src/api.ts (judge mode) run against the live local Worker.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
work="${REHEARSE_DIR:-${TMPDIR:-/tmp}/preread-rehearsal}"
port="${PORT:-8787}"
pass="rehearsal-$(openssl rand -hex 6)"
rm -rf "$work"; mkdir -p "$work"
cd "$root"

echo "== 1/6 synthetic cache"
uv run --extra serve --extra analysis python -m preread.synthetic --out "$work/cache"
echo "== 2/6 export (selection: deploy/option-b/selection.toml)"
PREREAD_CACHE="$work/cache" STL_DATA_DIR="$work/no-raw-data" \
  uv run --extra serve --extra analysis python scripts/export_aggregates.py --out "$work/export"
uv run --extra serve --extra analysis python scripts/export_aggregates.py --verify "$work/export"
echo "== 3/6 web build with VITE_JUDGE=1"
[[ -d web/node_modules ]] || { echo "run: cd web && pnpm install   (once)" >&2; exit 1; }
if [[ "${REHEARSE_SKIP_TYPECHECK:-}" == "1" ]]; then
  echo "(REHEARSE_SKIP_TYPECHECK=1: building without tsc; fix type errors before a real deploy)"
  (cd web && VITE_JUDGE=1 pnpm exec vite build --outDir dist-judge --emptyOutDir >/dev/null)
else
  (cd web && pnpm build:judge >/dev/null)
fi
echo "== 4/6 local KV (chunked, verified, then activated)"
bash deploy/option-b/upload.sh --local "$work/export"
echo "== 5/6 wrangler dev (local)"
cd deploy/option-b
wrangler dev --local --port "$port" --var "JUDGE_PASS:$pass" >"$work/wrangler.log" 2>&1 &
pid=$!
trap 'kill $pid 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do
  curl -s -o /dev/null "http://127.0.0.1:$port/" && break
  kill -0 $pid 2>/dev/null || { cat "$work/wrangler.log"; exit 1; }
  sleep 1
done
echo "== 6/6 smoke test and the real judge-build loaders"
JUDGE_PASS="$pass" node smoke.mjs --base "http://127.0.0.1:$port" --requests "$work/export/requests.json"
(cd "$root/web" && LIVE_PASS="$pass" LIVE_BASE="http://127.0.0.1:$port" \
  pnpm exec vitest run --config ../deploy/option-b/test/live/vitest.config.ts)
if [[ "${1:-}" == "--keep" ]]; then
  echo "Open http://127.0.0.1:$port  user: judge  password: $pass   (Ctrl-C to stop)"
  wait $pid
fi
