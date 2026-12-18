#!/usr/bin/env bash
# Runs inside the boot container (sourced by boot-container.sh, not on the host): the access point
# checks of the boot test with the firewall (PI-07). The guest loads mac80211_hwsim with
# two radios; the first is the access point of the image, the second moves into a network
# namespace "client" of the guest and plays a tablet: wpa_supplicant, dhcpcd and curl run there.
# A small HTTP server in this container plays a host on the wired side: the guest reaches it through
# the user-mode network (address 10.0.2.2) once the wired port of the README is up.
# Needs the helpers of boot-guest.sh and check.sh, and /input/local.env if given (else the
# credentials are read from the image's keyfile in the guest).

CLIENT_NS=client
PEER_PORT=9000
PEER_MARKER=wired-peer
AP_ADDRESS=10.42.0.1

# Runs a command in the network namespace of the simulated tablet, as root in the guest.
client() {
  gsudo ip netns exec "$CLIENT_NS" "$@"
}

# Sets AP_SSID, AP_PASSWORD, AP_BAND, AP_CHANNEL and WIFI_COUNTRY: from local.env, or from the guest's
# keyfile and kernel command line.
load_ap_credentials() {
  if [ -f /input/local.env ]; then
    AP_SSID="$(sed -n 's/^AP_SSID=//p' /input/local.env)"
    AP_PASSWORD="$(sed -n 's/^AP_PASSWORD=//p' /input/local.env)"
    AP_BAND="$(sed -n 's/^AP_BAND=//p' /input/local.env)"
    AP_CHANNEL="$(sed -n 's/^AP_CHANNEL=//p' /input/local.env)"
    WIFI_COUNTRY="$(sed -n 's/^WIFI_COUNTRY=//p' /input/local.env)"
    AP_SOURCE="local.env"
  else
    AP_SSID="$(gsudo nmcli -s -g 802-11-wireless.ssid connection show openresus-ap)"
    AP_PASSWORD="$(gsudo nmcli -s -g 802-11-wireless-security.psk connection show openresus-ap)"
    AP_BAND="$(gsudo nmcli -g 802-11-wireless.band connection show openresus-ap)"
    AP_CHANNEL="$(gsudo nmcli -g 802-11-wireless.channel connection show openresus-ap)"
    WIFI_COUNTRY="$(g cat /proc/cmdline | sed -n 's/.*cfg80211\.ieee80211_regdom=\([A-Z][A-Z]\).*/\1/p')"
    AP_SOURCE="the keyfile in the guest (no --local-env given)"
  fi
  [ -n "$AP_SSID" ] && [ -n "$AP_PASSWORD" ] || { echo "no access point credentials"; return 1; }
  [[ "$WIFI_COUNTRY" =~ ^[A-Z]{2}$ ]] || { echo "no Wi-Fi country (from $AP_SOURCE)"; return 1; }
}

# The WPA2 pre-shared key as 64 hex digits, so no character of the password needs quoting.
# Arguments: ssid password
psk_hex() {
  python3 -I -c 'import hashlib,sys; print(hashlib.pbkdf2_hmac("sha1", sys.argv[2].encode(), sys.argv[1].encode(), 4096, 32).hex())' "$1" "$2"
}

# SSID as hex digits. Argument: ssid
ssid_hex() {
  printf '%s' "$1" | od -An -tx1 -v | tr -d ' \n'
}

# Starts wpa_supplicant in the client namespace for the SSID with the given password and stops the
# previous one. Arguments: password
client_wpa_start() {
  client_wpa_stop
  local conf
  conf="ctrl_interface=/run/client/ctrl
country=$WIFI_COUNTRY
network={
  ssid=$(ssid_hex "$AP_SSID")
  key_mgmt=WPA-PSK
  proto=RSN
  psk=$(psk_hex "$AP_SSID" "$1")
}"
  gsudo mkdir -p /run/client
  printf '%s\n' "$conf" | gsh "sudo -n tee /run/client/wpa.conf >/dev/null"
  gsudo rm -f /run/client/wpa.log
  client wpa_supplicant -B -i wlan1 -c /run/client/wpa.conf -f /run/client/wpa.log -P /run/client/wpa.pid
}

# Stops the wpa_supplicant of the client namespace, if one runs.
client_wpa_stop() {
  gsh "sudo -n sh -c 'test -f /run/client/wpa.pid && kill \$(cat /run/client/wpa.pid); rm -f /run/client/wpa.pid; true'"
  sleep 1
}

