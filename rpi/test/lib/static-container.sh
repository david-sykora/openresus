#!/usr/bin/env bash
# Entry point inside the static container (not on the host); rpi/test/static.sh starts it. The
# container is privileged and has /dev, so that it can map the partitions of the image to loop
# devices. It mounts the image READ-ONLY, makes a throw-away chroot of it (an overlay with its upper
# layer in memory) for the programs that must run, and runs the checks.
# Environment: IMAGE (raw image file, read-only), IMAGE_INPUT_PATH (the image as given, for the
# files next to it, optional). Mounts: /rpi (rpi/ of the repository, read-only), /out (results),
# /input/local.env, /input/custom (the custom folder that local.env names) and /input/admin-key.pub
# (all optional). The checks use `set -uo pipefail` without
# `set -e` (see check.sh).
set -uo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT=/mnt/image/root
BOOT=/mnt/image/boot
RUN=/mnt/run

# shellcheck source=check.sh
. "$here/check.sh"
# shellcheck source=image-mount.sh
. "$here/image-mount.sh"
# shellcheck source=static-checks-system.sh
. "$here/static-checks-system.sh"
# shellcheck source=static-checks-app.sh
. "$here/static-checks-app.sh"
# shellcheck source=static-checks-network.sh
. "$here/static-checks-network.sh"
# shellcheck source=static-checks-repo.sh
. "$here/static-checks-repo.sh"
# shellcheck source=static-checks-custom.sh
. "$here/static-checks-custom.sh"
# shellcheck source=static-checks-touch.sh
. "$here/static-checks-touch.sh"

cleanup() {
  local target
  for target in "$RUN/proc" "$RUN/dev" "$RUN" /mnt/overlay-store; do
    mountpoint -q "$target" && umount "$target"
  done
  image_unmount /mnt/image
}
trap cleanup EXIT

main() {
  image_mount /mnt/image ro || { echo "static.sh: mounting the image failed" >&2; return 2; }

  # The chroot: the image as lower layer, a tmpfs as upper layer; nothing reaches the image.
  mkdir -p /mnt/overlay-store "$RUN"
  mount -t tmpfs tmpfs /mnt/overlay-store
  mkdir -p /mnt/overlay-store/upper /mnt/overlay-store/work
  mount -t overlay overlay -o "lowerdir=$ROOT,upperdir=/mnt/overlay-store/upper,workdir=/mnt/overlay-store/work" "$RUN"
  mount --bind /dev "$RUN/dev"
  mount -t proc proc "$RUN/proc"

  echo "== Checks of the image (read-only; programs run in a throw-away chroot under qemu-user) =="
  run_repo_checks
  run_system_checks
  run_app_checks
  run_network_checks
  run_custom_checks
  run_touch_checks
  echo
  check_summary "static.sh"
  status=$?
  printf 'total=%s\nfailed=%s\nok_ids=%s\n' "$CHECK_TOTAL" "$CHECK_FAILED" "${CHECK_OK_IDS# }" >/out/static-result.txt
  return "$status"
}

main
