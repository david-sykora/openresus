#!/usr/bin/env bash
# Runs inside the boot container (sourced by boot-container.sh, not on the host): the boot checks
# for SSH and sudo, the server and the web app, the clock and the kiosk with its screenshot.
# Each line starts with the requirement ID of rpi/TESTING.md (PI-xx).
# Needs the helpers of boot-guest.sh and check.sh, $HTTP_PORT, $BOOT_TIMEOUT and /out.

# Prints the body of an HTTP request to the server over the forwarded port. Arguments: path
http_body() {
  curl --silent --show-error --max-time 60 --header 'Accept: text/html' "http://127.0.0.1:$HTTP_PORT$1"
}

# Prints the HTTP status of a request to the server over the forwarded port, as a browser asks for
# a page (the server answers a client route with index.html only when HTML is accepted).
# Arguments: path
http_status() {
  curl --silent --output /dev/null --write-out '%{http_code}' --max-time 60 --header 'Accept: text/html' \
    "http://127.0.0.1:$HTTP_PORT$1"
}

# The value of KEY in /etc/openresus-image-release of the guest. Argument: key
release_value() {
  gsh "sed -n 's/^$1=//p' /etc/openresus-image-release"
}

# ---- SSH and sudo (PI-04, PI-05) ------------------------------------------------------------------

check_ssh_login() {
  g true
  expect_eq "the user of the session" administrator "$(g id -un)"
  expect_eq "sudo without a password" "" "$(gsudo true 2>&1)"
  expect_eq "the effective user of sudo" root "$(gsudo id -un)"
}

check_admin_key_login() {
  ssh -i /input/admin-key -p "$SSH_PORT" -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=no \
    -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR administrator@127.0.0.1 true
}

# Runs ssh with the given words (options and user@host) and prints its error text; the login must
# fail. Arguments: ssh arguments...
refused_login() {
  local text status=0
  text="$(ssh -i "$TEST_KEY" -p "$SSH_PORT" -o BatchMode=yes -o StrictHostKeyChecking=no \
    -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -o ConnectTimeout=20 "$@" true 2>&1)" || status=$?
  [ "$status" -ne 0 ] || { echo "the login worked, it must be refused"; return 1; }
  printf '%s\n' "$text"
}

check_root_refused() {
  local text
  text="$(refused_login root@127.0.0.1)"
  expect_match "ssh error for root" 'Permission denied' "$text"
}

check_password_refused() {
  local text
  text="$(refused_login -o PubkeyAuthentication=no -o PreferredAuthentications=password,keyboard-interactive administrator@127.0.0.1)"
  # The server names the methods it still accepts: only publickey.
  expect_match "methods offered by sshd" 'Permission denied \(publickey\)\.' "$text"
}

check_other_user_refused() {
  local text
  text="$(refused_login kiosk@127.0.0.1)"
  expect_match "ssh error for kiosk" 'Permission denied' "$text"
}

check_sshd_effective() {
  local effective
  effective="$(gsudo sshd -T -C user=administrator,host=localhost,addr=127.0.0.1)"
  local setting
  for setting in "permitrootlogin no" "passwordauthentication no" "kbdinteractiveauthentication no" "allowusers administrator"; do
    printf '%s\n' "$effective" | grep -qx "$setting" || { echo "sshd does not report '$setting'"; return 1; }
  done
}

check_host_keys_generated() {
  gsudo sh -c 'ls /etc/ssh/ssh_host_*_key >/dev/null && ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub'
}

check_accounts_runtime() {
  expect_match "root password status" '^root L' "$(gsudo passwd -S root)"
  expect_eq "account pi" "" "$(g getent passwd pi)"
  expect_eq "userconfig.service" masked "$(g systemctl is-enabled userconfig.service 2>&1 || true)"
  local unit
  for unit in cloud-init-local cloud-init-main cloud-init-network cloud-config cloud-final; do
    expect_eq "$unit.service" masked "$(g systemctl is-enabled "$unit.service" 2>&1 || true)"
  done
  expect_match "kiosk may not use sudo" 'not allowed|may not run sudo' "$(gsudo sudo -l -U kiosk 2>&1 || true)"
}

# ---- the server and the web app (PI-03, PI-06) --------------------------------------------------------

check_service_active() {
  expect_eq "openresus.service" active "$(g systemctl is-active openresus.service)"
  expect_eq "restarts since boot" 0 "$(g systemctl show -p NRestarts --value openresus.service)"
  local pid user
  pid="$(g systemctl show -p MainPID --value openresus.service)"
  user="$(g ps -o user= -p "$pid")"
  expect_eq "user of the server process" openresus "$user"
}

