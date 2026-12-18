#!/usr/bin/env bash
# Runs inside the boot container (sourced by boot-container.sh, not on the host): reboots the guest
# and checks that the data and the services survive, and that the wired profile of the
# README does not come back by itself (PI-07). Needs the helpers of boot-guest.sh and
# boot-checks-base.sh, and $work (a state directory) .

work="${work:?boot-container.sh sets work}"
STATE_DIR="$work/state"

# Records what must survive a reboot: boot id, clock, database identity.
record_state() {
  mkdir -p "$STATE_DIR"
  g cat /proc/sys/kernel/random/boot_id >"$STATE_DIR/boot_id"
  g date -u +%s >"$STATE_DIR/clock"
  gsudo stat -c '%i %s' /var/lib/openresus/openresus.sqlite >"$STATE_DIR/database"
}

boot_id_changed() {
  local now
  now="$(g cat /proc/sys/kernel/random/boot_id)" || return 1
  [ "$now" != "$(cat "$STATE_DIR/boot_id")" ]
}

check_reboot() {
  record_state
  # The connection ends with the shutdown, so the exit status of the command is not checked.
  gsudo systemctl reboot || true
  sleep 5
  wait_until "$BOOT_TIMEOUT" 10 boot_id_changed || {
    echo "no new boot within ${BOOT_TIMEOUT}s; the end of the console:"
    serial_tail 20
    return 1
  }
}

check_database_survived() {
  local before after
  before="$(cat "$STATE_DIR/database")"
  after="$(gsudo stat -c '%i %s' /var/lib/openresus/openresus.sqlite)"
  # Same file (inode); the server may have grown it, but it must not be smaller.
  expect_eq "inode of the database" "${before%% *}" "${after%% *}"
  [ "${after##* }" -ge "${before##* }" ] || { echo "the database shrank: $before -> $after"; return 1; }
  expect_eq "database header" "SQLite format 3" "$(gsudo head -c 15 /var/lib/openresus/openresus.sqlite)"
}

services_back() {
  [ "$(g systemctl is-active openresus.service)" = active ] &&
    [ "$(g systemctl is-active kiosk.service)" = active ] &&
    [ "$(g systemctl is-active openresus-firewall.service)" = active ] &&
    [ "$(g systemctl is-active ssh.service)" = active ]
}

check_services_after_reboot() {
  wait_until "$BOOT_TIMEOUT" 10 services_back || {
    echo "services after the reboot: $(g systemctl is-active openresus.service kiosk.service openresus-firewall.service ssh.service | tr '\n' ' ')"
    return 1
  }
  expect_eq "status of /api/health" 200 "$(http_status /api/health)"
  expect_eq "status of /" 200 "$(http_status /)"
}

check_hotspot_after_reboot() {
  wait_until "$BOOT_TIMEOUT" 5 hotspot_up || { echo "wlan0 has no $AP_ADDRESS/24 after the reboot"; return 1; }
  expect_eq "connection on wlan0" openresus-ap "$(gsudo nmcli -g GENERAL.CONNECTION device show wlan0)"
  # The profile of the README never connects by itself: autoconnect is off and NetworkManager did not
  # activate it at this boot. (In the test the port already has its address from the initrd, so
  # NetworkManager may report the profile as the one in use; that is not an activation.)
  expect_eq "autoconnect of wired-temporary" no "$(gsudo nmcli -g connection.autoconnect connection show wired-temporary)"
  local log
  log="$(gsudo journalctl -u NetworkManager -b --no-pager)"
  [[ "$log" != *"auto-activating connection 'wired-temporary'"* ]] || { echo "NetworkManager auto-activated wired-temporary"; return 1; }
}

check_clock_after_reboot() {
  local before now
  before="$(cat "$STATE_DIR/clock")"
  now="$(g date -u +%s)"
  # The VM clock restarts in 2020; fake-hwclock must bring it back to at least the time before.
  [ "$now" -ge "$before" ] || { echo "the clock went back: $before -> $now"; return 1; }
}

run_reboot_checks() {
  check PI-06 "the guest reboots (a new boot id) and SSH returns" check_reboot
  check PI-06 "after the reboot the database file still exists (same inode, SQLite header)" check_database_survived
  check PI-06 "after the reboot openresus, kiosk, firewall and ssh are active and the web app answers" check_services_after_reboot
  check PI-07 "after the reboot the hotspot is up again and wired-temporary did not connect" check_hotspot_after_reboot
  check PI-10 "after the reboot the clock is not before the time recorded before it (fake-hwclock)" check_clock_after_reboot
}
