#!/usr/bin/env bash
# Runs the visual suite (`e2e/visual`) inside the pinned Playwright image.
#
# Why: screenshot baselines depend on fonts and the rendering stack, so they
# are only reproducible in one fixed environment (docs/standards/testing.md,
# TE-10). CI runs the same image; baselines produced anywhere else are rejected.
#
# Usage (through the root scripts):
#   pnpm e2e:visual          compare against the committed baselines
#   pnpm e2e:visual:update   regenerate the baselines (commit them on their own)
#   pnpm e2e:visual:stability  compare in several test orders (E2E_VISUAL_MODE=stability,
#                              see e2e/docker/stability-runs.sh); never writes baselines
#
# How the host stays untouched: the working tree (tracked and untracked, not
# ignored files) is streamed into the container as a tar archive and extracted
# to a throw-away folder inside it. Dependencies are installed there with
# `pnpm install --frozen-lockfile`, so the host `node_modules` is never mounted
# and never modified, and no file in the repository is writable from the
# container. Only `test-results/visual-docker/` is mounted for results; its
# files are handed back to the calling user before the container exits.
#
# Targeted runs: arguments that do not start with "-" are spec files (or folders) and replace the
# default `e2e/visual`, for example `pnpm e2e:visual e2e/visual/landing.spec.ts`; the other
# arguments (`--grep=...`, `--workers=2`) go to Playwright unchanged. `E2E_WORKERS` and `CI` are
# passed on: with `CI` set and no `E2E_WORKERS` the container, like the host run, uses 2 workers.
# `CI` also turns on the CI retry (`retries: 1`) and the HTML reporter of `playwright.config.ts`
# in the container, as in the CI job; `pnpm gate` never sets it.
# The results do not collide with a host `pnpm e2e`: this run hands back its folder to
# `test-results/visual-docker/`, the host journeys write to `test-results/e2e/`.
#
# Stopping: the container has a name that is unique to the run (`E2E_VISUAL_CONTAINER_NAME`, set by
# `pnpm gate`; `openresus-visual-<pid>` otherwise). When this script gets SIGINT, SIGTERM or SIGHUP,
# it removes that container by name and ends, so a stopped run leaves no container behind (the
# gate also removes it by name after it stopped the process tree).
#
# Cache: the named volume `openresus-e2e-cache` keeps the pnpm store and the
# corepack download between runs (remove it with `docker volume rm`).

set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$repo_root"

# `pnpm e2e:visual -- <spec>` hands the separator on to the script; it is not an argument for Playwright.
if [ "${1:-}" = "--" ]; then
  shift
fi

CACHE_VOLUME="openresus-e2e-cache"
CONTAINER_NAME="${E2E_VISUAL_CONTAINER_NAME:-openresus-visual-$$}"
RESULTS_DIR="test-results/visual-docker"
SNAPSHOT_ROOT="e2e/visual"

if ! command -v docker >/dev/null 2>&1; then
  echo "visual.sh: docker is required to run the visual suite (see docs/standards/testing.md)." >&2
  exit 1
fi

# The image tag is derived from the exact Playwright pin, so they cannot drift apart.
playwright_version="$(node -p "require('./package.json').devDependencies['@playwright/test']")"
if ! [[ "$playwright_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "visual.sh: @playwright/test must be pinned to an exact version, found '$playwright_version'." >&2
  exit 1
fi
image="mcr.microsoft.com/playwright:v${playwright_version}-noble"

update=false
for arg in "$@"; do
  case "$arg" in
    --update-snapshots | --update-snapshots=*) update=true ;;
    *) ;;
  esac
done

rm -rf "$RESULTS_DIR"
mkdir -p "$RESULTS_DIR"

# Archive of the working tree: tracked and untracked files that git does not
# ignore, skipping tracked files that were deleted in the working tree.
archive_working_tree() {
  git ls-files -z --cached --others --exclude-standard |
    while IFS= read -r -d '' path; do
      if [ -e "$path" ]; then
        printf '%s\0' "$path"
      fi
    done |
    tar --create --null --files-from=- --file=-
}

# The pipeline runs in the background and the script waits for it, so that a signal reaches the trap
# at once (a foreground pipeline would delay it until the container ended on its own).
stop_container() {
  docker rm --force "$CONTAINER_NAME" >/dev/null 2>&1 || true
}
docker_pid=""
stopped_by_signal() {
  stop_container
  if [ -n "$docker_pid" ]; then
    kill "$docker_pid" 2>/dev/null || true
  fi
  exit 143
}
trap stopped_by_signal INT TERM HUP

archive_working_tree | docker run --rm --init --interactive --ipc=host \
  --name "$CONTAINER_NAME" \
  --volume "${CACHE_VOLUME}:/cache" \
  --volume "${repo_root}/${RESULTS_DIR}:/out" \
  --env "HOST_UID=$(id -u)" \
  --env "HOST_GID=$(id -g)" \
  --env "E2E_VISUAL_MODE=${E2E_VISUAL_MODE:-compare}" \
  ${E2E_WORKERS:+--env "E2E_WORKERS=${E2E_WORKERS}"} \
  ${CI:+--env "CI=${CI}"} \
  --workdir /work \
  "$image" \
  bash -c 'mkdir -p /work && tar --extract --directory /work && exec bash /work/e2e/docker/in-container.sh "$@"' \
  visual-in-container "$@" &
docker_pid=$!
status=0
wait "$docker_pid" || status=$?
trap - INT TERM HUP
if [ "$status" -ne 0 ]; then
  exit "$status"
fi

if [ "$update" = true ]; then
  # Copy only the snapshot folders back, as the calling user, into the tracked tree.
  cp -R "${RESULTS_DIR}/snapshots/." "${SNAPSHOT_ROOT}/"
  echo "visual.sh: baselines updated in ${SNAPSHOT_ROOT}; commit them as 'test(visual): update baselines for <reason>'."
fi