check_service_hardening() {
  local property expected value
  for pair in User=openresus StateDirectory=openresus NoNewPrivileges=yes ProtectSystem=strict ProtectHome=yes \
    PrivateTmp=yes PrivateDevices=yes Restart=on-failure \
    "AmbientCapabilities=cap_net_bind_service" \
    "CapabilityBoundingSet=cap_net_bind_service"; do
    property="${pair%%=*}"
    expected="${pair#*=}"
    value="$(g systemctl show -p "$property" --value openresus.service)"
    [ "$value" = "$expected" ] || { echo "$property: expected [$expected], got [$value]"; return 1; }
  done
  # AF_NETLINK is required (PI-06): libuv reads the network interfaces through it, and the
  # server stops at start without it.
  value="$(g systemctl show -p RestrictAddressFamilies --value openresus.service | tr ' ' '\n' | sort | tr '\n' ' ')"
  expect_eq "RestrictAddressFamilies" "AF_INET AF_INET6 AF_NETLINK AF_UNIX " "$value"
}

check_port_80() {
  local listeners pid
  pid="$(g systemctl show -p MainPID --value openresus.service)"
  listeners="$(gsudo ss -Hltnp 'sport = :80')"
  # The process name of node's main thread is not "node"; the pid of the unit is what counts.
  expect_match "listener on port 80" "0\\.0\\.0\\.0:80 .*pid=$pid," "$listeners"
}

check_node_version() {
  local pid exe
  pid="$(g systemctl show -p MainPID --value openresus.service)"
  exe="$(gsudo readlink "/proc/$pid/exe")"
  expect_eq "the running binary" "/opt/node/$(release_value NODE_VERSION)/bin/node" "$exe"
  expect_eq "node --version" "v$(release_value NODE_VERSION)" "$(g node --version)"
}

check_landing_page() {
  local body
  body="$(http_body /)"
  expect_match "landing page" '<html' "$body"
  expect_match "landing page title" 'OpenResus' "$body"
  expect_eq "status of /" 200 "$(http_status /)"
}

check_client_route() {
  # A client-side route has no file: the server answers with index.html (history routing).
  expect_eq "status of /d/ABC123" 200 "$(http_status /d/ABC123)"
  expect_eq "body of /d/ABC123 equals the one of /" "$(http_body / | sha256sum)" "$(http_body /d/ABC123 | sha256sum)"
}

check_health() {
  expect_eq "status of /api/health" 200 "$(http_status /api/health)"
  expect_match "health body" '"status":"ok"' "$(http_body /api/health)"
}

check_database() {
  local header
  header="$(gsudo head -c 15 /var/lib/openresus/openresus.sqlite)"
  expect_eq "database header" "SQLite format 3" "$header"
  expect_eq "owner of the database" openresus "$(gsudo stat -c %U /var/lib/openresus/openresus.sqlite)"
}

# ---- name, clock (PI-07, PI-10) --------------------------------------------------------------------

# NetworkManager must read the keyfile without complaint (autoconnect=true).
check_keyfile_accepted() {
  local log
  log="$(gsudo journalctl -u NetworkManager -b --no-pager)"
  [[ "$log" != *'invalid setting'* ]] || { echo "NetworkManager warns about the keyfile: $(printf '%s\n' "$log" | grep 'invalid setting' | head -n 1 | cut -c1-200)"; return 1; }
  expect_eq "resolv.conf name servers at boot" "" "$(g sed -n 's/^nameserver[[:space:]]*//p' /etc/resolv.conf | tr '\n' ' ')"
}

check_hostname() {
  expect_eq "hostname" openresus "$(g hostname)"
}

check_clock() {
  local built now
  built="$(date -u -d "$(release_value BUILD_DATE)" +%s)"
  now="$(g date -u +%s)"
  [ "$now" -ge "$((built - 60))" ] || { echo "the clock ($now) is before the build date ($built): fake-hwclock did not restore it"; return 1; }
  # fake-hwclock-load is a one-shot service: it ran and ended with success.
  expect_eq "fake-hwclock-load result" success "$(g systemctl show -p Result --value fake-hwclock-load.service)"
  expect_eq "fake-hwclock-load ran" 0 "$(g systemctl show -p ExecMainStatus --value fake-hwclock-load.service)"
  expect_eq "fake-hwclock-save.timer" active "$(g systemctl is-active fake-hwclock-save.timer)"
}

# ---- the kiosk (PI-08) -----------------------------------------------------------------------------

# True when kiosk.service is active (it starts after the server and a bounded wait for it).
kiosk_active() {
  [ "$(g systemctl is-active kiosk.service)" = active ]
}

# Set by run_base_checks: false when the kiosk did not become active within the timeout, so the
# checks that need it fail at once instead of waiting again.
KIOSK_UP=false

need_kiosk() {
  $KIOSK_UP || { echo "kiosk.service was not active within ${BOOT_TIMEOUT}s (state: $(g systemctl is-active kiosk.service || true))"; return 1; }
}

check_kiosk_processes() {
  need_kiosk
  expect_eq "kiosk.service" active "$(g systemctl is-active kiosk.service)"
  g pgrep -u kiosk -x cage >/dev/null
  local line
  line="$(g pgrep -u kiosk -a -f -- '--kiosk' | head -n 1)"
  expect_match "the browser process" 'chromium' "$line"
  expect_match "chromium command line" '--kiosk' "$line"
  expect_match "chromium start page" 'http://localhost/' "$line"
}

