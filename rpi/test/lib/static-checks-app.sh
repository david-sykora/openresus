#!/usr/bin/env bash
# Runs inside the static container (sourced by static-container.sh, not on the host): the static
# checks of the installed app, the server unit and the release file (PI-02, PI-03, PI-06,
# PI-09). Needs check.sh, static-checks-system.sh (image_stat, image_link), $ROOT, $RUN and
# /rpi (the rpi/ directory of the repository). Every function is one check body.

# The value of KEY in /etc/openresus-image-release. Argument: key
release_value() {
  sed -n "s/^$1=//p" "$ROOT/etc/openresus-image-release"
}

# The value of KEY in rpi/versions.env. Argument: key
pin_value() {
  sed -n "s/^$1=//p" /rpi/versions.env
}

# ---- PI-03 ----------------------------------------------------------------------------------------

check_opt_ownership() {
  local app_version path
  app_version="$(release_value IMAGE_VERSION)"
  app_version="${app_version%-r*}"
  for path in /opt /opt/node "/opt/node/$(pin_value NODE_VERSION)" /opt/openresus "/opt/openresus/$app_version" \
    "/opt/openresus/$app_version/server" "/opt/openresus/$app_version/migrations" "/opt/openresus/$app_version/web"; do
    image_stat "$path" "0:0 755"
  done
  local bad
  bad="$(find "$ROOT/opt" ! -type l \( ! -uid 0 -o -perm /022 \) | head -n 5)"
  expect_eq "files under /opt that are not root-owned or are group/world-writable" "" "$bad"
}

check_current_links() {
  local app_version
  app_version="$(release_value IMAGE_VERSION)"
  app_version="${app_version%-r*}"
  expect_eq "/opt/openresus/current" "$app_version" "$(image_link /opt/openresus/current)"
  expect_eq "/usr/local/bin/node" "/opt/node/$(pin_value NODE_VERSION)/bin/node" "$(image_link /usr/local/bin/node)"
  [ -f "$ROOT/opt/openresus/current/server/bin/main.mjs" ] || { echo "server/bin/main.mjs is missing"; return 1; }
  [ -f "$ROOT/opt/openresus/current/web/index.html" ] || { echo "web/index.html is missing"; return 1; }
  [ -n "$(find "$ROOT/opt/openresus/current/migrations" -name '*.sql' | head -n 1)" ] || { echo "no SQL migrations"; return 1; }
}

check_licence_files() {
  local current="$ROOT/opt/openresus/current" app_version file
  app_version="$(release_value IMAGE_VERSION)"
  app_version="${app_version%-r*}"
  for file in LICENSE OFL.txt THIRD-PARTY-NOTICES.txt web/LICENSE.txt web/THIRD-PARTY-NOTICES.txt; do
    [ -s "$current/$file" ] || { echo "$file is missing or empty"; return 1; }
    image_stat "/opt/openresus/$app_version/$file" "0:0 644"
  done
  expect_text "$current/LICENSE" "GNU GENERAL PUBLIC LICENSE"
  cmp "$current/LICENSE" "$current/web/LICENSE.txt"
  expect_text "$current/OFL.txt" "SIL OPEN FONT LICENSE Version 1.1"
  expect_match "packages of the server" '^fastify [0-9]' "$(grep -E '^fastify ' "$current/THIRD-PARTY-NOTICES.txt")"
  expect_match "packages of the web app" '^solid-js [0-9]' "$(grep -E '^solid-js ' "$current/web/THIRD-PARTY-NOTICES.txt")"
  expect_text "$current/web/THIRD-PARTY-NOTICES.txt" "SIL OPEN FONT LICENSE Version 1.1"
  expect_text "$current/web/THIRD-PARTY-NOTICES.txt" "https://creativecommons.org/licenses/by/4.0/"
}

