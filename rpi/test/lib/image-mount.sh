#!/usr/bin/env bash
# Runs inside a tools container started with --privileged and /dev (sourced by static-container.sh and
# mutate-container.sh, not on the host): mounts the two partitions of a raw image through loop devices
# and unmounts them again. Needs $IMAGE (the raw image file).
# Prints "start-bytes size-bytes" of partition number $1 of $IMAGE. Argument: number
image_partition_bytes() {
  sfdisk --dump "$IMAGE" | awk -v n="$1" '
    $2 == ":" && $1 ~ (n "$") { gsub(",", "", $4); gsub(",", "", $6); print $4 * 512, $6 * 512; exit }'
}

# Mounts partition $1 of $IMAGE at $2 through a loop device that mount makes and removes again at
# umount (the "loop" option sets autoclear, so no loop device can be left behind).
# Arguments: number directory options
image_mount_partition() {
  local start size
  read -r start size < <(image_partition_bytes "$1")
  [ -n "${start:-}" ] || { echo "image-mount.sh: partition $1 not found in $IMAGE" >&2; return 1; }
  mkdir -p "$2"
  mount -o "$3,loop,offset=$start,sizelimit=$size" "$IMAGE" "$2"
}

# Mounts the boot partition (1) at $1/boot and the root partition (2) at $1/root. The mode is ro
# (the loop devices are read-only; ext4 is mounted with noload, so nothing is replayed or written)
# or rw. Arguments: directory mode
image_mount() {
  local root_options="$2"
  [ "$2" = ro ] && root_options="ro,noload"
  image_mount_partition 1 "$1/boot" "$2"
  image_mount_partition 2 "$1/root" "$root_options"
}

# Unmounts what image_mount mounted, in reverse order (the loop devices go with them).
# Arguments: directory
image_unmount() {
  mountpoint -q "$1/root" && umount "$1/root"
  mountpoint -q "$1/boot" && umount "$1/boot"
  return 0
}