check_kiosk_session() {
  need_kiosk
  expect_match "the session of kiosk" 'kiosk +seat0 .* tty1' "$(g loginctl list-sessions --no-legend)"
  expect_eq "no login prompt on tty1" masked "$(g systemctl is-enabled getty@tty1.service 2>&1 || true)"
  # ([a] keeps the pattern from matching the shell that runs pgrep.)
  ! g pgrep -f '[a]getty.* tty1' >/dev/null || { echo "a getty runs on tty1"; return 1; }
}

check_no_blanking() {
  expect_eq "consoleblank" 0 "$(g cat /sys/module/kernel/parameters/consoleblank)"
}

kiosk_page_requested() {
  [[ "$(gsudo journalctl -u openresus -b --no-pager)" == *'"url":"/","remoteAddress":"127.0.0.1"'* ]]
}

check_kiosk_requested_page() {
  need_kiosk
  # Only the browser asks for "/" from 127.0.0.1 (the wait helper asks for /api/health).
  wait_until 300 10 kiosk_page_requested || { echo "no request for / from 127.0.0.1 in the log of the server within 300 s"; return 1; }
}

# Waits until the screen shows something other than one colour, saves it to /out and checks it.
check_kiosk_screenshot() {
  need_kiosk
  local file=/out/kiosk-screenshot.png colors dominant total deadline=$((SECONDS + BOOT_TIMEOUT))
  while [ "$SECONDS" -lt "$deadline" ]; do
    screendump "$file" >/dev/null 2>&1 || true
    if [ -s "$file" ]; then
      colors="$(identify -format '%k' "$file")"
      if [ "$colors" -gt 16 ]; then
        break
      fi
    fi
    sleep 10
  done
  colors="$(identify -format '%k' "$file")"
  [ "$colors" -gt 16 ] || { echo "the screen shows only $colors colours after ${BOOT_TIMEOUT}s"; return 1; }
  # The share of the most common colour must be well below 100 % (a blank page is one colour).
  dominant="$(convert "$file" -format %c histogram:info:- | awk '{ if ($1 + 0 > most) most = $1 + 0 } END { printf "%d\n", most }')"
  total="$(identify -format '%w %h' "$file" | awk '{ print $1 * $2 }')"
  [ "$((dominant * 100 / total))" -lt 90 ] || { echo "one colour fills ${dominant} of ${total} pixels"; return 1; }
  echo "screenshot $file: $(identify -format '%wx%h' "$file"), $colors colours"
}

# True when the server answers /api/health over the forwarded port.
server_answers() {
  [ "$(http_status /api/health)" = 200 ]
}

run_base_checks() {
  # The server starts a few seconds after SSH is up; later checks should not race with that.
  wait_until 300 5 server_answers || note "the server did not answer /api/health within 300 s"
  check PI-04 "SSH as administrator with the test key works and sudo -n true succeeds" check_ssh_login
  if [ -f /input/admin-key ]; then
    check PI-04 "login with the SSH key of the build (local.env) works" check_admin_key_login
  fi
  check PI-04 "SSH as root is refused" check_root_refused
  check PI-05 "SSH with a password is refused (only publickey is offered)" check_password_refused
  check PI-05 "SSH as another user (kiosk) is refused" check_other_user_refused
  check PI-05 "sshd -T reports the four settings of the drop-in" check_sshd_effective
  check PI-05 "SSH host keys were generated on the first boot" check_host_keys_generated
  check PI-04 "root is locked, no pi account, first-boot wizard and cloud-init off, kiosk has no sudo" check_accounts_runtime
  check PI-06 "openresus.service is active, without restarts, as user openresus" check_service_active
  check PI-06 "openresus.service runs with the specified hardening and capabilities" check_service_hardening
  check PI-06 "the server listens on port 80 without root" check_port_80
  check PI-03 "the server runs the pinned node from /opt/node" check_node_version
  check PI-03 "/ returns the landing page over the forwarded port" check_landing_page
  check PI-03 "/d/ABC123 returns index.html (client route)" check_client_route
  check PI-06 "/api/health returns 200 over the forwarded port" check_health
  check PI-06 "the SQLite database exists in /var/lib/openresus, owned by openresus" check_database
  check PI-07 "the host name is openresus" check_hostname
  check PI-07 "NetworkManager reads the keyfile without a warning; no name server in /etc/resolv.conf" check_keyfile_accepted
  check PI-10 "fake-hwclock restored the clock (it is not before the build date; the VM clock started in 2020)" check_clock
  wait_until "$BOOT_TIMEOUT" 5 kiosk_active && KIOSK_UP=true
  check PI-08 "kiosk.service is active; cage and Chromium (--kiosk, http://localhost/) run as kiosk" check_kiosk_processes
  check PI-08 "the kiosk has a login session on tty1 and no getty runs there" check_kiosk_session
  check PI-08 "the console does not blank (consoleblank=0)" check_no_blanking
  check PI-08 "the server saw the browser fetch the home page" check_kiosk_requested_page
  check PI-08 "a QMP screendump after the kiosk is up is not a single colour (saved to rpi/test/out/kiosk-screenshot.png)" check_kiosk_screenshot
}
