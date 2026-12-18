#!/usr/bin/env bash
# Runs in the image chroot. Installs the firewall table that drops forwarding from the access point
# (wlan0) and the unit that loads it before NetworkManager starts (PI-07, ADR 0025 "no NAT":
# NetworkManager's "shared" method turns on forwarding and masquerading, which must never route
# the clients of the access point into a wired network). The rule set is not loaded here (the
# chroot has no netlink under qemu-user, so even `nft --check` fails); rpi/test/lint.sh checks its
# syntax with a native nft, and openresus-firewall.service loads it on every boot.
set -euo pipefail

files=/tmp/openresus-files

install -d -m 0755 -o root -g root /etc/openresus
install -m 0644 -o root -g root "$files/nftables/openresus-ap.nft" /etc/openresus/openresus-ap.nft
install -m 0644 -o root -g root "$files/systemd/openresus-firewall.service" /etc/systemd/system/openresus-firewall.service
systemctl enable openresus-firewall.service

# The unit and the program it runs must be there, and the rule must be the one that drops forwarding.
[ -x /usr/sbin/nft ] || { echo "75-firewall.sh: nft is not installed" >&2; exit 1; }
grep -q 'hook forward' /etc/openresus/openresus-ap.nft
grep -q 'iifname "wlan0" counter drop' /etc/openresus/openresus-ap.nft
[ "$(systemctl is-enabled openresus-firewall.service)" = "enabled" ]
