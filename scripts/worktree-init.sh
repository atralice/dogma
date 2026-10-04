#!/usr/bin/env bash
# Prepare a fresh clone or worktree of AppMap: install, build what the web app and the CLI need,
# rebuild the CLI bundle, and check the map. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."

npm ci --no-audit --no-fund
npm run build:core
npm run build:ui
npm run bundle --workspace=@appmap/cli
# A branch with an open question that supersedes an answered decision fails validate on purpose (D-34): report it, keep going.
node cli/bin/map.mjs validate || echo "map validate failed: fix the map, or get the open decision it names answered."
node cli/bin/map.mjs doctor