# The state reported by wpa_supplicant of the client (for example COMPLETED).
client_wpa_state() {
  client wpa_cli -p /run/client/ctrl -i wlan1 status | sed -n 's/^wpa_state=//p'
}

# ---- the access point -----------------------------------------------------------------------------

check_hwsim() {
  expect_match "loaded modules" '(^|'$'\n'')mac80211_hwsim ' "$(g lsmod)"
  expect_eq "radios" 2 "$(gsh 'ls /sys/class/ieee80211 | wc -l')"
  expect_eq "radios parameter" 2 "$(g cat /sys/module/mac80211_hwsim/parameters/radios)"
}

check_regulatory_country() {
  expect_match "regulatory domain" "^country $WIFI_COUNTRY" "$(gsudo iw reg get | grep -m1 '^country')"
}

hotspot_up() {
  [[ "$(g ip -4 -o addr show wlan0)" == *"inet $AP_ADDRESS/24"* ]]
}

check_hotspot() {
  wait_until "$BOOT_TIMEOUT" 5 hotspot_up || { echo "wlan0 has no $AP_ADDRESS/24 within ${BOOT_TIMEOUT}s"; return 1; }
  expect_eq "wlan0 state" "100 (connected)" "$(gsudo nmcli -g GENERAL.STATE device show wlan0)"
  expect_eq "connection on wlan0" openresus-ap "$(gsudo nmcli -g GENERAL.CONNECTION device show wlan0)"
  local info
  info="$(gsudo iw dev wlan0 info)"
  expect_match "interface type" 'type AP' "$info"
  expect_match "ssid" "ssid $AP_SSID" "$info"
  if [ "$AP_BAND" = bg ]; then
    expect_match "channel" "channel $AP_CHANNEL \\(24" "$info"
  fi
  expect_eq "address of wlan0" "$AP_ADDRESS/24" "$(g ip -4 -o addr show wlan0 | awk '{ print $4 }')"
}

monotonic_start() {
  g systemctl show -p ActiveEnterTimestampMonotonic --value "$1"
}

check_firewall_order() {
  expect_eq "openresus-firewall.service" active "$(g systemctl is-active openresus-firewall.service)"
  expect_match "Before= of the unit" 'NetworkManager.service' "$(g systemctl show -p Before --value openresus-firewall.service)"
  local firewall network
  firewall="$(monotonic_start openresus-firewall.service)"
  network="$(monotonic_start NetworkManager.service)"
  [ "$firewall" -lt "$network" ] || { echo "the firewall became active at $firewall, NetworkManager at $network"; return 1; }
}

# True when the guest's ruleset has the table of NetworkManager for the hotspot.
nm_shared_table_present() {
  [[ "$(gsudo nft list tables)" == *'table ip nm-shared-wlan0'* ]]
}

# Both tables must be in the ruleset once the hotspot is up. NetworkManager gives its nft helper one
# second; in the emulated guest that can be too short at boot (journal: "communication timed out"),
# and NetworkManager does not retry. Then the hotspot is activated again (as an administrator would),
# which is noted in the output, so the firewall is still tested against NetworkManager's rules.
check_both_tables() {
  if ! wait_until 30 3 nm_shared_table_present; then
    note "nm-shared-wlan0 was missing after the boot (NetworkManager's nft helper has a 1 s limit and logs its timeout only at debug level)"
    note "the hotspot is activated again, as an administrator would (see rpi/TESTING.md)"
    gsudo nmcli connection down openresus-ap >/dev/null
    sleep 2
    gsudo nmcli connection up openresus-ap >/dev/null
    wait_until 60 3 nm_shared_table_present || { echo "NetworkManager did not add nm-shared-wlan0"; return 1; }
    wait_until 60 3 hotspot_up
  fi
  local ruleset
  ruleset="$(gsudo nft list ruleset)"
  expect_match "ruleset" 'table inet openresus_ap' "$ruleset"
  expect_match "ruleset" 'table ip nm-shared-wlan0' "$ruleset"
  expect_match "drop rule" 'iifname "wlan0" counter packets [0-9]+ bytes [0-9]+ drop' "$ruleset"
}

check_move_radio() {
  gsudo ip netns add "$CLIENT_NS"
  # The access point is wlan0; the other radio becomes the tablet.
  local phy
  phy="$(g cat /sys/class/net/wlan1/phy80211/name)"
  gsudo iw phy "$phy" set netns name "$CLIENT_NS"
  client ip link set lo up
  client ip link show wlan1 >/dev/null
  ! g ip link show wlan1 >/dev/null 2>&1 || { echo "wlan1 is still in the root namespace"; return 1; }
}

