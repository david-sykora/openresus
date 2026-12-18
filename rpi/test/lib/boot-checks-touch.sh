#!/usr/bin/env bash
# Runs inside the boot container (sourced by boot-container.sh, not on the host): the checks of the
# touch calibration helper in the booted image (PI-18 to PI-22). The emulated machine
# has a USB tablet (an absolute pointer that reports itself as a mouse), so the helper finds a real
# evdev device; QMP sends the taps. (1) A run without taps and a short --timeout fails with the timeout
# message and the kiosk is back, with the unchanged command line. (2) A complete run with nine taps on
# the targets, with --install: the matrix is the identity (the tablet spans the whole display), the rule
# is written, and udev lists the matrix for the device. Needs the helpers of boot-guest.sh and
# boot-checks-base.sh (need_kiosk, screendump, qmp socket), check.sh, $work, $BOOT_TIMEOUT and /out.

work="${work:?boot-container.sh sets work}"
TOUCH_DROPIN=/run/systemd/system/kiosk.service.d/99-openresus-calibrate.conf
TOUCH_PAGE_URL=file:///usr/local/share/openresus/calibrate/target.html
TOUCH_RULE=/etc/udev/rules.d/99-openresus-touch-calibration.rules
TOUCH_HELPER=/usr/local/sbin/openresus-calibrate-touch

# The digest of the unit as systemd shows it (the unit file and every drop-in, so a leftover drop-in changes it).
kiosk_unit_digest() {
  gsudo systemctl cat kiosk.service | sha256sum | cut -d' ' -f1
}

# True when Chromium runs on the home page and not on another page.
kiosk_runs_home_page() {
  local lines
  lines="$(g pgrep -u kiosk -a -f -- 'http://localhost/')" || return 1
  [[ "$lines" != *file://* ]]
}

# True when Chromium of the kiosk runs on the target page.
kiosk_runs_target_page() {
  g pgrep -u kiosk -f -- "$TOUCH_PAGE_URL" >/dev/null
}

touch_dropin_exists() {
  gsudo test -e "$TOUCH_DROPIN"
}

# Sends one tap of the USB tablet through QMP: moves to the position (0..32767 on both axes), presses
# and releases the left button. Arguments: x y
qmp_tap() {
  local reply
  reply="$({
    printf '{"execute":"qmp_capabilities"}\n'
    printf '{"execute":"input-send-event","arguments":{"events":[{"type":"abs","data":{"axis":"x","value":%s}},{"type":"abs","data":{"axis":"y","value":%s}}]}}\n' "$1" "$2"
    sleep 0.4
    printf '{"execute":"input-send-event","arguments":{"events":[{"type":"btn","data":{"down":true,"button":"left"}}]}}\n'
    sleep 0.4
    printf '{"execute":"input-send-event","arguments":{"events":[{"type":"btn","data":{"down":false,"button":"left"}}]}}\n'
    sleep 1
  } | socat -t 3 - "UNIX-CONNECT:$QMP_SOCKET")"
  [[ "$reply" != *'"error"'* ]] || { printf 'QMP refused a tap: %s\n' "$reply"; return 1; }
}

# True when the screen shows the page: the dark background (#10141a) fills more than 90 % of it and the
# yellow target (#ffd23f) is there (the home page has a little yellow too, but a light background).
screen_shows_target() {
  local file=/out/calibrate-target-screenshot.png dark yellow
  screendump "$file" >/dev/null 2>&1 || return 1
  dark="$(convert "$file" -fuzz 3% -fill white -opaque '#10141a' -fill black +opaque white -format '%[fx:mean>0.9?1:0]' info:)"
  yellow="$(convert "$file" -fuzz 8% -fill black +opaque '#ffd23f' -format '%[fx:mean>0?1:0]' info:)"
  [ "$dark" = 1 ] && [ "$yellow" = 1 ]
}

