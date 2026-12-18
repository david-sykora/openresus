#!/usr/bin/env bash
# Runs in the image chroot. Touch calibration, two parts. (1) In every image (PI-18): the
# helper `openresus-calibrate-touch` with its target page, and the rule template that the helper's
# --install fills in (the same file this script uses below, so the two rules are byte-identical,
# PI-22). (2) Only when the optional keys are set (PI-13): the udev rule that gives libinput
# the calibration matrix of a USB device, for the vendor:product id. Part 2 does nothing unless
# TOUCH_CALIBRATION_DEVICE and TOUCH_CALIBRATION_MATRIX are set in local.env (OPENRESUS_TOUCH_DEVICE
# and OPENRESUS_TOUCH_MATRIX here, already validated by build.sh and checked again below).
set -euo pipefail

files=/tmp/openresus-files
helper_share=/usr/local/share/openresus/calibrate

install -d -m 0755 -o root -g root /usr/local/sbin /usr/local/share/openresus "$helper_share"
install -m 0755 -o root -g root "$files/calibrate/openresus-calibrate-touch" /usr/local/sbin/openresus-calibrate-touch
install -m 0644 -o root -g root "$files/calibrate/target.html" "$helper_share/target.html"
install -m 0644 -o root -g root "$files/udev/99-openresus-touch-calibration.rules.template" \
  "$helper_share/99-openresus-touch-calibration.rules.template"
echo "91-touch-calibration.sh: calibration helper installed (/usr/local/sbin/openresus-calibrate-touch)"

device="${OPENRESUS_TOUCH_DEVICE:-}"
matrix="${OPENRESUS_TOUCH_MATRIX:-}"
if [ -z "$device" ] && [ -z "$matrix" ]; then
  exit 0
fi

number='-?[0-9]+(\.[0-9]{1,6})?'
[[ "$device" =~ ^[0-9a-f]{4}:[0-9a-f]{4}$ ]] || { echo "91-touch-calibration.sh: the device id is not vvvv:pppp in lower case" >&2; exit 1; }
[[ "$matrix" =~ ^$number(\ $number){5}$ ]] || { echo "91-touch-calibration.sh: the matrix is not six numbers" >&2; exit 1; }

# The text of the rule is the template rpi/files/udev/99-openresus-touch-calibration.rules.template (one
# line, no comment); the helper installs the same text from its copy of the same file.
# "&" in a replacement text must stay literal.
shopt -u patsub_replacement 2>/dev/null || true
rule=/etc/udev/rules.d/99-openresus-touch-calibration.rules
text="$(cat "$files/udev/99-openresus-touch-calibration.rules.template")"
text="${text//@VENDOR@/"${device%%:*}"}"
text="${text//@PRODUCT@/"${device##*:}"}"
text="${text//@MATRIX@/"$matrix"}"
if grep -q '@[A-Z_]*@' <<<"$text"; then
  echo "91-touch-calibration.sh: a placeholder was not filled in" >&2
  exit 1
fi
install -d -m 0755 -o root -g root /etc/udev/rules.d
printf '%s\n' "$text" >"$rule"
chown root:root "$rule"
chmod 0644 "$rule"
echo "91-touch-calibration.sh: calibration rule for the USB device $device installed"
