#!/usr/bin/env bash
# Runs inside the pinned Playwright image, started by `e2e/docker/visual.sh`.
# The working tree was extracted to /work; /out is the results folder of the
# host and /cache a named volume. Arguments are passed on to Playwright.
# With E2E_VISUAL_MODE=stability the runs of `e2e/docker/stability-runs.sh` are
# made instead of one Playwright run (`pnpm e2e:visual:stability`).

set -euo pipefail

export E2E_VISUAL_CONTAINER=1
export COREPACK_HOME=/cache/corepack
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
export npm_config_store_dir=/cache/pnpm-store

hand_back_results() {
  local status=$?
  rm -rf /out/test-results /out/snapshots
  if [ -d /work/test-results ]; then
    cp -R /work/test-results /out/test-results
  fi
  for snapshots in /work/e2e/visual/*-snapshots; do
    if [ -d "$snapshots" ]; then
      mkdir -p /out/snapshots
      cp -R "$snapshots" /out/snapshots/
    fi
  done
  chown -R "${HOST_UID}:${HOST_GID}" /out
  exit "$status"
}
trap hand_back_results EXIT

cd /work

# The version comes from the `packageManager` field of package.json.
corepack enable pnpm
# Lifecycle scripts are skipped: `prepare` installs git hooks (there is no git
# here) and the build tools do not need a postinstall step.
pnpm install --frozen-lockfile --ignore-scripts

if [ "${E2E_VISUAL_MODE:-compare}" = "stability" ]; then
  bash e2e/docker/stability-runs.sh "$@"
else
  # Leading arguments that do not start with "-" are spec files and replace the default folder.
  specs=()
  while [ "$#" -gt 0 ] && [[ "$1" != -* ]]; do
    specs+=("$1")
    shift
  done
  if [ "${#specs[@]}" -eq 0 ]; then
    specs=(e2e/visual)
  fi
  pnpm exec playwright test "${specs[@]}" "$@"
fi
