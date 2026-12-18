#!/usr/bin/env bash
# Runs in the image chroot. Sets up the network of the appliance (PI-07): the Wi-Fi access
# point (a NetworkManager hotspot with DHCP at 10.42.0.1/24), the Wi-Fi country of local.env (PI-07),
# the host name "openresus" and its name openresus.local through avahi (mDNS) and the hotspot's DNS.
# There is no uplink and no profile for the wired port.
set -euo pipefail

files=/tmp/openresus-files
connection=/etc/NetworkManager/system-connections/openresus-ap.nmconnection
# "&" in a replacement text must stay literal.
shopt -u patsub_replacement 2>/dev/null || true

# ---- host name ----
echo openresus >/etc/hostname
sed -i -E 's/^127\.0\.1\.1[[:space:]].*$/127.0.1.1\topenresus/' /etc/hosts
grep -q $'^127\\.0\\.1\\.1\topenresus$' /etc/hosts || printf '127.0.1.1\topenresus\n' >>/etc/hosts

# ---- NetworkManager: no automatic wired profile, no connectivity probe, the name for the clients ----
install -m 0644 -o root -g root "$files/NetworkManager/conf.d/10-openresus.conf" /etc/NetworkManager/conf.d/10-openresus.conf
install -d -m 0755 /etc/NetworkManager/dnsmasq-shared.d
install -m 0644 -o root -g root "$files/NetworkManager/dnsmasq-shared.d/openresus.conf" /etc/NetworkManager/dnsmasq-shared.d/openresus.conf

# ---- the access point keyfile (root only) ----
ssid="$(printf '%s' "$OPENRESUS_AP_SSID_B64" | base64 -d)"
password="$(printf '%s' "$OPENRESUS_AP_PASSWORD_B64" | base64 -d)"
# The SSID as a list of byte values: 72;101;108;
ssid_bytes="$(printf '%s' "$ssid" | od -An -v -tu1 | awk '{ for (i = 1; i <= NF; i++) printf "%s;", $i }')"
# In a keyfile string a backslash is an escape; a space at either end is written as \s.
psk="$(printf '%s' "$password" | sed -e 's/\\/\\\\/g' -e 's/^ /\\s/' -e 's/ $/\\s/')"
template="$(cat "$files/NetworkManager/openresus-ap.nmconnection.template")"
template="${template//@SSID_BYTES@/"$ssid_bytes"}"
template="${template//@BAND@/"$OPENRESUS_AP_BAND"}"
template="${template//@CHANNEL@/"$OPENRESUS_AP_CHANNEL"}"
template="${template//@PSK@/"$psk"}"
install -d -m 0755 /etc/NetworkManager/system-connections
(
  umask 077
  printf '%s\n' "$template" >"$connection"
)
chown root:root "$connection"
chmod 0600 "$connection"
if grep -q '@[A-Z_]*@' "$connection"; then
  echo "70-network.sh: a placeholder was not filled in" >&2
  exit 1
fi

# ---- the Wi-Fi country before the radio starts, and the radio unblocked ----
# build.sh validated the code (two capital letters), so it is safe in the sed replacement.
[[ "$OPENRESUS_WIFI_COUNTRY" =~ ^[A-Z]{2}$ ]] || { echo "70-network.sh: OPENRESUS_WIFI_COUNTRY is not a two-letter code" >&2; exit 1; }
cmdline=/boot/firmware/cmdline.txt
sed -i -E 's/[[:space:]]*cfg80211\.ieee80211_regdom=[^[:space:]]*//' "$cmdline"
sed -i -E "s/\$/ cfg80211.ieee80211_regdom=$OPENRESUS_WIFI_COUNTRY/" "$cmdline"
install -m 0644 -o root -g root "$files/udev/90-openresus-wifi.rules" /etc/udev/rules.d/90-openresus-wifi.rules
# NetworkManager remembers whether the radio is enabled.
install -d -m 0755 /var/lib/NetworkManager
printf '[main]\nNetworkingEnabled=true\nWirelessEnabled=true\nWWANEnabled=false\n' >/var/lib/NetworkManager/NetworkManager.state

# ---- services: the access point must not wait for a network that never comes ----
# (Enabling NetworkManager enables its wait-online service again, so disable that one last.)
systemctl enable NetworkManager.service avahi-daemon.service wpa_supplicant.service
systemctl disable NetworkManager-wait-online.service

# Check: exactly one connection profile, ours.
profiles="$(ls /etc/NetworkManager/system-connections)"
[ "$profiles" = "openresus-ap.nmconnection" ] || { echo "70-network.sh: unexpected connection profiles: $profiles" >&2; exit 1; }