check_node_version() {
  expect_eq "node --version under qemu-user" "v$(pin_value NODE_VERSION)" "$(chroot "$RUN" /usr/local/bin/node --version)"
  expect_eq "NODE_VERSION in the release file" "$(pin_value NODE_VERSION)" "$(release_value NODE_VERSION)"
}

check_bundle_starts() {
  local port=18080 pid status=0 healthy=false waited=0 body database=/tmp/static-check.sqlite
  chroot "$RUN" env HOST=127.0.0.1 PORT="$port" OPENRESUS_DB_PATH="$database" PUBLIC_ORIGIN=http://localhost \
    WEB_ROOT=/opt/openresus/current/web /usr/local/bin/node /opt/openresus/current/server/bin/main.mjs \
    >/tmp/static-bundle.log 2>&1 &
  pid=$!
  while [ "$waited" -lt 180 ]; do
    if curl --fail --silent --max-time 3 --output /dev/null "http://127.0.0.1:$port/api/health"; then
      healthy=true
      break
    fi
    kill -0 "$pid" 2>/dev/null || break
    sleep 1
    waited=$((waited + 1))
  done
  if $healthy; then
    body="$(curl --silent --max-time 10 "http://127.0.0.1:$port/api/health")"
    expect_match "health body" '"status":"ok"' "$body" || status=1
    expect_match "landing page" '<html' "$(curl --silent --max-time 10 "http://127.0.0.1:$port/")" || status=1
    [ -s "$RUN$database" ] || { echo "the temporary database was not created"; status=1; }
  else
    echo "the bundle did not answer /api/health within ${waited}s; its log:"
    cat /tmp/static-bundle.log
    status=1
  fi
  kill "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
  return "$status"
}

# ---- PI-06 ----------------------------------------------------------------------------------------

check_server_unit() {
  local unit="$ROOT/etc/systemd/system/openresus.service" line
  image_stat /etc/systemd/system/openresus.service "0:0 644"
  for line in "User=openresus" "Group=openresus" "StateDirectory=openresus" "EnvironmentFile=/etc/openresus/server.env" \
    "ExecStart=/usr/local/bin/node /opt/openresus/current/server/bin/main.mjs" \
    "AmbientCapabilities=CAP_NET_BIND_SERVICE" "CapabilityBoundingSet=CAP_NET_BIND_SERVICE" \
    "NoNewPrivileges=yes" "ProtectSystem=strict" "ProtectHome=yes" "PrivateTmp=yes" "PrivateDevices=yes" \
    "Restart=on-failure" "WantedBy=multi-user.target" "RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK"; do
    expect_line "$unit" "$line"
  done
  unit_enabled openresus.service
}

check_server_env() {
  image_stat /etc/openresus/server.env "0:0 644"
  local env="$ROOT/etc/openresus/server.env" line
  for line in "HOST=0.0.0.0" "PORT=80" "OPENRESUS_DB_PATH=/var/lib/openresus/openresus.sqlite" \
    "WEB_ROOT=/opt/openresus/current/web" "PUBLIC_ORIGIN=http://localhost,http://10.42.0.1,http://openresus.local" \
    "TRUST_PROXY=false"; do
    expect_line "$env" "$line"
  done
  # No secrets: no key that looks like a password, token or key.
  expect_no_match "$env" '^[A-Z_]*(PASSWORD|SECRET|TOKEN|KEY)[A-Z_]*='
}

check_units_verify() {
  # systemd's own syntax and ordering check of the units of the image (under qemu-user).
  local output status=0
  # The tool must run at all (qemu-user or the chroot can fail without naming a unit).
  chroot "$RUN" systemd-analyze --version >/dev/null || { echo "systemd-analyze does not run in the chroot"; return 1; }
  output="$(chroot "$RUN" systemd-analyze verify /etc/systemd/system/openresus.service /etc/systemd/system/kiosk.service \
    /etc/systemd/system/openresus-firewall.service 2>&1)" || status=$?
  # Exit status 1 means "found problems" (shown below); anything else means the tool did not run.
  [ "$status" -le 1 ] || { echo "systemd-analyze verify exited with $status: $output"; return 1; }
  # Warnings about the build chroot (no D-Bus, no /run/systemd) are not problems of the units.
  output="$(printf '%s\n' "$output" | grep -E '(openresus|kiosk)' | grep -vE 'Failed to (connect|open|get)|Cannot (connect|find)' || true)"
  expect_eq "systemd-analyze verify of the three units" "" "$output"
}

