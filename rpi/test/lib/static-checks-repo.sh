#!/usr/bin/env bash
# Runs inside the static container (sourced by static-container.sh, not on the host): the checks of
# the build inputs and the documentation that need no image content (PI-01, PI-02, PI-11).
# They run rpi/build.sh --check, which needs no Docker, on temporary inputs. Needs check.sh and /rpi
# (the rpi/ directory of the repository, read-only). Every function is one check body.

# Runs build.sh --check with a local.env made of the given lines and prints its output; fails if
# the exit status is not the expected one. Arguments: expected-status local-env-text rpi-directory
build_check() {
  local expected="$1" text="$2" directory="${3:-/rpi}" status=0 output
  printf '%s\n' "$text" >/tmp/test-local.env
  output="$("$directory/build.sh" --check --local-env /tmp/test-local.env 2>&1)" || status=$?
  printf '%s\n' "$output"
  [ "$status" -eq "$expected" ] || { echo "build.sh --check exited with $status, expected $expected"; return 1; }
}

# The text of a valid local.env, with an optional replacement of one line. Arguments: [key value]
local_env_text() {
  [ -f /tmp/test-key.pub ] || ssh-keygen -q -t ed25519 -N '' -C test -f /tmp/test-key
  printf 'ADMIN_SSH_PUBLIC_KEY_FILE=/tmp/test-key.pub\nAP_SSID=test net\nAP_PASSWORD=%s\nAP_BAND=%s\nAP_CHANNEL=%s\nWIFI_COUNTRY=%s\n' \
    "${PASSWORD:-correct horse}" "${BAND:-bg}" "${CHANNEL:-6}" "${COUNTRY:-DE}"
}

check_local_env_validation() {
  local out
  build_check 0 "$(local_env_text)" >/dev/null
  out="$(PASSWORD=1234567 build_check 1 "$(PASSWORD=1234567 local_env_text)")"
  expect_match "message for a 7-character password" 'AP_PASSWORD must be 8 to 63 characters' "$out"
  out="$(CHANNEL=14 build_check 1 "$(CHANNEL=14 local_env_text)")"
  expect_match "message for channel 14 on bg" 'AP_CHANNEL must be 1 to 13' "$out"
  out="$(build_check 1 "$(local_env_text | sed 's|/tmp/test-key.pub|/tmp/missing.pub|')")"
  expect_match "message for a missing key file" 'ADMIN_SSH_PUBLIC_KEY_FILE: file not found' "$out"
  out="$(build_check 1 "$(local_env_text | sed '/^AP_BAND=/d')")"
  expect_match "message for a missing key" "key 'AP_BAND' is missing" "$out"
  # The placeholders of local.env.example are public, so a network built with them would be open.
  out="$(build_check 1 "$(local_env_text | sed 's/^AP_SSID=.*/AP_SSID=replace-with-the-network-name/')")"
  expect_match "message for the placeholder SSID" 'AP_SSID still holds the placeholder' "$out"
  out="$(PASSWORD=replace-with-a-password build_check 1 "$(PASSWORD=replace-with-a-password local_env_text)")"
  expect_match "message for the placeholder password" 'AP_PASSWORD still holds the placeholder' "$out"
}

check_pin_validation() {
  # A copy of the build scripts with one broken pin each: build.sh must name the pin.
  local copy=/tmp/rpi-copy out
  rm -rf "$copy"
  mkdir -p "$copy"
  cp -a /rpi/build.sh /rpi/lib /rpi/versions.env "$copy/"
  build_check 0 "$(local_env_text)" "$copy" >/dev/null
  sed -i 's/^NODE_SHA256=.*/NODE_SHA256=abc/' "$copy/versions.env"
  out="$(build_check 1 "$(local_env_text)" "$copy")"
  expect_match "message for a short sha256" 'NODE_SHA256' "$out"
  cp /rpi/versions.env "$copy/versions.env"
  sed -i 's/^APP_BUILD_IMAGE=.*/APP_BUILD_IMAGE=node:24-bookworm/' "$copy/versions.env"
  out="$(build_check 1 "$(local_env_text)" "$copy")"
  expect_match "message for an image without a digest" 'APP_BUILD_IMAGE' "$out"
}

# PI-07: the Wi-Fi country is a required key of local.env with a validated value, and the message
# names the key. Any two capital letters are accepted: the channel check follows the band, not the country.
check_wifi_country() {
  local out value
  build_check 0 "$(local_env_text)" >/dev/null
  out="$(build_check 0 "$(COUNTRY=US local_env_text)")"
  expect_match "the country is reported" 'Wi-Fi country US' "$out"
  out="$(build_check 1 "$(local_env_text | sed '/^WIFI_COUNTRY=/d')")"
  expect_match "message for a missing country" "key 'WIFI_COUNTRY' is missing" "$out"
  out="$(build_check 1 "$(local_env_text | sed 's/^WIFI_COUNTRY=.*/WIFI_COUNTRY=/')")"
  expect_match "message for an empty country" "key 'WIFI_COUNTRY' is empty" "$out"
  for value in de D DEU 12 "D E" replace-with-two-letters; do
    out="$(build_check 1 "$(COUNTRY="$value" local_env_text)")"
    expect_match "message for the country '$value'" 'local\.env: WIFI_COUNTRY must be a two-letter country code in capital letters' "$out"
  done
  out="$(build_check 1 "$(local_env_text; printf 'WIFI_COUNTRY=FR\n')")"
  expect_match "message for a country given twice" "key 'WIFI_COUNTRY' is given twice" "$out"
  # The example file asks for a choice: copied unchanged, it must not pass.
  out="$(build_check 1 "$(grep -Ev '^(#|$)' /rpi/local.env.example | sed 's|^ADMIN_SSH_PUBLIC_KEY_FILE=.*|ADMIN_SSH_PUBLIC_KEY_FILE=/tmp/test-key.pub|')")"
  expect_match "message for the unchanged example" 'WIFI_COUNTRY must be a two-letter country code' "$out"
  # No country is fixed anywhere in the build: the sources name none (PI-07).
  [ -z "$(grep -rEn 'regdom=[A-Z]{2}|^country=[A-Z]{2}' /rpi/provision /rpi/lib /rpi/build.sh /rpi/packer || true)" ] ||
    { echo "a country is fixed in the build sources"; return 1; }
}

