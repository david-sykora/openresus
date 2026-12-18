#!/usr/bin/env bash
# Runs inside the static container (sourced by static-container.sh, not on the host): the static
# checks of the access point, the name, the firewall and the kiosk (PI-07, PI-08). Needs
# check.sh, static-checks-system.sh and static-checks-app.sh (image_stat, unit_enabled,
# unit_masked, release_value), $ROOT, $BOOT, $RUN, and /input/local.env when given. Every function
# is one check body.

KEYFILE=/etc/NetworkManager/system-connections/openresus-ap.nmconnection

# The value of a "key=" line inside a keyfile section. Arguments: section key
keyfile_value() {
  awk -v section="[$1]" -v key="$2" '
    $0 == section { inside = 1; next }
    /^\[/ { inside = 0 }
    inside && index($0, key "=") == 1 { print substr($0, length(key) + 2); exit }' "$ROOT$KEYFILE"
}

# The value of KEY in local.env, empty when the file is not given. Argument: key
local_env_value() {
  [ -f /input/local.env ] || return 0
  sed -n "s/^$1=//p" /input/local.env
}

# ---- PI-07 ----------------------------------------------------------------------------------------

check_keyfile_settings() {
  image_stat "$KEYFILE" "0:0 600"
  expect_eq "type" wifi "$(keyfile_value connection type)"
  expect_eq "interface-name" wlan0 "$(keyfile_value connection interface-name)"
  expect_eq "mode" ap "$(keyfile_value wifi mode)"
  expect_eq "ipv4 method" shared "$(keyfile_value ipv4 method)"
  expect_eq "ipv4 address" 10.42.0.1/24 "$(keyfile_value ipv4 address1)"
  expect_eq "ipv6 method" disabled "$(keyfile_value ipv6 method)"
  expect_eq "key-mgmt" wpa-psk "$(keyfile_value wifi-security key-mgmt)"
  expect_eq "autoconnect" true "$(keyfile_value connection autoconnect)"
}

check_keyfile_band_channel_secrets() {
  local band channel ssid expected_ssid password escaped number
  band="$(keyfile_value wifi band)"
  channel="$(keyfile_value wifi channel)"
  if [ -f /input/local.env ]; then
    expect_eq "band" "$(local_env_value AP_BAND)" "$band"
    expect_eq "channel" "$(local_env_value AP_CHANNEL)" "$channel"
    # The SSID is stored as a list of byte values: 72;101;...
    ssid="$(for number in $(keyfile_value wifi ssid | tr ';' ' '); do printf '%b' "\\$(printf '%03o' "$number")"; done)"
    expected_ssid="$(local_env_value AP_SSID)"
    expect_eq "SSID bytes" "$expected_ssid" "$ssid"
    password="$(local_env_value AP_PASSWORD)"
    escaped="$(printf '%s' "$password" | sed -e 's/\\/\\\\/g' -e 's/^ /\\s/' -e 's/ $/\\s/')"
    expect_eq "psk" "$escaped" "$(keyfile_value wifi-security psk)"
  else
    case "$band" in bg) expect_match "channel" '^([1-9]|1[0-3])$' "$channel" ;; a) expect_match "channel" '^(36|40|44|48|149|153|157|161|165)$' "$channel" ;; *) echo "band is [$band]"; return 1 ;; esac
  fi
}

check_country() {
  # PI-07: the country of local.env (when given), else any two capital letters; exactly one setting.
  local country cmdline
  cmdline="$(cat "$BOOT/cmdline.txt")"
  country="$(local_env_value WIFI_COUNTRY)"
  if [ -n "$country" ]; then
    expect_match "kernel command line of the image" "(^| )cfg80211\\.ieee80211_regdom=$country( |\$)" "$cmdline"
  else
    expect_match "kernel command line of the image" '(^| )cfg80211\.ieee80211_regdom=[A-Z]{2}( |$)' "$cmdline"
  fi
  expect_eq "regdom settings on the kernel command line" 1 "$(grep -o 'cfg80211\.ieee80211_regdom=' <<<"$cmdline" | wc -l)"
  expect_text "$ROOT/etc/udev/rules.d/90-openresus-wifi.rules" 'ATTR{soft}="0"'
  expect_text "$ROOT/var/lib/NetworkManager/NetworkManager.state" "WirelessEnabled=true"
}

