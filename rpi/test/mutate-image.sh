#!/usr/bin/env bash
# Makes a deliberately broken COPY of an image, to show that the suites fail when they should
# (rpi/TESTING.md, "Showing that a suite can fail"). It copies the image to OUTPUT.img (a sparse
# copy; the input is never changed) and runs one command in a chroot of the copy, with arm64 programs
# run by qemu-user. Needs Docker and the arm64 binfmt registration.
#
# Usage: rpi/test/mutate-image.sh IMAGE.img[.xz] OUTPUT.img -- COMMAND [ARGUMENT...]
# Example: give the administrator a password, then run the static suite on the copy:
#   rpi/test/mutate-image.sh rpi/out/openresus-rpi4-1.2.0-r1.img.xz rpi/cache/test/broken.img \
#     -- usermod --password '$6$salt$abcdefghijklmnopqrstuv' administrator
#   rpi/test/static.sh rpi/cache/test/broken.img
set -euo pipefail

TEST_SCRIPT=mutate-image.sh
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/test-common.sh
. "$here/lib/test-common.sh"
test_init_paths "$here"

usage() {
  sed -n '2,/^set -euo/p' "${BASH_SOURCE[0]}" | sed '$d' | sed 's/^# \{0,1\}//'
}

if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then
  usage
  exit 0
fi
[ "$#" -ge 4 ] && [ "$3" = "--" ] || { usage >&2; tfail "arguments: IMAGE OUTPUT.img -- COMMAND..."; }
image_argument="$1"
output="$2"
shift 3
case "$output" in *.img) ;; *) tfail "the output must be a .img file" ;; esac

require_docker
load_test_versions "$test_dir/versions.env"
ensure_tools_image
resolve_image "$image_argument"
mkdir -p "$(dirname "$output")"
output="$(cd "$(dirname "$output")" && pwd)/$(basename "$output")"
[ "$output" != "$IMAGE_RAW" ] || tfail "the output must not be the input"
cp --sparse=always "$IMAGE_RAW" "$output"

loops_before="$(loop_device_count)"
docker run --rm --init --privileged --network none --volume /dev:/dev \
  --volume "$rpi_dir:/rpi:ro" --volume "$output:/image/image.img" \
  --env IMAGE=/image/image.img \
  "$TOOLS_IMAGE" bash /rpi/test/lib/mutate-container.sh "$@"
[ "$(loop_device_count)" -le "$loops_before" ] || tfail "a loop device was left attached (losetup --list)"
tlog "wrote $output"
