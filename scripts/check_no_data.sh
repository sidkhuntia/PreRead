#!/usr/bin/env bash
# Fails if licensed data or derived data is tracked or staged.
set -euo pipefail
pat='\.(zst|jsonl|parquet|sqlite|duckdb)$|stl-hackathon-2026-grid-starter'
bad=$( (git ls-files; git diff --cached --name-only) | grep -Ei "$pat" || true)
if [ -n "$bad" ]; then echo "Data files found in repo:"; echo "$bad"; exit 1; fi
echo "ok: no data files tracked or staged"