check_name_resolution_files() {
  expect_eq "/etc/hostname" openresus "$(cat "$ROOT/etc/hostname")"
  expect_match "/etc/hosts" $'(^|\n)127\\.0\\.1\\.1\topenresus(\n|$)' "$(cat "$ROOT/etc/hosts")"
  expect_line "$ROOT/etc/NetworkManager/dnsmasq-shared.d/openresus.conf" "address=/openresus.local/10.42.0.1"
  unit_enabled avahi-daemon.service
  [ -x "$ROOT/usr/sbin/avahi-daemon" ] || { echo "avahi-daemon is not installed"; return 1; }
  expect_text "$ROOT/etc/nsswitch.conf" "mdns4_minimal"
}

check_no_wired_profile() {
  local profiles
  profiles="$(find "$ROOT/etc/NetworkManager/system-connections" "$ROOT/usr/lib/NetworkManager/system-connections" \
    -type f 2>/dev/null | sed "s|^$ROOT||" | sort | tr '\n' ' ')"
  expect_eq "connection profiles in the image" "$KEYFILE " "$profiles"
  expect_no_match "$ROOT$KEYFILE" '^(type=ethernet|interface-name=(eth0|end0|en.*))$'
  expect_line "$ROOT/etc/NetworkManager/conf.d/10-openresus.conf" "no-auto-default=*"
  unit_enabled NetworkManager.service
}

# ADR 0025: the appliance is offline. A name server outside the hotspot in the image
# (the build chroot leaves one in /etc/resolv.conf) would be asked by the DNS server of the hotspot as
# soon as the wired port of the README has an uplink.
check_no_outside_dns() {
  local servers
  servers="$(sed -n 's/^nameserver[[:space:]]*//p' "$ROOT/etc/resolv.conf" | tr '\n' ' ')"
  expect_eq "nameservers in /etc/resolv.conf of the image" "" "$servers"
}

check_firewall_files() {
  local nft="$ROOT/etc/openresus/openresus-ap.nft"
  image_stat /etc/openresus/openresus-ap.nft "0:0 644"
  expect_line "$nft" "table inet openresus_ap {"
  expect_text "$nft" "type filter hook forward priority -100; policy accept;"
  expect_text "$nft" 'iifname "wlan0" counter drop'
  local unit="$ROOT/etc/systemd/system/openresus-firewall.service"
  expect_line "$unit" "Before=network-pre.target NetworkManager.service"
  expect_line "$unit" "ExecStart=/usr/sbin/nft -f /etc/openresus/openresus-ap.nft"
  expect_line "$unit" "Type=oneshot"
  unit_enabled openresus-firewall.service
  [ -x "$ROOT/usr/sbin/nft" ] || { echo "nft is not installed"; return 1; }
  # Debian's own nftables.service flushes the whole ruleset (and NetworkManager's tables): it must stay off.
  ! find "$ROOT/etc/systemd/system" -name nftables.service -path '*.wants/*' | grep -q . || { echo "nftables.service is enabled"; return 1; }
}

# ---- PI-08 ----------------------------------------------------------------------------------------

check_kiosk_unit() {
  local unit="$ROOT/etc/systemd/system/kiosk.service" line
  image_stat /etc/systemd/system/kiosk.service "0:0 644"
  for line in "User=kiosk" "PAMName=login" "TTYPath=/dev/tty1" "Restart=always" "WantedBy=graphical.target" \
    "ExecStartPre=/usr/local/libexec/openresus/wait-for-server" "Conflicts=getty@tty1.service"; do
    expect_line "$unit" "$line"
  done
  expect_match "After= of the kiosk" 'openresus\.service' "$(sed -n 's/^After=//p' "$unit")"
  unit_enabled kiosk.service
  expect_eq "default target" /usr/lib/systemd/system/graphical.target "$(image_link /etc/systemd/system/default.target)"
  unit_masked getty@tty1.service
}

