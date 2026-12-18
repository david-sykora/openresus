#!/usr/bin/env bash
# Runs inside the static container (sourced by static-container.sh, not on the host): the static
# checks of the touch calibration helper (PI-18 to PI-23). The helper, its page and
# the rule template are checked as files of every image; the Python unit tests of
# rpi/test/calibration/ run against these installed files with the image's own Python (arm64, under
# qemu-user, in the throw-away chroot). Needs check.sh, static-checks-system.sh (image_stat),
# build_check and local_env_text of static-checks-repo.sh, run_stage_script of static-checks-custom.sh,
# $ROOT, $RUN and /rpi. Every function is one check body.

TOUCH_HELPER=/usr/local/sbin/openresus-calibrate-touch
TOUCH_SHARE=/usr/local/share/openresus/calibrate
TOUCH_TEMPLATE_NAME=99-openresus-touch-calibration.rules.template
TOUCH_TESTS=/tmp/calibration-tests

# ---- PI-18: the files ------------------------------------------------------------------------------

check_helper_files() {
  image_stat "$TOUCH_HELPER" "0:0 755"
  image_stat /usr/local/share/openresus "0:0 755"
  image_stat "$TOUCH_SHARE" "0:0 755"
  image_stat "$TOUCH_SHARE/target.html" "0:0 644"
  image_stat "$TOUCH_SHARE/$TOUCH_TEMPLATE_NAME" "0:0 644"
  expect_eq "interpreter line" "#!/usr/bin/python3" "$(head -n 1 "$ROOT$TOUCH_HELPER")"
  # The files of the image are the files of the repository, and the rule template is the one of the build.
  cmp "$ROOT$TOUCH_HELPER" /rpi/files/calibrate/openresus-calibrate-touch
  cmp "$ROOT$TOUCH_SHARE/target.html" /rpi/files/calibrate/target.html
  cmp "$ROOT$TOUCH_SHARE/$TOUCH_TEMPLATE_NAME" "/rpi/files/udev/$TOUCH_TEMPLATE_NAME"
  # /usr/bin/python3 is a link to the Python of the image, which the helper needs.
  [ -x "$ROOT/usr/bin/python3" ] || [ -L "$ROOT/usr/bin/python3" ] || { echo "/usr/bin/python3 is missing"; return 1; }
}

check_helper_help() {
  local text
  text="$(chroot "$RUN" "$TOUCH_HELPER" --help 2>&1)" || { printf '%s\n' "$text"; return 1; }
  local word
  for word in --device /dev/input/eventN --install --timeout SECONDS "(default 120)" "always restored"; do
    [[ "$text" == *"$word"* ]] || { printf -- '--help does not mention %s\n' "$word"; return 1; }
  done
}

# Without root the helper stops before it touches anything; --device accepts only an event node.
check_helper_refusals() {
  local out status=0
  out="$(chroot --userspec=1000:1000 "$RUN" "$TOUCH_HELPER" 2>&1)" || status=$?
  expect_eq "exit status without root" 2 "$status"
  expect_match "message without root" 'must run as root: sudo openresus-calibrate-touch' "$out"
  status=0
  out="$(chroot "$RUN" "$TOUCH_HELPER" --device /etc/passwd 2>&1)" || status=$?
  expect_eq "exit status for a device that is no event node" 2 "$status"
  expect_match "message for a device that is no event node" 'must be an event node' "$out"
  status=0
  out="$(chroot "$RUN" "$TOUCH_HELPER" --timeout 0 2>&1)" || status=$?
  expect_eq "exit status for a timeout of 0" 2 "$status"
  [ ! -e "$RUN/run/systemd/system/kiosk.service.d" ] || { echo "a kiosk drop-in was written"; return 1; }
}

# ---- the unit tests with the image's Python (PI-18 to PI-23) -----------------------------------------

# Copies the tests into the chroot, once.
prepare_touch_tests() {
  [ -d "$RUN$TOUCH_TESTS" ] && return 0
  mkdir -p "$RUN$TOUCH_TESTS"
  cp /rpi/test/calibration/*.py "$RUN$TOUCH_TESTS/"
}

# Runs the unit tests whose name contains the requirement ID (written PI_21) against the installed
# files; prints the number of tests and fails on any failure. Arguments: id [NAME=value...]
touch_unit_tests() {
  local id="$1" output status=0 count
  shift
  prepare_touch_tests
  output="$(chroot "$RUN" env CALIBRATE_HELPER="$TOUCH_HELPER" CALIBRATE_PAGE="$TOUCH_SHARE/target.html" \
    CALIBRATE_TEMPLATE="$TOUCH_SHARE/$TOUCH_TEMPLATE_NAME" CALIBRATE_KIOSK_UNIT=/etc/systemd/system/kiosk.service "$@" \
    /usr/bin/python3 -B -I -m unittest discover -s "$TOUCH_TESTS" -k "$id" 2>&1)" || status=$?
  if [ "$status" -ne 0 ]; then
    printf '%s\n' "$output" | tail -n 12
    return 1
  fi
  # A skipped test proves nothing (the byte comparison of PI-22 skips itself without its inputs).
  [[ "$output" != *skipped* ]] || { printf '%s\n' "$output" | tail -n 6; return 1; }
  count="$(printf '%s\n' "$output" | sed -n 's/^Ran \([0-9]*\) tests.*/\1/p')"
  [ "${count:-0}" -ge 5 ] || { echo "only ${count:-0} tests ran for $id"; return 1; }
  note "$id: $count unit tests passed with $(chroot "$RUN" /usr/bin/python3 --version 2>&1)"
}