# True when the log of the client's wpa_supplicant reports a wrong key.
wrong_key_seen() {
  [[ "$(gsudo cat /run/client/wpa.log)" =~ reason=WRONG_KEY|4-Way\ Handshake\ failed ]]
}

# True when the client's wpa_supplicant has completed the join.
client_joined() {
  [ "$(client_wpa_state)" = COMPLETED ]
}

check_wrong_password() {
  client_wpa_start "${AP_PASSWORD}x"
  local log
  wait_until 120 5 wrong_key_seen || { echo "no WRONG_KEY event in 120 s"; gsudo cat /run/client/wpa.log; return 1; }
  log="$(gsudo cat /run/client/wpa.log)"
  # The access point was found and answered; the join did not complete.
  expect_match "wpa log" 'Trying to (authenticate|associate)' "$log"
  ! printf '%s\n' "$log" | grep -q 'CTRL-EVENT-CONNECTED' || { echo "the join with a wrong password worked"; return 1; }
  [ "$(client_wpa_state)" != COMPLETED ] || { echo "wpa_state is COMPLETED"; return 1; }
}

check_join_and_lease() {
  client_wpa_start "$AP_PASSWORD"
  wait_until 120 3 client_joined || { echo "the join did not complete"; gsudo cat /run/client/wpa.log; return 1; }
  client dhcpcd -4 -1 -w -t 90 -C resolv.conf -C hostname wlan1
  local address options mac
  address="$(client ip -4 -o addr show wlan1 | awk '{ print $4 }')"
  expect_match "client address" '^10\.42\.0\.([1-9][0-9]|1[0-9][0-9]|2[0-4][0-9]|25[0-4])/24$' "$address"
  [ "$address" != "$AP_ADDRESS/24" ] || { echo "the client got the address of the access point"; return 1; }
  expect_match "default route of the client" "default via $AP_ADDRESS" "$(client ip route)"
  # A second discovery in test mode prints the options the server sends.
  options="$(client dhcpcd -4 -T -t 30 -C resolv.conf -C hostname wlan1 2>&1)"
  expect_match "DNS server option" "new_domain_name_servers='$AP_ADDRESS'" "$options"
  expect_match "router option" "new_routers='$AP_ADDRESS'" "$options"
  mac="$(client cat /sys/class/net/wlan1/address)"
  expect_match "lease file of the hotspot" "$mac" "$(gsudo cat /var/lib/NetworkManager/dnsmasq-wlan0.leases)"
}

check_dns() {
  gsudo mkdir -p "/etc/netns/$CLIENT_NS"
  printf 'nameserver %s\n' "$AP_ADDRESS" | gsh "sudo -n tee /etc/netns/$CLIENT_NS/resolv.conf >/dev/null"
  printf 'hosts: dns\n' | gsh "sudo -n tee /etc/netns/$CLIENT_NS/nsswitch.conf >/dev/null"
  expect_match "openresus.local" "^$AP_ADDRESS +openresus.local" "$(client getent hosts openresus.local)"
}

check_client_health() {
  expect_eq "status of http://openresus.local/api/health" 200 \
    "$(client curl --silent --output /dev/null --write-out '%{http_code}' --max-time 60 http://openresus.local/api/health)"
  local address
  address="$(client ip -4 -o addr show wlan1 | awk '{ print $4 }' | cut -d/ -f1)"
  # The server's own log shows the request coming from the client's address.
  local log
  log="$(gsudo journalctl -u openresus -b --no-pager)"
  [[ "$log" == *"\"url\":\"/api/health\",\"remoteAddress\":\"$address\""* ]] ||
    { echo "no request for /api/health from $address in the log of the server"; return 1; }
}

check_client_page_and_ssh() {
  expect_match "home page" 'OpenResus' "$(client curl --silent --max-time 60 "http://$AP_ADDRESS/")"
  local banner
  banner="$(gsh "sudo -n ip netns exec $CLIENT_NS nc -w 5 $AP_ADDRESS 22 </dev/null")"
  expect_match "SSH banner" '^SSH-2\.0-OpenSSH' "$banner"
}

# ---- the wired side and the firewall ---------------------------------------------------------------

peer_reply() {
  client curl --silent --max-time 8 --connect-timeout 5 "http://$GUEST_GATEWAY:$PEER_PORT/marker"
}