check_chromium_flags() {
  local unit
  unit="$(cat "$ROOT/etc/systemd/system/kiosk.service")"
  local flag
  for flag in "/usr/bin/cage" "/usr/bin/chromium" "--kiosk" "--noerrdialogs" "--no-first-run" "--disable-infobars" \
    "--disable-session-crashed-bubble" "--hide-crash-restore-bubble" "--autoplay-policy=no-user-gesture-required" \
    "--no-default-browser-check" "--ozone-platform=wayland" "http://localhost/"; do
    [[ "$unit" == *"$flag"* ]] || { echo "kiosk.service does not contain $flag"; return 1; }
  done
}

check_kiosk_helpers() {
  [ -x "$ROOT/usr/local/libexec/openresus/wait-for-server" ] || { echo "wait-for-server is not executable"; return 1; }
  expect_text "$ROOT/usr/local/libexec/openresus/wait-for-server" "-lt 90"
  expect_text "$ROOT/usr/local/libexec/openresus/wait-for-server" "http://localhost/api/health"
  python3 -I -c 'import json,sys; policy = json.load(open(sys.argv[1])); assert policy["AutoplayAllowed"] is True' \
    "$ROOT/etc/chromium/policies/managed/openresus.json"
  expect_match "kernel command line" '(^| )consoleblank=0( |$)' "$(cat "$BOOT/cmdline.txt")"
  chroot "$RUN" /usr/bin/chromium --version
  chroot "$RUN" /usr/bin/cage -v
}

# The app asks for system-ui and sans-serif; both must resolve to the proportional Liberation Sans,
# not to Liberation Mono, the choice of fontconfig without the rule of the image.
check_kiosk_font() {
  local family resolved
  image_stat /etc/fonts/conf.d/52-openresus-ui-font.conf "0:0 644"
  for family in system-ui sans-serif; do
    resolved="$(chroot "$RUN" /usr/bin/fc-match -f '%{family[0]}' "$family")"
    expect_eq "fc-match $family" "Liberation Sans" "$resolved"
  done
}

run_network_checks() {
  check PI-07 "keyfile (0600 root): wifi, wlan0, mode=ap, shared, 10.42.0.1/24, IPv6 off, WPA-PSK, autoconnect" check_keyfile_settings
  check PI-07 "keyfile: band, channel, SSID and password equal local.env" check_keyfile_band_channel_secrets
  check PI-07 "the Wi-Fi country (WIFI_COUNTRY of local.env when given) is on the kernel command line, the radio unblock rule and state are present" check_country
  check PI-07 "hostname openresus, dnsmasq-shared entry for openresus.local, avahi enabled" check_name_resolution_files
  check PI-07 "no connection profile for the wired port; no-auto-default=*; NetworkManager enabled" check_no_wired_profile
  check PI-07 "no name server outside the hotspot is configured in the image (offline)" check_no_outside_dns
  check PI-07 "firewall: table file, unit ordered before NetworkManager and enabled, nftables.service off" check_firewall_files
  check PI-08 "kiosk.service: user, logind session on tty1, After=openresus, wait helper, Restart, default target, no getty on tty1" check_kiosk_unit
  check PI-08 "cage and Chromium flags: --kiosk, no dialogs, autoplay without gesture, http://localhost/" check_chromium_flags
  check PI-08 "wait helper (90 s bound), Chromium policy, consoleblank=0; chromium and cage run under qemu-user" check_kiosk_helpers
  check PI-08 "the font rule: fc-match system-ui and sans-serif give Liberation Sans" check_kiosk_font
}