# ---- PI-21: the lines pass the build -----------------------------------------------------------------

# The two local.env lines of the synthetic mirrored-axis run are accepted by build.sh --check, which
# then records them in the form of PI-16.
check_helper_lines_pass_build() {
  local lines out
  rm -f "$RUN/tmp/local-env-lines"
  touch_unit_tests PI_21 CALIBRATE_LOCAL_ENV_OUT=/tmp/local-env-lines
  lines="$(cat "$RUN/tmp/local-env-lines")"
  expect_match "the printed lines" '^TOUCH_CALIBRATION_DEVICE=1234:abcd'$'\n''TOUCH_CALIBRATION_MATRIX=-1\.2[34][0-9]* ' "$lines"
  out="$(build_check 0 "$(local_env_text)"$'\n'"$lines")"
  expect_match "the record of the customisation" 'CUSTOM_TOUCH_CALIBRATION=1234:abcd -1\.2[34][0-9]* ' "$out"
}

# ---- PI-22: the rule of the helper and the rule of the build ------------------------------------------

# Runs the provisioning script of the build (91-touch-calibration.sh) in the throw-away chroot for the
# same values, from the files of the image, and compares the rule it wrote with the one of the helper
# byte by byte (in the unit test that gets the file). The chroot is restored afterwards.
check_rule_identical() {
  local stage="$RUN/tmp/openresus-files" rule=/etc/udev/rules.d/99-openresus-touch-calibration.rules
  local device=1234:abcd matrix="-1.24000 0.00000 1.10000 0.00000 1.11111 -0.05556"
  rm -rf "$stage"
  mkdir -p "$stage/calibrate" "$stage/udev"
  cp "$ROOT$TOUCH_HELPER" "$ROOT$TOUCH_SHARE/target.html" "$stage/calibrate/"
  cp "$ROOT$TOUCH_SHARE/$TOUCH_TEMPLATE_NAME" "$stage/udev/"
  run_stage_script 91-touch-calibration.sh OPENRESUS_TOUCH_DEVICE="$device" OPENRESUS_TOUCH_MATRIX="$matrix"
  [ "$STAGE_STATUS" -eq 0 ] || { echo "91-touch-calibration.sh failed: $STAGE_OUTPUT"; return 1; }
  cp "$RUN$rule" "$RUN/tmp/build-rule"
  expect_eq "the rule of the build" 1 "$(wc -l <"$RUN/tmp/build-rule")"
  local status=0
  touch_unit_tests PI_22 CALIBRATE_BUILD_RULE=/tmp/build-rule CALIBRATE_BUILD_DEVICE="$device" CALIBRATE_BUILD_MATRIX="$matrix" || status=$?
  # Put the chroot back as it was: the rule of the image (if any) and no stage.
  if [ -e "$ROOT$rule" ]; then
    cp -a "$ROOT$rule" "$RUN$rule"
  else
    rm -f "$RUN$rule"
  fi
  rm -rf "$stage" "$RUN/tmp/build-rule" "$RUN/tmp/91-touch-calibration.sh"
  return "$status"
}

# ---- PI-23: the documentation --------------------------------------------------------------------------

check_touch_docs() {
  grep -Fxq '### Calibrating the touch screen on the Pi' /rpi/README.md || { echo "rpi/README.md has no section '### Calibrating the touch screen on the Pi'"; return 1; }
  local word
  for word in 'sudo openresus-calibrate-touch' '--install' '--device' '--timeout' 'TOUCH_CALIBRATION_DEVICE' 'Ctrl+C' 'USB id'; do
    grep -Fq -- "$word" /rpi/README.md || { echo "rpi/README.md does not mention '$word'"; return 1; }
  done
  local id
  for id in PI-18 PI-19 PI-20 PI-21 PI-22 PI-23; do
    grep -Fq "| $id" /rpi/TESTING.md || { echo "rpi/TESTING.md has no row for $id"; return 1; }
  done
  grep -Fq 'openresus-calibrate-touch' /rpi/TESTING.md || { echo "rpi/TESTING.md has no hardware row for the helper"; return 1; }
}

run_touch_checks() {
  check PI-18 "the helper (root, 0755, #!/usr/bin/python3), its target page and the rule template are in the image as in the repository" check_helper_files
  check PI-18 "--help runs with the image's Python and describes --device, --install, --timeout" check_helper_help
  check PI-20 "without root the helper stops with a message (exit 2) before it touches the kiosk; a bad --device or --timeout is refused" check_helper_refusals
  check PI-18 "unit tests (standard library only, files, page without network, no option that skips checks) with the image's Python" touch_unit_tests PI_18
  check PI-19 "unit tests of the device choice (one, none, several, a named one, USB ids from sysfs) with the image's Python" touch_unit_tests PI_19
  check PI-20 "unit tests of the kiosk switch and restore (success, error, timeout, SIGINT/SIGTERM/SIGHUP, failing steps) with the image's Python" touch_unit_tests PI_20
  check PI-21 "unit tests of events, taps, fit (mirrored axis 184..3932: a near -1.24, residuals near 0) and the lines; the lines pass build.sh --check" check_helper_lines_pass_build
  check PI-22 "unit tests of the install and the refusals (no USB ids, mistap, nothing under /etc without --install); the rule is byte-identical to the one of the build" check_rule_identical
  check PI-23 "synthetic runs with the image's Python: mirrored axis, multitouch, absolute pointer, one mistap refused for --install, timeout" touch_unit_tests PI_23
  check PI-23 "README section Calibrating the touch screen on the Pi; TESTING.md rows PI-18 to PI-23 and the hardware row" check_touch_docs
}
