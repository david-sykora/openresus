#!/usr/bin/env bash
# Reads and validates rpi/versions.env and rpi/local.env for rpi/build.sh (PI-01, PI-02).
# Both files are read as data (KEY=value lines), never executed. Every message names the key.
# This file is sourced, never run. It needs bash 4 or newer and sets no shell options.
# The variables it sets (one per key of versions.env, and ADMIN_SSH_PUBLIC_KEY, AP_SSID, AP_PASSWORD,
# AP_BAND, AP_CHANNEL, WIFI_COUNTRY) are used by the script that sources it, which shellcheck cannot see here.
# shellcheck disable=SC2034

# Keys of rpi/versions.env and rpi/local.env: all must be present, no others are accepted, except
# the optional keys of local.env (LOCAL_OPTIONAL_KEYS), which may be left out but never empty.
VERSIONS_KEYS=(BASE_IMAGE_URL BASE_IMAGE_SHA256 NODE_VERSION NODE_URL NODE_SHA256
  PACKER_BUILDER_IMAGE APP_BUILD_IMAGE BINFMT_IMAGE SHELLCHECK_IMAGE IMAGE_REVISION IMAGE_SIZE)
LOCAL_KEYS=(ADMIN_SSH_PUBLIC_KEY_FILE AP_SSID AP_PASSWORD AP_BAND AP_CHANNEL WIFI_COUNTRY)
LOCAL_OPTIONAL_KEYS=(TOUCH_CALIBRATION_DEVICE TOUCH_CALIBRATION_MATRIX SOUND_CARD SOUND_MIXER_CONTROL
  SOUND_MIXER_DB CUSTOM_DIR)

# Channels accepted for the 5 GHz band: the ones without radar detection. The check follows the band
# only: no country is looked up (PI-07), so the channel must also be one that the Wi-Fi country of
# local.env allows (rpi/README.md, "local.env").
CHANNELS_A=" 36 40 44 48 149 153 157 161 165 "

# Reads KEY=value lines of a file into the array CONFIG_VALUES of the caller (declare -A there).
# The remaining arguments are the allowed keys; a missing, empty, repeated or unknown key stops
# the build. A trailing carriage return is removed; no other character of a value is changed (a
# password may hold spaces or quotes). The array CONFIG_OPTIONAL of the caller (declared with
# `local -a` there, optional) names further keys that are accepted but need not be present; one that
# is present must not be empty. Arguments: file label key...
read_config_file() {
  local file="$1" label="$2"
  shift 2
  local -a allowed=("$@")
  local -a optional=("${CONFIG_OPTIONAL[@]+"${CONFIG_OPTIONAL[@]}"}")
  local line key value found allowed_key optional_key
  [ -f "$file" ] || fail "$label: file not found: $file"
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$line" in
      '' | '#'*) continue ;;
    esac
    [[ "$line" == *=* ]] || fail "$label: line is not KEY=value: '${line:0:40}'"
    key="${line%%=*}"
    value="${line#*=}"
    found=false
    for allowed_key in "${allowed[@]}" ${optional[@]+"${optional[@]}"}; do
      if [ "$key" = "$allowed_key" ]; then found=true; fi
    done
    $found || fail "$label: unknown key '$key'"
    [ -z "${CONFIG_VALUES[$key]+set}" ] || fail "$label: key '$key' is given twice"
    CONFIG_VALUES[$key]="$value"
  done <"$file"
  for allowed_key in "${allowed[@]}"; do
    [ -n "${CONFIG_VALUES[$allowed_key]+set}" ] || fail "$label: key '$allowed_key' is missing"
    [ -n "${CONFIG_VALUES[$allowed_key]}" ] || fail "$label: key '$allowed_key' is empty"
  done
  for optional_key in ${optional[@]+"${optional[@]}"}; do
    if [ -n "${CONFIG_VALUES[$optional_key]+set}" ] && [ -z "${CONFIG_VALUES[$optional_key]}" ]; then
      fail "$label: key '$optional_key' is empty (remove the line to leave it off)"
    fi
  done
}

