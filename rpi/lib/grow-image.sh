#!/usr/bin/env bash
# Runs inside a build container (not on the host): grows the root partition and its file system of
# the decompressed base image to IMAGE_SIZE (PI-03: the packages need more room than the base image
# has). The file system tools of the Packer builder image are too old for the file systems of
# Raspberry Pi OS Trixie, so this is done here, in two phases that run in two containers:
#   partition   (builder image) makes the image file IMAGE_SIZE big and stretches partition 2 to its end
#   filesystem  (app build image, privileged, with /dev) checks and grows the file system in partition 2
# The partition table and the partition ids stay as they are, so the boot configuration of the base
# image still finds its root file system. Arguments: phase image-file size
set -euo pipefail

phase="$1"
image="$2"
size="$3"

case "$phase" in
  partition)
    truncate --size "$size" "$image"
    echo ', +' | sfdisk --no-reread --no-tell-kernel --quiet -N 2 "$image"
    sfdisk --dump "$image"
    ;;
  filesystem)
    # Partition 2 is the last one, so a loop device that starts at its first sector and has no size
    # limit covers exactly the partition.
    # The start sector of partition 2 is a 32-bit number at byte 446 + 16 + 8 of the partition table.
    start_sector="$(od -An -t u4 -j $((446 + 16 + 8)) -N 4 "$image" | tr -d ' ')"
    loop="$(losetup --find --show --offset "$((start_sector * 512))" "$image")"
    trap 'losetup --detach "$loop"' EXIT
    # e2fsck exits with 1 when it repaired something harmless (for example the free block count).
    e2fsck_status=0
    e2fsck -f -p "$loop" || e2fsck_status=$?
    [ "$e2fsck_status" -le 1 ] || { echo "grow-image.sh: e2fsck failed (exit $e2fsck_status)" >&2; exit 1; }
    resize2fs "$loop"
    ;;
  *)
    echo "grow-image.sh: unknown phase '$phase'" >&2
    exit 2
    ;;
esac
