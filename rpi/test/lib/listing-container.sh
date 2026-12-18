#!/usr/bin/env bash
# Runs inside the tools container (not on the host): lists the root partition of an image, one line
# per path: path, type, mode, owner, size, and the sha256 of a regular file or the target of a
# symbolic link, separated by tabs, sorted by path; the hash of the release file leaves out
# its BUILD_DATE line. The image is mounted read-only.
# rpi/test/image-listing.sh starts it. Environment: IMAGE (the raw image file). Output: /out/listing.txt
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=image-mount.sh
. "$here/image-mount.sh"

cleanup() {
  cd /
  image_unmount /mnt/image
}
trap cleanup EXIT

image_mount_partition 2 /mnt/image/root ro,noload
cd /mnt/image/root
# The hash of a file is part of the line; a file that cannot be read stops the run.
find . -xdev -printf '%p\t%y\t%m\t%U:%G\t%s\t%l\0' |
  while IFS=$'\t' read -r -d '' path kind mode owner size target; do
    detail="$target"
    if [ "$kind" = f ]; then
      case "$path" in
        # The only line of the release file that changes between builds is the build date.
        ./etc/openresus-image-release) detail="$(grep -v '^BUILD_DATE=' -- "$path" | sha256sum | cut -d' ' -f1)" ;;
        *) detail="$(sha256sum -- "$path" | cut -d' ' -f1)" ;;
      esac
    fi
    printf '%s\t%s\t%s\t%s\t%s\t%s\n' "${path#.}" "$kind" "$mode" "$owner" "$size" "$detail"
  done | LC_ALL=C sort >/out/listing.txt