# Checks that a value matches an extended regular expression (bytes, not characters).
# Arguments: label key value regex hint
require_match() {
  local label="$1" key="$2" value="$3" regex="$4" hint="$5"
  local LC_ALL=C
  [[ "$value" =~ $regex ]] || fail "$label: $key $hint"
}

# Reads rpi/versions.env, validates it and sets one global variable per key. Argument: file
load_versions() {
  local file="$1" key
  local -A CONFIG_VALUES=()
  read_config_file "$file" "versions.env" "${VERSIONS_KEYS[@]}"
  require_match versions.env BASE_IMAGE_URL "${CONFIG_VALUES[BASE_IMAGE_URL]}" '^https://[^ ]+\.img\.xz$' "must be an https URL of an .img.xz file"
  require_match versions.env BASE_IMAGE_SHA256 "${CONFIG_VALUES[BASE_IMAGE_SHA256]}" '^[0-9a-f]{64}$' "must be 64 lower-case hex digits"
  require_match versions.env NODE_VERSION "${CONFIG_VALUES[NODE_VERSION]}" '^24\.[0-9]+\.[0-9]+$' "must be a Node 24 version such as 24.1.0"
  require_match versions.env NODE_URL "${CONFIG_VALUES[NODE_URL]}" '^https://[^ ]+-linux-arm64\.tar\.xz$' "must be an https URL of a linux-arm64 .tar.xz file"
  require_match versions.env NODE_SHA256 "${CONFIG_VALUES[NODE_SHA256]}" '^[0-9a-f]{64}$' "must be 64 lower-case hex digits"
  for key in PACKER_BUILDER_IMAGE APP_BUILD_IMAGE BINFMT_IMAGE SHELLCHECK_IMAGE; do
    require_match versions.env "$key" "${CONFIG_VALUES[$key]}" '@sha256:[0-9a-f]{64}$' "must be pinned by digest (name@sha256:<64 hex digits>)"
  done
  require_match versions.env IMAGE_REVISION "${CONFIG_VALUES[IMAGE_REVISION]}" '^[1-9][0-9]{0,3}$' "must be a positive whole number"
  require_match versions.env IMAGE_SIZE "${CONFIG_VALUES[IMAGE_SIZE]}" '^[1-9][0-9]*G$' "must be a whole number of gibibytes such as 4G"
  case "${CONFIG_VALUES[NODE_URL]}" in
    *"/v${CONFIG_VALUES[NODE_VERSION]}/node-v${CONFIG_VALUES[NODE_VERSION]}-linux-arm64.tar.xz") ;;
    *) fail "versions.env: NODE_URL must name the version of NODE_VERSION (${CONFIG_VALUES[NODE_VERSION]})" ;;
  esac
  for key in "${VERSIONS_KEYS[@]}"; do
    printf -v "$key" '%s' "${CONFIG_VALUES[$key]}"
  done
}

# Checks one SSH public key file: a single line with a key type, base64 data whose own type field
# matches, and an optional comment. Prints the key as "type data comment". Argument: path
read_ssh_public_key() {
  local path="$1" line count=0 key_type="" data="" comment decoded_type
  [ -f "$path" ] || fail "local.env: ADMIN_SSH_PUBLIC_KEY_FILE: file not found: $path"
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$line" in
      '' | '#'*) continue ;;
    esac
    count=$((count + 1))
    read -r key_type data comment <<<"$line"
  done <"$path"
  if grep -q 'PRIVATE KEY' "$path"; then
    fail "local.env: ADMIN_SSH_PUBLIC_KEY_FILE: $path holds a private key; give the public key file (.pub)"
  fi
  [ "$count" -eq 1 ] || fail "local.env: ADMIN_SSH_PUBLIC_KEY_FILE: $path must hold exactly one public key line (found $count)"
  case "$key_type" in
    ssh-ed25519 | ssh-rsa | ecdsa-sha2-nistp256 | ecdsa-sha2-nistp384 | ecdsa-sha2-nistp521) ;;
    *) fail "local.env: ADMIN_SSH_PUBLIC_KEY_FILE: $path must hold an ssh-ed25519, ecdsa-sha2-* or ssh-rsa public key (found '${key_type:0:30}')" ;;
  esac
  # The key data starts with a 4-byte length and the key type; the type must agree with the first field.
  decoded_type="$(printf '%s' "$data" | base64 -d 2>/dev/null | tail -c +5 | head -c "${#key_type}" | tr -d '\0' || true)"
  [ "$decoded_type" = "$key_type" ] || fail "local.env: ADMIN_SSH_PUBLIC_KEY_FILE: $path does not hold a valid public key (the key data does not match its type)"
  printf '%s %s %s\n' "$key_type" "$data" "${comment:-}"
}