drop_counter() {
  gsudo nft list chain inet openresus_ap forward | sed -n 's/.*counter packets \([0-9]*\) .*/\1/p'
}

check_wired_temporary() {
  # The commands of the README, section "The wired port".
  gsudo nmcli connection add type ethernet ifname eth0 con-name wired-temporary ipv4.method auto connection.autoconnect no
  # The SSH session may drop while eth0 is reconfigured, so the status is not used; the waits and
  # assertions below check the result.
  gsudo nmcli connection up wired-temporary || true
  wait_until 120 3 guest_ssh_ready || { echo "SSH did not come back after bringing up the wired port"; return 1; }
  expect_eq "connection on eth0" wired-temporary "$(gsudo nmcli -g GENERAL.CONNECTION device show eth0)"
  expect_match "default route" "default via $GUEST_GATEWAY dev eth0" "$(g ip route)"
  # The Pi itself reaches the wired peer.
  expect_eq "the guest reaches the wired peer" "$PEER_MARKER" "$(g curl --silent --max-time 20 "http://$GUEST_GATEWAY:$PEER_PORT/marker")"
}

check_wired_peer_unreachable() {
  local before after reply
  before="$(drop_counter)"
  reply="$(peer_reply || true)"
  [ "$reply" != "$PEER_MARKER" ] || { echo "the client reached the wired peer through the Pi"; return 1; }
  after="$(drop_counter)"
  [ "$after" -gt "$before" ] || { echo "the drop counter did not rise ($before -> $after)"; return 1; }
  echo "drop counter $before -> $after"
}

check_firewall_control() {
  # Without the table the same request passes (so the peer and the path work) ...
  gsudo systemctl stop openresus-firewall.service
  expect_eq "reply without the firewall" "$PEER_MARKER" "$(peer_reply)"
  # ... and after the unit is started again it is dropped, while the Pi itself stays reachable.
  gsudo systemctl start openresus-firewall.service
  local reply
  reply="$(peer_reply || true)"
  [ "$reply" != "$PEER_MARKER" ] || { echo "the client reached the wired peer after the firewall was started again"; return 1; }
  expect_eq "health after reload" 200 \
    "$(client curl --silent --output /dev/null --write-out '%{http_code}' --max-time 60 "http://$AP_ADDRESS/api/health")"
  expect_eq "name resolution after reload" "$AP_ADDRESS" "$(client getent hosts openresus.local | awk '{ print $1 }')"
}

run_ap_checks() {
  if ! load_ap_credentials >/dev/null 2>&1; then
    # Without credentials no access point check can run: that is a failure, not a skip.
    check_fail PI-07 "the access point checks (hotspot, client, DNS, firewall, wired peer) could run" \
      "no access point credentials: /input/local.env is unusable and the keyfile in the guest gave none"
    return 0
  fi
  echo "access point credentials from $AP_SOURCE (SSID '$AP_SSID', band $AP_BAND, channel $AP_CHANNEL)"
  check PI-07 "mac80211_hwsim is loaded with two radios" check_hwsim
  check PI-07 "the Wi-Fi regulatory country is the one of local.env (WIFI_COUNTRY), or the one on the kernel command line" check_regulatory_country
  check PI-07 "the hotspot is up on wlan0: 10.42.0.1/24, mode AP, SSID and channel of local.env" check_hotspot
  check PI-07 "openresus-firewall.service is active and started before NetworkManager" check_firewall_order
  check PI-07 "the ruleset has openresus_ap and NetworkManager's nm-shared-wlan0" check_both_tables
  check PI-07 "the second radio moved into its own network namespace" check_move_radio
  check PI-07 "a join with a wrong password fails (WRONG_KEY, no connection)" check_wrong_password
  check PI-07 "the client joins with the password of local.env and gets a DHCP lease in 10.42.0.0/24" check_join_and_lease
  check PI-07 "the client resolves openresus.local to 10.42.0.1 through the DNS of the hotspot" check_dns
  check PI-07 "the client fetches http://openresus.local/api/health (200), seen by the server from its address" check_client_health
  check PI-07 "the client loads http://10.42.0.1/ and reaches SSH on 10.42.0.1" check_client_page_and_ssh
  check PI-07 "README: wired-temporary brings eth0 up and the Pi reaches the wired peer" check_wired_temporary
  check PI-07 "the client cannot reach a host on the wired side; the drop counter of openresus_ap rises" check_wired_peer_unreachable
  check PI-07 "control: without openresus-firewall the wired peer is reachable; with it again it is not, the Pi stays reachable" check_firewall_control
}
