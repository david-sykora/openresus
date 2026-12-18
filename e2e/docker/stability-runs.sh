#!/usr/bin/env bash
# Runs inside the pinned Playwright image, started by `e2e/docker/in-container.sh`
# when `E2E_VISUAL_MODE=stability` (`pnpm e2e:visual:stability`).
#
# Why: a baseline must be a pure function of the steps of its own test.
# The committed baselines are compared in several runs that differ in what runs
# before a test and in what runs next to it, and every run must pass without
# touching a baseline:
#
#   parallel          the default workers (playwright.config.ts, E2E_WORKERS): each worker has its
#                     own session server, fake clock and preview server
#   shuffle-<seed>    every test in a pseudo-random order, one worker (the seeds are fixed, so the
#                     orders are the same in every run; the order is printed by the list reporter)
#   alone <file>      each spec file by itself, so its tests start with a fresh server
#   repeat-each=2     every test twice, in parallel (the second run follows its own first run)
#
# The runs share one container, one install and one results folder; a failed run
# does not stop the others, so the summary lists every run that failed.

set -uo pipefail

if [ "$#" -ne 0 ]; then
  echo "stability-runs.sh: takes no arguments; it never writes baselines." >&2
  exit 2
fi

SHUFFLE_SEEDS=(7 13)
failed=()

run() {
  local name="$1"
  shift
  echo
  echo "=== stability run: ${name} ==="
  if ! pnpm exec playwright test --output "test-results/stability-${name}" "$@"; then
    failed+=("$name")
  fi
}

run "parallel" e2e/visual

# One worker runs the tests one after the other; --fully-parallel lets --shuffle move single
# tests, not only whole files.
for seed in "${SHUFFLE_SEEDS[@]}"; do
  run "shuffle-${seed}" e2e/visual --workers=1 --fully-parallel --shuffle="${seed}"
done

for spec in e2e/visual/*.spec.ts; do
  run "alone-$(basename "$spec" .spec.ts)" "$spec"
done

run "repeat-each-2" e2e/visual --repeat-each=2

echo
if [ "${#failed[@]}" -ne 0 ]; then
  echo "stability: FAILED runs: ${failed[*]}" >&2
  exit 1
fi
echo "stability: all runs passed (parallel, shuffle ${SHUFFLE_SEEDS[*]}, each spec alone, repeat-each=2)."
