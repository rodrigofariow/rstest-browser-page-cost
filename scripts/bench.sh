#!/usr/bin/env bash
# Runs each configuration ROUNDS times, interleaved, each run in a fresh systemd scope limited
# to CPUS CPUs and MEMORY of memory without swap, like a small CI runner. Appends one JSON line
# per run to RESULTS (default results/results.jsonl) and prints the medians.
#
# Needs Linux with cgroup v2 and a systemd user session. Elsewhere use docker/run.sh.
#
#   bash scripts/bench.sh                          # isolated and shared, 3 rounds
#   bash scripts/bench.sh isolated isolated-noprewarm shared
#   ROUNDS=5 CPUS=4 MEMORY=4G WORKERS=3 RESULTS=results/mine.jsonl bash scripts/bench.sh
#
# Configurations:
#   isolated             isolate: true  (a new BrowserContext + page per test file)
#   shared               isolate: false (each worker reuses one page for its files)
#   isolated-noprewarm   isolate: true, runner-page prewarm off
#   shared-noprewarm     isolate: false, runner-page prewarm off
set -euo pipefail
cd "$(dirname "$0")/.."

ROUNDS=${ROUNDS:-3}
CPUS=${CPUS:-4}
MEMORY=${MEMORY:-4G}
WORKERS=${WORKERS:-3}
RESULTS=${RESULTS:-results/results.jsonl}
if [ $# -gt 0 ]; then configs=("$@"); else configs=(isolated shared); fi

DIST=node_modules/@rstest/browser/dist/index.js
restore_dist() {
  if [ -f "$DIST.orig" ]; then mv "$DIST.orig" "$DIST"; fi
}
trap restore_dist EXIT

run() {
  local config=$1 isolate prewarm
  case $config in
    isolated) isolate=true prewarm=default ;;
    shared) isolate=false prewarm=default ;;
    isolated-noprewarm) isolate=true prewarm=0 ;;
    shared-noprewarm) isolate=false prewarm=0 ;;
    *) echo "unknown configuration: $config" >&2 && exit 1 ;;
  esac
  if [ "$prewarm" = 0 ]; then
    cp "$DIST" "$DIST.orig"
    # A constant in 1.0.0-beta.2, with no option: 0 starts no page ahead of its file.
    sed -i 's/const PREWARM_CAP_PER_BROWSER = 2;/const PREWARM_CAP_PER_BROWSER = 0;/' "$DIST"
    grep -q 'const PREWARM_CAP_PER_BROWSER = 0;' "$DIST"
  fi
  systemd-run --user --scope --quiet \
    -p CPUQuota=$((CPUS * 100))% -p MemoryMax="$MEMORY" -p MemorySwapMax=0 \
    env REPRO_ISOLATE="$isolate" REPRO_PREWARM="$prewarm" REPRO_WORKERS="$WORKERS" \
    node scripts/measure.mjs "$config" | tee -a "$RESULTS"
  restore_dist
}

mkdir -p results
for _ in $(seq "$ROUNDS"); do
  for config in "${configs[@]}"; do
    run "$config"
  done
done
node scripts/summarize.mjs "$RESULTS"
