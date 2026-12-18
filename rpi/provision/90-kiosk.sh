#!/usr/bin/env bash
# Runs in the image chroot. Installs the kiosk (PI-08): the server unit, the kiosk unit (cage as the
# user "kiosk" on tty1 with Chromium full screen on http://localhost/), the wait-for-server helper,
# the Chromium policy and the font rule that gives the app a proportional face. It also keeps the
# display on and removes the login prompt of tty1.
# Sound goes through ALSA to the system default output (see rpi/README.md to choose HDMI or the jack).
set -euo pipefail

files=/tmp/openresus-files

install -d -m 0755 -o root -g root /etc/openresus
install -m 0644 -o root -g root "$files/openresus/server.env" /etc/openresus/server.env
install -m 0644 -o root -g root "$files/openresus/kiosk.env" /etc/openresus/kiosk.env

install -d -m 0755 /usr/local/libexec/openresus
install -m 0755 -o root -g root "$files/libexec/wait-for-server.sh" /usr/local/libexec/openresus/wait-for-server

install -m 0644 -o root -g root "$files/systemd/openresus.service" /etc/systemd/system/openresus.service
install -m 0644 -o root -g root "$files/systemd/kiosk.service" /etc/systemd/system/kiosk.service

install -d -m 0755 /etc/chromium/policies/managed
install -m 0644 -o root -g root "$files/chromium/openresus.json" /etc/chromium/policies/managed/openresus.json

# The app asks for system-ui, for which fontconfig has no rule: without this one the kiosk shows
# Liberation Mono on every screen.
install -m 0644 -o root -g root "$files/fontconfig/52-openresus-ui-font.conf" /etc/fonts/conf.d/52-openresus-ui-font.conf

# Boot to the graphical target (the kiosk is wanted by it); no getty on tty1.
systemctl set-default graphical.target
systemctl mask getty@tty1.service
systemctl enable openresus.service kiosk.service

# No console blanking (the kernel blanks a text console after ten minutes by default). cage has no
# idle handling of its own, so the display stays on while the kiosk runs.
cmdline=/boot/firmware/cmdline.txt
sed -i -E 's/[[:space:]]*consoleblank=[^[:space:]]*//' "$cmdline"
sed -i -E 's/$/ consoleblank=0/' "$cmdline"
