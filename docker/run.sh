#!/usr/bin/env bash
# The same benchmark as scripts/bench.sh, for macOS, Windows or any Docker host: each run is a
# fresh container limited to CPUS CPUs and MEMORY of memory without swap.
#
#   bash docker/run.sh                     # isolated and shared, 3 rounds
#   ROUNDS=5 bash docker/run.sh isolated isolated-noprewarm shared
#
# On Docker Desktop, give its VM more CPUs and memory than CPUS and MEMORY, or the limits
# are never reached.
set -euo pipefail
cd "$(dirname "$0")/.."

ROUNDS=${ROUNDS:-3}
CPUS=${CPUS:-4}
MEMORY=${MEMORY:-4g}
WORKERS=${WORKERS:-3}
RESULTS=${RESULTS:-results/results.jsonl}
IMAGE=rstest-browser-shared-pages-repro
if [ $# -gt 0 ]; then configs=("$@"); else configs=(isolated shared); fi

docker build -f docker/Dockerfile -t "$IMAGE" .
mkdir -p results .rstest

run() {
  local config=$1 isolate prewarm
  case $config in
    isolated) isolate=true prewarm=default ;;
    shared) isolate=false prewarm=default ;;
    isolated-noprewarm) isolate=true prewarm=0 ;;
    shared-noprewarm) isolate=false prewarm=0 ;;
    *) echo "unknown configuration: $config" >&2 && exit 1 ;;
  esac
  # Chromium needs more shared memory than Docker's 64 MB default (Playwright's advice).
  docker run --rm --ipc=host \
    --cpus="$CPUS" --memory="$MEMORY" --memory-swap="$MEMORY" \
    -e REPRO_ISOLATE="$isolate" -e REPRO_PREWARM="$prewarm" -e REPRO_WORKERS="$WORKERS" \
    -e REPRO_TRACE="${REPRO_TRACE:-0}" \
    -v "$PWD/results:/repro/results" -v "$PWD/.rstest:/repro/.rstest" \
    "$IMAGE" bash -c '
      set -euo pipefail
      if [ "$REPRO_PREWARM" = 0 ]; then
        dist=node_modules/@rstest/browser/dist/index.js
        sed -i "s/const PREWARM_CAP_PER_BROWSER = 2;/const PREWARM_CAP_PER_BROWSER = 0;/" "$dist"
        grep -q "const PREWARM_CAP_PER_BROWSER = 0;" "$dist"
      fi
      node scripts/measure.mjs "$0"
    ' "$config" | tee -a "$RESULTS"
}

for _ in $(seq "$ROUNDS"); do
  for config in "${configs[@]}"; do
    run "$config"
  done
done
node scripts/summarize.mjs "$RESULTS"
