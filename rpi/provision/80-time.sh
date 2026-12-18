#!/usr/bin/env bash
# Runs in the image chroot. Enables fake-hwclock (PI-10): the Raspberry Pi 4 has no battery-backed
# clock and the appliance has no network time, so the system saves the time at shutdown (and
# periodically) and restores it at the next boot. The clock then continues from the last save,
# never from 1970. The first value is saved at the end of the build (95-release.sh).
# The package enables its units itself; they are enabled here again so that the image does not
# depend on that, and checked.
set -euo pipefail

for unit in fake-hwclock-load.service fake-hwclock-save.service fake-hwclock-save.timer; do
  systemctl enable "$unit"
  state="$(systemctl is-enabled "$unit")"
  [ "$state" = "enabled" ] || { echo "80-time.sh: $unit is $state, expected enabled" >&2; exit 1; }
done
