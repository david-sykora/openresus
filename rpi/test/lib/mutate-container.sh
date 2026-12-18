#!/usr/bin/env bash
# Runs inside the tools container (not on the host): runs one command in a chroot of a COPY of the
# image (its boot partition is mounted at /boot/firmware), with arm64 programs run by qemu-user
# through the host's binfmt entry. rpi/test/mutate-image.sh uses it to make a deliberately broken
# image copy. Environment: IMAGE (the copy, read-write). Arguments: the command and its arguments,
# as seen from inside the image.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=image-mount.sh
. "$here/image-mount.sh"

cleanup() {
  mountpoint -q /mnt/image/root/boot/firmware && umount /mnt/image/root/boot/firmware
  mountpoint -q /mnt/image/root/proc && umount /mnt/image/root/proc
  mountpoint -q /mnt/image/root/dev && umount /mnt/image/root/dev
  image_unmount /mnt/image
}
trap cleanup EXIT

image_mount /mnt/image rw
mount --bind /dev /mnt/image/root/dev
mount -t proc proc /mnt/image/root/proc
mount --bind /mnt/image/boot /mnt/image/root/boot/firmware
chroot /mnt/image/root "$@"
sync
