#!/usr/bin/env bash
# Lists the root partition of a built image and compares two listings: an image built
# without any customisation key must hold the same files as the image of the branch point. A listing has one
# line per path: path, type, mode, owner, size and the sha256 of a regular file (the target of a
# link). `diff` compares two listings without the paths that differ between any two builds; every
# excluded pattern in this file has its reason. With --calibration-helper the first
# listing is the one of an image without the touch calibration helper, and the
# comparison passes only when the second one differs from it by exactly the files of the helper (the
# paths, types, modes and owners below) and by nothing else. Needs Docker; the listing reads the whole
# root partition (about one minute). The images are never changed.
#
# Usage: rpi/test/image-listing.sh list IMAGE.img[.xz] LISTING
#        rpi/test/image-listing.sh diff [--calibration-helper] LISTING-A LISTING-B
set -euo pipefail

TEST_SCRIPT=image-listing.sh
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/test-common.sh
. "$here/lib/test-common.sh"
test_init_paths "$here"

usage() {
  sed -n '2,/^set -euo/p' "${BASH_SOURCE[0]}" | sed '$d' | sed 's/^# \{0,1\}//'
}

# Paths that change between any two builds, as extended regular expressions on the path column.
# Each one has its reason. The release file is compared without its BUILD_DATE line (listing-container.sh).
EXCLUDED=(
  # The time that fake-hwclock saved at the end of the build.
  '^/etc/fake-hwclock[.]data$'
  # Caches that the build fills with file times and hashes of the moment (fontconfig, the linker).
  '^/var/cache/(fontconfig|ldconfig)/'
  # The package lists of the OS repositories, as the repositories were at the time of the build. (The
  # installed packages, /var/lib/dpkg, are compared: they did not change between the two builds.)
  '^/var/lib/apt/lists/'
  # Logs of the package tools, with the times of the build.
  '^/var/log/'
)

# The files of the touch calibration helper (PI-18): path, type, mode, owner. They are the only files
# that --calibration-helper accepts in the second listing.
HELPER_FILES=(
  $'/usr/local/sbin/openresus-calibrate-touch\tf\t755\t0:0'
  $'/usr/local/share/openresus\td\t755\t0:0'
  $'/usr/local/share/openresus/calibrate\td\t755\t0:0'
  $'/usr/local/share/openresus/calibrate/99-openresus-touch-calibration.rules.template\tf\t644\t0:0'
  $'/usr/local/share/openresus/calibrate/target.html\tf\t644\t0:0'
)

# Prints a listing without the excluded paths. Argument: listing
filtered_listing() {
  local pattern
  pattern="$(printf '%s|' "${EXCLUDED[@]}")"
  awk -F'\t' -v pattern="${pattern%|}" '$1 !~ pattern' "$1"
}

# Compares two listings and passes only when the second one has exactly the files of HELPER_FILES in
# addition to the first and nothing else differs. Arguments: listing-before listing-after
diff_with_helper() {
  local differences added expected status=0
  differences="$(diff <(filtered_listing "$1") <(filtered_listing "$2"))" || true
  if printf '%s\n' "$differences" | grep -q '^[<]'; then
    printf '%s\n' "$differences" | grep '^[<]' | head -n 20
    tlog "image-listing.sh: a path of the first listing is missing or changed in the second (above)"
    status=1
  fi
  added="$(printf '%s\n' "$differences" | sed -n 's/^> //p' | cut -f1-4 | LC_ALL=C sort)"
  expected="$(printf '%s\n' "${HELPER_FILES[@]}" | LC_ALL=C sort)"
  if [ "$added" != "$expected" ]; then
    diff <(printf '%s\n' "$expected") <(printf '%s\n' "$added") || true
    tlog "image-listing.sh: the added paths are not the files of the helper (diff above: < expected, > found)"
    status=1
  fi
  if [ "$status" -eq 0 ]; then
    tlog "image-listing.sh: the second listing has the ${#HELPER_FILES[@]} files of the calibration helper and nothing else ($(filtered_listing "$1" | wc -l) paths compared, excluded patterns: ${#EXCLUDED[@]})"
  fi
  return "$status"
}

case "${1:-}" in
  list)
    [ "$#" -eq 3 ] || { usage >&2; tfail "arguments: list IMAGE LISTING"; }
    require_docker
    load_test_versions "$test_dir/versions.env"
    ensure_tools_image
    resolve_image "$2"
    output="$(cd "$(dirname "$3")" && pwd)/$(basename "$3")"
    work="$(mktemp -d "$out_dir/listing.XXXXXX")"
    trap 'rm -rf "$work"' EXIT
    docker run --rm --init --privileged --network none --volume /dev:/dev \
      --volume "$rpi_dir:/rpi:ro" --volume "$IMAGE_RAW:/image/image.img:ro" --volume "$work:/out" \
      --env IMAGE=/image/image.img "$TOOLS_IMAGE" bash /rpi/test/lib/listing-container.sh
    mv "$work/listing.txt" "$output"
    tlog "wrote $output ($(wc -l <"$output") paths)"
    ;;
  diff)
    if [ "${2:-}" = --calibration-helper ]; then
      [ "$#" -eq 4 ] || { usage >&2; tfail "arguments: diff --calibration-helper LISTING-A LISTING-B"; }
      diff_with_helper "$3" "$4"
      exit $?
    fi
    [ "$#" -eq 3 ] || { usage >&2; tfail "arguments: diff [--calibration-helper] LISTING-A LISTING-B"; }
    status=0
    diff <(filtered_listing "$2") <(filtered_listing "$3") || status=$?
    if [ "$status" -eq 0 ]; then
      tlog "image-listing.sh: the listings are the same ($(filtered_listing "$2" | wc -l) paths compared, excluded patterns: ${#EXCLUDED[@]})"
    else
      tlog "image-listing.sh: the listings differ (above)"
    fi
    exit "$status"
    ;;
  -h | --help)
    usage
    ;;
  *)
    usage >&2
    tfail "the first argument must be list or diff"
    ;;
esac
