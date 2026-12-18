#!/usr/bin/env bash
# Checks of the build inputs that need no image and no network (PI-01 to PI-03, PI-07, PI-11):
# the validation of versions.env and local.env (the Wi-Fi country key among them), the commit that
# an image is built from (the checked-out commit by default, or the one --ref names), and the
# documents of the build. They run in a container of the app build image, which has git and
# bash; the checks are the ones of the static suite that read no image, plus the ones that need
# git. Prints one line per check that starts with its requirement ID, a summary, and exits non-zero
# when a check failed. Needs Docker; about 30 seconds.
#
# Usage: rpi/test/build-inputs.sh
set -euo pipefail

TEST_SCRIPT=build-inputs.sh
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
rpi_dir="$(cd "$here/.." && pwd)"
# shellcheck source=../lib/common.sh
. "$rpi_dir/lib/common.sh"
# shellcheck source=../lib/config.sh
. "$rpi_dir/lib/config.sh"
# shellcheck source=lib/test-common.sh
. "$here/lib/test-common.sh"

usage() {
  sed -n '2,/^set -euo/p' "${BASH_SOURCE[0]}" | sed '$d' | sed 's/^# \{0,1\}//'
}

case "${1:-}" in
  '') ;;
  -h | --help)
    usage
    exit 0
    ;;
  *)
    usage >&2
    tfail "unknown argument '$1'"
    ;;
esac

export BUILD_STARTED_AT=$SECONDS
load_versions "$rpi_dir/versions.env"
require_docker
docker image inspect "$APP_BUILD_IMAGE" >/dev/null 2>&1 || docker pull --quiet "$APP_BUILD_IMAGE" >/dev/null ||
  tfail "the app build image $APP_BUILD_IMAGE is not here and could not be pulled"

docker run --rm --network none --volume "$rpi_dir:/rpi:ro" "$APP_BUILD_IMAGE" bash /rpi/test/lib/build-inputs-container.sh
