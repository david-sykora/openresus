#!/usr/bin/env bash
# Runs inside the boot container (sourced by boot-container.sh, not on the host): makes the disposable
# qcow2 overlay of the image and puts into the overlay the two things the boot test needs:
# the modules of the pinned Debian kernel and a test key in the administrator's authorized_keys.
# The input image is the read-only backing file and is never written. The overlay is edited through
# a FUSE export of qemu-storage-daemon and a loop device, so the host needs neither nbd nor
# libguestfs. Needs $work (a writable directory), $IMAGE (the raw image), $KERNEL_VERSION.

work="${work:?boot-container.sh sets work}"
OVERLAY_RAW=/run/overlay-raw
OVERLAY_MNT=/mnt/overlay

# Prints "start-bytes size-bytes" of partition number $1 of the image. Argument: number
partition_bytes() {
  sfdisk --dump "$IMAGE" | awk -v n="$1" '
    $2 == ":" && $1 ~ (n "$") { gsub(",", "", $4); gsub(",", "", $6); print $4 * 512, $6 * 512; exit }'
}

# Starts the FUSE export of the overlay and waits until it shows the whole disk size.
overlay_export_start() {
  touch "$OVERLAY_RAW"
  qemu-storage-daemon \
    --blockdev "driver=file,node-name=overlay-file,filename=$work/overlay.qcow2" \
    --blockdev "driver=qcow2,node-name=overlay,file=overlay-file" \
    --export "type=fuse,id=overlay-export,node-name=overlay,mountpoint=$OVERLAY_RAW,writable=on" \
    --pidfile "$work/qsd.pid" --daemonize
  local waited=0
  while [ "$(stat -c %s "$OVERLAY_RAW")" -eq 0 ] && [ "$waited" -lt 50 ]; do
    sleep 0.2
    waited=$((waited + 1))
  done
}

# Unmounts, and stops the export so that QEMU can open the overlay (the loop devices that mount made
# go away with the mounts).
overlay_export_stop() {
  mountpoint -q "$OVERLAY_MNT/boot" && umount "$OVERLAY_MNT/boot"
  mountpoint -q "$OVERLAY_MNT" && umount "$OVERLAY_MNT"
  if [ -f "$work/qsd.pid" ]; then
    local pid waited=0
    pid="$(cat "$work/qsd.pid")"
    kill "$pid" 2>/dev/null || true
    while kill -0 "$pid" 2>/dev/null && [ "$waited" -lt 100 ]; do
      sleep 0.1
      waited=$((waited + 1))
    done
    rm -f "$work/qsd.pid"
  fi
  mountpoint -q "$OVERLAY_RAW" && umount "$OVERLAY_RAW"
  return 0
}

# Mounts partition $1 of the export at $2 through a loop device that mount removes again at umount.
# Arguments: number directory options
overlay_mount_partition() {
  local start size
  read -r start size < <(partition_bytes "$1")
  [ -n "${start:-}" ] || { echo "boot-overlay.sh: partition $1 not found in the image" >&2; return 1; }
  mkdir -p "$2"
  mount -o "$3,loop,offset=$start,sizelimit=$size" "$OVERLAY_RAW" "$2"
}

# Creates the overlay and edits it. Arguments: public-key-file
prepare_overlay() {
  local pubkey_file="$1" authorized
  qemu-img create -q -f qcow2 -F raw -b "$IMAGE" "$work/overlay.qcow2" || { echo "boot-overlay.sh: qemu-img create failed" >&2; return 1; }
  overlay_export_start
  [ "$(stat -c %s "$OVERLAY_RAW")" -gt 0 ] || { echo "boot-overlay.sh: the FUSE export of the overlay did not start" >&2; return 1; }
  overlay_mount_partition 2 "$OVERLAY_MNT" rw || { echo "boot-overlay.sh: mounting the root partition failed" >&2; return 1; }
  overlay_mount_partition 1 "$OVERLAY_MNT/boot" ro || { echo "boot-overlay.sh: mounting the boot partition failed" >&2; return 1; }

  # The image keeps its kernel command line in the boot partition; the test reuses its words.
  CMDLINE_FROM_IMAGE="$(cat "$OVERLAY_MNT/boot/cmdline.txt")"
  [ -n "$CMDLINE_FROM_IMAGE" ] || { echo "boot-overlay.sh: cmdline.txt of the image is empty" >&2; return 1; }
  umount "$OVERLAY_MNT/boot" || { echo "boot-overlay.sh: unmounting the boot partition failed" >&2; return 1; }

  # 1. The modules of the Debian kernel (the image has only its own Raspberry Pi kernels).
  [ -d "$OVERLAY_MNT/usr/lib/modules" ] || { echo "boot-overlay.sh: the image has no /usr/lib/modules" >&2; return 1; }
  cp -a "/kernel/modules/$KERNEL_VERSION" "$OVERLAY_MNT/usr/lib/modules/" || { echo "boot-overlay.sh: copying the modules failed" >&2; return 1; }
  [ -f "$OVERLAY_MNT/usr/lib/modules/$KERNEL_VERSION/modules.dep" ] || { echo "boot-overlay.sh: the modules were not copied completely" >&2; return 1; }
  # 2. The test key, after the key of the build (the administrator keeps its own file mode).
  authorized="$OVERLAY_MNT/home/administrator/.ssh/authorized_keys"
  [ -f "$authorized" ] || { echo "boot-overlay.sh: $authorized is missing in the image" >&2; return 1; }
  cat "$pubkey_file" >>"$authorized" || { echo "boot-overlay.sh: adding the test key failed" >&2; return 1; }
  grep -qF "$(cut -d' ' -f2 "$pubkey_file")" "$authorized" || { echo "boot-overlay.sh: the test key is not in authorized_keys" >&2; return 1; }
  sync || return 1
  overlay_export_stop
}
