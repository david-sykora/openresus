#!/usr/bin/env bash
# Entry point inside the app build container (not on the host); rpi/test/build-inputs.sh starts it.
# Runs the checks of the build inputs that need no image: the repository checks of the static suite
# (PI-01, PI-02, PI-07, PI-11) and the checks of the commit an image is built from (PI-03). Mounts:
# /rpi (the rpi/ directory of the repository, read-only). The checks use `set -uo pipefail` without
# `set -e` (see check.sh).
set -uo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=check.sh
. "$here/check.sh"
# shellcheck source=static-checks-repo.sh
. "$here/static-checks-repo.sh"
# shellcheck source=static-checks-ref.sh
. "$here/static-checks-ref.sh"

echo "== Checks of the build inputs (no image) =="
run_repo_checks
run_ref_checks
check_summary "build-inputs.sh"
