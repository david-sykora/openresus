#!/usr/bin/env bash
# Entry point inside the boot container (not on the host); rpi/test/boot.sh starts it. It makes the
# overlay, starts QEMU, runs the boot checks and stops everything again.
# Environment: IMAGE (raw image, read-only), KERNEL_VERSION, BOOT_TIMEOUT (seconds), SSH_PORT,
# HTTP_PORT, SMP, MEMORY, and optionally /input/local.env and /input/admin-key. Artefacts go to /out.
# The checks use `set -uo pipefail` without `set -e` (see check.sh).
set -uo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
work=/work
TEST_KEY="$work/test_key"
SECONDS=0
BOOT_STARTED=0

# shellcheck source=check.sh
. "$here/check.sh"
# shellcheck source=boot-overlay.sh
. "$here/boot-overlay.sh"
# shellcheck source=boot-guest.sh
. "$here/boot-guest.sh"
# shellcheck source=boot-checks-base.sh
. "$here/boot-checks-base.sh"
# shellcheck source=boot-checks-touch.sh
. "$here/boot-checks-touch.sh"
# shellcheck source=boot-checks-ap.sh
. "$here/boot-checks-ap.sh"
# shellcheck source=boot-checks-reboot.sh
. "$here/boot-checks-reboot.sh"

cleanup() {
  [ -z "${PEER_PID:-}" ] || kill "$PEER_PID" 2>/dev/null || true
  if qemu_alive; then
    kill "$QEMU_PID" 2>/dev/null || true
    wait "$QEMU_PID" 2>/dev/null || true
  fi
  overlay_export_stop 2>/dev/null || true
  cp "$work/serial.log" /out/boot-serial.log 2>/dev/null || true
  cp "$work/cmdline.txt" /out/boot-cmdline.txt 2>/dev/null || true
}
trap cleanup EXIT

main() {
  echo "== Preparing the overlay (modules of kernel $KERNEL_VERSION, test key) =="
  ssh-keygen -q -t ed25519 -N '' -C 'openresus-boot-test' -f "$TEST_KEY"
  prepare_overlay "$TEST_KEY.pub" || { echo "boot.sh: preparing the overlay failed" >&2; return 2; }
  echo "overlay ready after ${SECONDS}s"

  echo "== Starting the virtual machine (timeout ${BOOT_TIMEOUT}s) =="
  start_qemu
  BOOT_STARTED=$SECONDS
  if ! wait_until "$BOOT_TIMEOUT" 10 guest_ssh_ready; then
    echo "boot.sh: no SSH login within ${BOOT_TIMEOUT}s; the end of the console:" >&2
    serial_tail 40 >&2
    return 3
  fi
  echo "SSH login possible ${SECONDS}s after the start of the script ($((SECONDS - BOOT_STARTED))s after QEMU started)"

  # A host on the wired side for the firewall check: it answers on 127.0.0.1 of this container, which
  # the emulated user-mode network shows to the guest as 10.0.2.2.
  mkdir -p "$work/peer"
  printf '%s' "$PEER_MARKER" >"$work/peer/marker"
  python3 -I -m http.server "$PEER_PORT" --bind 127.0.0.1 --directory "$work/peer" >"$work/peer.log" 2>&1 &
  PEER_PID=$!

  echo
  echo "== Boot checks =="
  run_base_checks
  run_touch_boot_checks
  run_ap_checks
  run_reboot_checks
  echo
  check_summary "boot.sh"
  status=$?
  {
    printf 'total=%s\nfailed=%s\nok_ids=%s\nseconds=%s\n' "$CHECK_TOTAL" "$CHECK_FAILED" "${CHECK_OK_IDS# }" "$SECONDS"
  } >/out/boot-result.txt
  return "$status"
}

main