# PI-03: no file pins a commit of the repository; build.sh takes --ref and checks it before Docker.
check_no_pinned_commit() {
  local copy=/tmp/rpi-copy-ref out value
  rm -rf "$copy"
  mkdir -p "$copy"
  cp -a /rpi/build.sh /rpi/lib /rpi/versions.env "$copy/"
  if grep -q 'OPENRESUS_GIT_REF' /rpi/versions.env /rpi/build.sh /rpi/lib/*.sh /rpi/provision/*.sh; then
    echo "the removed pin OPENRESUS_GIT_REF is still named in the build files"
    return 1
  fi
  [ -z "$(grep -En '(^|[^0-9a-f])[0-9a-f]{40}([^0-9a-f]|$)' /rpi/versions.env /rpi/local.env.example /rpi/build.sh /rpi/lib/*.sh | grep -Ev 'sha256:' || true)" ] ||
    { echo "a 40-character hash is written in the build files"; return 1; }
  # The old key is refused, so a pin cannot come back unnoticed.
  printf 'OPENRESUS_GIT_REF=%s\n' "$(printf '1%.0s' {1..40})" >>"$copy/versions.env"
  out="$(build_check 1 "$(local_env_text)" "$copy")"
  expect_match "message for the removed pin" "unknown key 'OPENRESUS_GIT_REF'" "$out"
  # --check needs no git and accepts any well-formed ref; a malformed one is refused before the build starts.
  printf '%s\n' "$(local_env_text)" >/tmp/test-local.env
  /rpi/build.sh --check --ref main --local-env /tmp/test-local.env >/dev/null
  /rpi/build.sh --check --ref v1.0.0 --local-env /tmp/test-local.env >/dev/null
  for value in -x "a b" 'a;b' "\$(id)" ""; do
    out="$(/rpi/build.sh --check --ref "$value" --local-env /tmp/test-local.env 2>&1)" && { echo "--ref '$value' was accepted"; return 1; }
    expect_match "message for the ref '$value'" "usable git ref" "$out"
  done
  out="$(/rpi/build.sh --check --ref 2>&1)" && { echo "--ref without a value was accepted"; return 1; }
  expect_match "message for --ref without a value" "--ref needs" "$out"
}

check_readme_sections() {
  local heading
  for heading in "Overview" "Host prerequisites" "\`local.env\`" "Build" "Flashing and first boot" "Connecting a tablet" "SSH" \
    "Updating" "Releasing" "Troubleshooting"; do
    grep -Fxq "## $heading" /rpi/README.md || { echo "rpi/README.md has no section '## $heading'"; return 1; }
  done
  grep -q '^```$' /rpi/README.md || { echo "rpi/README.md has no diagram"; return 1; }
}

# Fails when a KEY=value line is not directly preceded by a comment line (or by another key of the
# same group). Argument: file
every_variable_commented() {
  awk -v file="$1" '
    /^[A-Z_]+=/ { if (previous !~ /^#/ && previous !~ /^[A-Z_]+=/) { printf "%s: line %d has no comment: %s\n", file, NR, $0; bad = 1 } }
    { if ($0 != "") previous = $0; else previous = "" }
    END { exit bad }' "$1"
}

check_comments_and_headers() {
  every_variable_commented /rpi/versions.env
  every_variable_commented /rpi/local.env.example
  local script missing=""
  while IFS= read -r script; do
    [[ "$(sed -n 2p "$script")" == "# "* ]] || [ "$(sed -n 2p "$script")" = "#" ] || missing="$missing $script"
  done < <(find /rpi -name '*.sh' -not -path '/rpi/out/*' -not -path '/rpi/cache/*' -not -path '/rpi/test/out/*' | sort)
  expect_eq "scripts without a header comment" "" "$missing"
}

# PI-06: the appliance never turns analytics on. No file that goes into the image holds an
# ANALYTICS_ variable, so the offline Raspberry Pi has no tracker and its policy stays as it is.
check_no_analytics_variables() {
  expect_no_match /rpi/files/openresus/server.env 'ANALYTICS_'
  expect_eq "files of the image sources that name an ANALYTICS_ variable" "" \
    "$(grep -rl 'ANALYTICS_' /rpi/files || true)"
}

run_repo_checks() {
  check PI-01 "build.sh --check accepts a valid local.env and names the key of a wrong value or file" check_local_env_validation
  check PI-02 "build.sh --check refuses a broken pin (a short sha256, an image without digest)" check_pin_validation
  check PI-03 "no file pins a commit; the old OPENRESUS_GIT_REF key is refused and build.sh --ref checks its value" check_no_pinned_commit
  check PI-07 "WIFI_COUNTRY is required in local.env, two capital letters, named in the message; no country is fixed in the build" check_wifi_country
  check PI-11 "rpi/README.md has the required sections and the diagram" check_readme_sections
  check PI-11 "every script has a header comment; every variable of versions.env and local.env.example has a comment" check_comments_and_headers
  check PI-06 "no file of the image sources, server.env first, holds an ANALYTICS_ variable: the appliance never measures" check_no_analytics_variables
}