# ---- PI-09 and PI-02 ------------------------------------------------------------------------------

check_release_file() {
  local release="$ROOT/etc/openresus-image-release" version
  image_stat /etc/openresus-image-release "0:0 644"
  version="$(release_value IMAGE_VERSION)"
  expect_match "IMAGE_VERSION" '^[0-9]+\.[0-9]+\.[0-9]+-r[0-9]+$' "$version"
  expect_eq "the revision N of IMAGE_VERSION" "$(pin_value IMAGE_REVISION)" "${version##*-r}"
  # PI-03: the commit is not pinned in versions.env; the release file records the full hash that was built.
  expect_match "GIT_COMMIT" '^[0-9a-f]{40}$' "$(release_value GIT_COMMIT)"
  expect_match "BUILD_DATE" '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$' "$(release_value BUILD_DATE)"
  expect_text "$release" "# OpenResus Raspberry Pi 4 appliance image"
}

check_pins_in_release() {
  # PI-02: every pin of rpi/versions.env is recorded in the image, unchanged.
  local line
  while IFS= read -r line; do
    expect_line "$ROOT/etc/openresus-image-release" "$line"
  done < <(grep -Ev '^(#|$)' /rpi/versions.env)
}

check_neighbour_files() {
  # The outputs that build.sh writes next to the image (only when the input has them).
  local image="$1" base
  base="${image%.xz}"
  base="${base%.img}"
  if [ -f "$base.manifest.txt" ]; then
    expect_text "$base.manifest.txt" "version: $(release_value IMAGE_VERSION)"
    expect_text "$base.manifest.txt" "git commit: $(release_value GIT_COMMIT)"
    expect_text "$base.manifest.txt" "== packages in the image (dpkg -l) =="
    local line
    while IFS= read -r line; do
      expect_line "$base.manifest.txt" "$line"
    done < <(grep -Ev '^(#|$)' /rpi/versions.env)
  else
    echo "no manifest next to the image: skipped"
  fi
  if [ -f "$image.sha256" ]; then
    (cd "$(dirname "$image")" && sha256sum --check --status "$(basename "$image").sha256")
  fi
}

run_app_checks() {
  check PI-03 "/opt, /opt/node and /opt/openresus trees are root:root 0755 and not group/world-writable" check_opt_ownership
  check PI-03 "current symlink, /usr/local/bin/node link, bundle, migrations and web files are in place" check_current_links
  check PI-03 "the licence files of the server bundle, the web app and the fonts are in place" check_licence_files
  check PI-03 "node --version under qemu-user equals the pin" check_node_version
  check PI-03 "the bundle starts under qemu-user with a temporary database and answers /api/health" check_bundle_starts
  check PI-06 "openresus.service: User, StateDirectory, EnvironmentFile, capability and hardening settings" check_server_unit
  check PI-06 "server.env: mode 0644 root, the expected values, no secrets" check_server_env
  check PI-06 "systemd-analyze verify finds nothing in the three OpenResus units" check_units_verify
  check PI-09 "/etc/openresus-image-release: version, revision and date match versions.env, the commit is a full hash" check_release_file
  check PI-02 "every pin of rpi/versions.env is recorded in the release file" check_pins_in_release
  if [ -n "${IMAGE_INPUT_PATH:-}" ]; then
    check PI-09 "manifest and .sha256 next to the image match the image" check_neighbour_files "$IMAGE_INPUT_PATH"
  fi
}