# Checks the SSID and the password of the access point. Bytes count, not characters.
check_ap_texts() {
  local LC_ALL=C
  [ "${#AP_SSID}" -ge 1 ] && [ "${#AP_SSID}" -le 32 ] || fail "local.env: AP_SSID must be 1 to 32 bytes (got ${#AP_SSID})"
  [[ "$AP_SSID" != *[[:cntrl:]]* ]] || fail "local.env: AP_SSID must not contain control characters"
  [ "${#AP_PASSWORD}" -ge 8 ] && [ "${#AP_PASSWORD}" -le 63 ] || fail "local.env: AP_PASSWORD must be 8 to 63 characters (got ${#AP_PASSWORD})"
  [[ "$AP_PASSWORD" =~ ^[\ -~]+$ ]] || fail "local.env: AP_PASSWORD must hold printable ASCII characters only"
  # The placeholders of local.env.example are public: a network built with them is open to anyone.
  [[ "$AP_SSID" != replace-with-* ]] || fail "local.env: AP_SSID still holds the placeholder of local.env.example; choose a network name"
  [[ "$AP_PASSWORD" != replace-with-* ]] || fail "local.env: AP_PASSWORD still holds the placeholder of local.env.example; choose a password"
}

# Reads rpi/local.env, validates every value and sets the globals ADMIN_SSH_PUBLIC_KEY (the key
# line), AP_SSID, AP_PASSWORD, AP_BAND, AP_CHANNEL and WIFI_COUNTRY, then those of the optional keys
# (load_customisations in custom-config.sh). Arguments: file, directory for relative paths
load_local_env() {
  local file="$1" base="$2" key_file
  local -A CONFIG_VALUES=()
  local -a CONFIG_OPTIONAL=("${LOCAL_OPTIONAL_KEYS[@]}")
  read_config_file "$file" "local.env" "${LOCAL_KEYS[@]}"
  key_file="${CONFIG_VALUES[ADMIN_SSH_PUBLIC_KEY_FILE]}"
  case "$key_file" in
    /*) ;;
    *) key_file="$base/$key_file" ;;
  esac
  ADMIN_SSH_PUBLIC_KEY="$(read_ssh_public_key "$key_file")"
  AP_SSID="${CONFIG_VALUES[AP_SSID]}"
  AP_PASSWORD="${CONFIG_VALUES[AP_PASSWORD]}"
  AP_BAND="${CONFIG_VALUES[AP_BAND]}"
  AP_CHANNEL="${CONFIG_VALUES[AP_CHANNEL]}"
  WIFI_COUNTRY="${CONFIG_VALUES[WIFI_COUNTRY]}"
  require_match local.env WIFI_COUNTRY "$WIFI_COUNTRY" '^[A-Z]{2}$' "must be a two-letter country code in capital letters, such as DE or US (got '${WIFI_COUNTRY:0:20}')"
  check_ap_texts
  case "$AP_BAND" in
    bg)
      require_match local.env AP_CHANNEL "$AP_CHANNEL" '^([1-9]|1[0-3])$' "must be 1 to 13 for the band bg (got '$AP_CHANNEL')"
      ;;
    a)
      [[ "$CHANNELS_A" == *" $AP_CHANNEL "* ]] || fail "local.env: AP_CHANNEL must be one of${CHANNELS_A}for the band a (got '$AP_CHANNEL')"
      ;;
    *) fail "local.env: AP_BAND must be bg or a (got '${AP_BAND:0:20}')" ;;
  esac
  load_customisations "$base"
}