# The kiosk is on the home page again with its original unit. Arguments: digest-before
expect_kiosk_restored() {
  wait_until 300 5 kiosk_runs_home_page || { echo "the kiosk does not run on http://localhost/ within 300 s"; return 1; }
  expect_eq "kiosk.service" active "$(g systemctl is-active kiosk.service)"
  expect_eq "no drop-in left in /run" "" "$(gsudo sh -c 'ls /run/systemd/system/kiosk.service.d 2>/dev/null' || true)"
  expect_eq "the unit as systemd shows it" "$1" "$(kiosk_unit_digest)"
  expect_match "ExecStart of the unit" 'http://localhost/' "$(g systemctl show -p ExecStart --value kiosk.service)"
  [[ "$(g systemctl show -p ExecStart --value kiosk.service)" != *file://* ]] || { echo "the unit still starts the target page"; return 1; }
}

# ---- PI-18 ------------------------------------------------------------------------------------------

check_helper_installed() {
  expect_eq "owner and mode of the helper" "root:root 755" "$(g stat -c '%U:%G %a' "$TOUCH_HELPER")"
  expect_eq "owner and mode of the page" "root:root 644" "$(g stat -c '%U:%G %a' /usr/local/share/openresus/calibrate/target.html)"
  expect_match "--help in the guest" '--install' "$(gsudo "$TOUCH_HELPER" --help)"
}

# ---- PI-20 ------------------------------------------------------------------------------------------

check_timeout_restores_kiosk() {
  need_kiosk
  local before status=0 pid out
  before="$(kiosk_unit_digest)"
  gsudo "$TOUCH_HELPER" --timeout 60 >"$work/touch-timeout.out" 2>&1 &
  pid=$!
  # While the helper waits for taps, the kiosk runs on the target page through the runtime drop-in.
  wait_until 50 2 touch_dropin_exists || { echo "no drop-in $TOUCH_DROPIN while the helper runs"; kill "$pid" 2>/dev/null || true; return 1; }
  wait_until 50 2 kiosk_runs_target_page || { echo "Chromium does not run on $TOUCH_PAGE_URL while the helper runs"; kill "$pid" 2>/dev/null || true; return 1; }
  wait "$pid" || status=$?
  out="$(cat "$work/touch-timeout.out")"
  expect_eq "exit status of the helper that timed out" 1 "$status"
  expect_match "the timeout message" 'timeout after 60 s with 0 of 9 taps; no matrix computed' "$out"
  expect_match "the helper says the kiosk is back" 'The kiosk shows the home page again' "$out"
  expect_eq "the rule file is as before (nothing under /etc changes without --install)" "$(cat "$work/touch-rule-before")" \
    "$(gsudo sh -c "test -e $TOUCH_RULE && echo present || echo absent")"
  expect_kiosk_restored "$before"
}

# ---- the complete run (PI-19, PI-20, PI-21, PI-22) ----------------------------------------------------------

# Taps the nine targets with the tablet, in row order (5, 50 and 95 % of 32767).
tap_nine_targets() {
  local y x
  for y in 1638 16383 31129; do
    for x in 1638 16383 31129; do
      qmp_tap "$x" "$y" || return 1
    done
  done
}

# Runs the helper with --install on the emulated tablet while the nine taps are sent. Not a check: it
# stores the output (touch-run.out), the exit status (touch-run.status) and the digest of the unit before
# (touch-run.digest); the checks below read them. A step that cannot be done is stored in touch-run.error.
run_complete_helper() {
  local pid status=0 limit=$((BOOT_TIMEOUT < 900 ? BOOT_TIMEOUT : 900))
  rm -f "$work"/touch-run.*
  $KIOSK_UP || return 0  # the checks below then report that the run did not take place
  kiosk_unit_digest >"$work/touch-run.digest"
  gsudo "$TOUCH_HELPER" --install --timeout "$limit" >"$work/touch-run.out" 2>&1 &
  pid=$!
  if ! wait_until "$BOOT_TIMEOUT" 5 kiosk_runs_target_page; then
    echo "Chromium does not run on $TOUCH_PAGE_URL within ${BOOT_TIMEOUT}s" >"$work/touch-run.error"
    kill "$pid" 2>/dev/null || true
  elif ! wait_until "$BOOT_TIMEOUT" 10 screen_shows_target; then
    echo "the screen does not show the dark page with the yellow target within ${BOOT_TIMEOUT}s (rpi/test/out/calibrate-target-screenshot.png)" >"$work/touch-run.error"
    kill "$pid" 2>/dev/null || true
  elif ! tap_nine_targets >"$work/touch-run.error" 2>&1; then
    kill "$pid" 2>/dev/null || true
  else
    : >"$work/touch-run.error"
  fi
  wait "$pid" || status=$?
  echo "$status" >"$work/touch-run.status"
  cp "$work/touch-run.out" /out/calibrate-run.txt
}

# Fails with the stored reason unless the complete run ended with status 0.
need_complete_run() {
  [ -f "$work/touch-run.status" ] || { echo "the complete run did not take place"; return 1; }
  if [ -s "$work/touch-run.error" ]; then
    printf '%s\n' "$(cat "$work/touch-run.error")"
    return 1
  fi
  [ "$(cat "$work/touch-run.status")" -eq 0 ] || { printf 'the helper exited with %s:\n%s\n' "$(cat "$work/touch-run.status")" "$(cat "$work/touch-run.out")"; return 1; }
}

# The value of a line of the output, "  KEY=value" -> value. Arguments: key
run_output_value() {
  sed -n "s/^  $1=//p" "$work/touch-run.out"
}

run_node() {
  sed -n 's/^Device: \(\/dev\/input\/event[0-9]*\) .*/\1/p' "$work/touch-run.out"
}

# The vendor:product id of the USB device above an event node, read with plain shell commands (the
# helper finds it its own way). Argument: node
guest_usb_id() {
  gsh "sh -s $(basename "$1")" <<'SH'
d=$(readlink -f "/sys/class/input/$1/device")
while [ "$d" != / ] && [ ! -e "$d/idVendor" ]; do d=$(dirname "$d"); done
printf '%s:%s' "$(cat "$d/idVendor")" "$(cat "$d/idProduct")"
SH
}

check_device_chosen() {
  need_complete_run
  local node usb_id
  node="$(run_node)"
  [ -n "$node" ] || { printf 'no Device line in the output:\n%s\n' "$(cat "$work/touch-run.out")"; return 1; }
  usb_id="$(guest_usb_id "$node")"
  expect_match "the USB id found in sysfs" '^[0-9a-f]{4}:[0-9a-f]{4}$' "$usb_id"
  expect_match "the device line of the output" "^Device: $node  USB $usb_id  " "$(grep '^Device:' "$work/touch-run.out")"
}

check_complete_run_matrix() {
  need_complete_run
  local usb_id matrix numbers out
  out="$(cat "$work/touch-run.out")"
  usb_id="$(guest_usb_id "$(run_node)")"
  expect_eq "TOUCH_CALIBRATION_DEVICE line" "$usb_id" "$(run_output_value TOUCH_CALIBRATION_DEVICE)"
  matrix="$(run_output_value TOUCH_CALIBRATION_MATRIX)"
  expect_match "the matrix" '^-?[0-9]+\.[0-9]{5}( -?[0-9]+\.[0-9]{5}){5}$' "$matrix"
  # The tablet reports 0..32767 over the whole display, so the matrix is the identity.
  read -r -a numbers <<<"$matrix"
  awk -v a="${numbers[0]}" -v b="${numbers[1]}" -v c="${numbers[2]}" -v d="${numbers[3]}" -v e="${numbers[4]}" -v f="${numbers[5]}" 'BEGIN {
    exit !(a > 0.99 && a < 1.01 && e > 0.99 && e < 1.01 && b > -0.01 && b < 0.01 && d > -0.01 && d < 0.01 && c > -0.01 && c < 0.01 && f > -0.01 && f < 0.01)
  }' || { echo "the matrix is not the identity: $matrix"; return 1; }
  expect_match "the residual per target" 'target 95 % / 95 %: x ' "$out"
  expect_match "the largest residual" 'Largest residual 0\.[0-9]+ %' "$out"
}

check_install_rule() {
  need_complete_run
  local node usb_id matrix
  node="$(run_node)"
  usb_id="$(guest_usb_id "$node")"
  matrix="$(run_output_value TOUCH_CALIBRATION_MATRIX)"
  expect_match "the install message" "Installed $TOUCH_RULE" "$(cat "$work/touch-run.out")"
  expect_eq "owner and mode of the rule" "root:root 644" "$(g stat -c '%U:%G %a' "$TOUCH_RULE")"
  expect_eq "the rule" \
    "ACTION==\"add|change\", SUBSYSTEM==\"input\", KERNEL==\"event*\", ATTRS{idVendor}==\"${usb_id%%:*}\", ATTRS{idProduct}==\"${usb_id##*:}\", ENV{LIBINPUT_CALIBRATION_MATRIX}=\"$matrix\"" \
    "$(gsudo cat "$TOUCH_RULE")"
  # udev applied it: the property of the device holds the matrix (the helper reloaded and triggered).
  expect_eq "LIBINPUT_CALIBRATION_MATRIX of $node" "LIBINPUT_CALIBRATION_MATRIX=$matrix" \
    "$(gsudo udevadm info --query=property --name="$node" | grep '^LIBINPUT_CALIBRATION_MATRIX=')"
}

check_kiosk_back_after_complete_run() {
  need_complete_run
  expect_match "the helper says the kiosk is back" 'The kiosk shows the home page again' "$(cat "$work/touch-run.out")"
  expect_kiosk_restored "$(cat "$work/touch-run.digest")"
}

run_touch_boot_checks() {
  gsudo sh -c "test -e $TOUCH_RULE && echo present || echo absent" >"$work/touch-rule-before" 2>/dev/null || echo unknown >"$work/touch-rule-before"
  check PI-18 "the helper and its page are in the booted image (root, 0755 and 0644); --help runs with its Python" check_helper_installed
  check PI-20 "no taps, --timeout 60: the kiosk shows the target page (drop-in, file:// URL), the helper fails with the timeout message, no drop-in remains, kiosk.service runs its original command line, nothing in /etc changed" check_timeout_restores_kiosk
  run_complete_helper
  check PI-19 "without --device the helper chose the only absolute pointer (the emulated USB tablet) and printed its node and USB ids" check_device_chosen
  check PI-21 "a complete run (nine taps by QMP): the matrix is the identity, the two local.env lines, residuals (screenshot in rpi/test/out/calibrate-target-screenshot.png)" check_complete_run_matrix
  check PI-22 "--install wrote the rule (0644 root, the text of the build) and udev lists LIBINPUT_CALIBRATION_MATRIX for the device" check_install_rule
  check PI-20 "after the complete run the kiosk is back on http://localhost/ with its original unit" check_kiosk_back_after_complete_run
}
