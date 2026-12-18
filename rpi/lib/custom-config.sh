#!/usr/bin/env bash
# Validates the optional keys of rpi/local.env that customise the image (PI-12) and turns
# them into what the build needs: the Packer variables, the record lines of the release file and the
# manifest (PI-16), and the staged copy of the custom folder (PI-15). Nothing here is a secret.
# This file is sourced by rpi/build.sh (lib/config.sh calls load_customisations), never run. It
# needs bash 4 or newer and sets no shell options. Every message names the key. The global variables
# CUSTOM_TOUCH_DEVICE, CUSTOM_TOUCH_MATRIX, CUSTOM_SOUND_CARD, CUSTOM_SOUND_CONTROL, CUSTOM_SOUND_DB,
# CUSTOM_DIR_PATH, CUSTOM_FILES and CUSTOM_HOOKS hold the validated values; empty means "off".

# Names of files, folders and hooks in the custom folder: letters, digits and these punctuation
# characters. (No spaces and no comma, so that the record lines and the file lists stay simple.)
CUSTOM_NAME_CHARS='A-Za-z0-9._+@=:-'

# Prints a decimal number "-?digits[.digits]" as a whole number scaled by 10^places (extra decimals
# were refused before). A number with more than six integer digits prints as 999999 times the
# scale, which every range check then refuses. Arguments: number places
scaled_decimal() {
  local value="$1" places="$2" sign=1 int frac=""
  case "$value" in
    -*)
      sign=-1
      value="${value#-}"
      ;;
  esac
  int="${value%%.*}"
  if [[ "$value" == *.* ]]; then
    frac="${value#*.}"
  fi
  while [ "${#frac}" -lt "$places" ]; do
    frac="${frac}0"
  done
  int="${int#"${int%%[!0]*}"}"
  if [ "${#int}" -gt 6 ]; then
    int=999999
  fi
  printf '%s\n' "$((sign * (10#${int:-0} * 10 ** places + 10#$frac)))"
}

# Checks that a decimal number lies in [minimum, maximum] (both scaled by 10^places). Arguments:
# key value places minimum maximum hint
require_decimal_range() {
  local key="$1" value="$2" places="$3" minimum="$4" maximum="$5" hint="$6" scaled
  scaled="$(scaled_decimal "$value" "$places")"
  if [ "$scaled" -lt "$minimum" ] || [ "$scaled" -gt "$maximum" ]; then
    fail "local.env: $key $hint (got '$value')"
  fi
}

# Touch calibration: the device and the matrix (PI-12). Arguments: device matrix
check_touch_calibration() {
  local device="$1" matrix="$2" number number_regex='-?[0-9]+(\.[0-9]{1,6})?'
  local -a numbers
  require_match local.env TOUCH_CALIBRATION_DEVICE "$device" '^[0-9A-Fa-f]{4}:[0-9A-Fa-f]{4}$' \
    "must be a USB vendor:product id, four hex digits each, such as 1234:abcd (got '${device:0:20}')"
  require_match local.env TOUCH_CALIBRATION_MATRIX "$matrix" "^$number_regex( $number_regex){5}\$" \
    "must be six decimal numbers separated by single spaces, at most 6 decimals each (got '${matrix:0:60}')"
  read -r -a numbers <<<"$matrix"
  for number in "${numbers[@]}"; do
    require_decimal_range TOUCH_CALIBRATION_MATRIX "$number" 6 -10000000 10000000 \
      "must hold numbers between -10 and 10"
  done
}

# Sound output: the card, and the optional mixer control with its volume in dB (PI-12). Arguments:
# card control db (control and db are both empty or both given)
check_sound_output() {
  local card="$1" control="$2" db="$3"
  require_match local.env SOUND_CARD "$card" '^[A-Za-z][A-Za-z0-9_]{0,14}$' \
    "must be an ALSA card id: a letter, then letters, digits or _, 1 to 15 characters (got '${card:0:20}')"
  if [ -n "$control" ]; then
    require_match local.env SOUND_MIXER_CONTROL "$control" '^[A-Za-z0-9._-]([A-Za-z0-9 ._-]{0,42}[A-Za-z0-9._-])?$' \
      "must be a mixer control name of 1 to 44 letters, digits, spaces, . _ -, with no space at either end (got '${control:0:50}')"
    require_match local.env SOUND_MIXER_DB "$db" '^-?[0-9]+(\.[0-9]{1,2})?$' \
      "must be a number of dB with at most 2 decimals, such as -20 or -12.5 (got '${db:0:20}')"
    require_decimal_range SOUND_MIXER_DB "$db" 2 -12000 2400 "must be between -120 and 24"
  fi
}

# Reads the custom folder: checks that it holds only files/ and provision/, that every entry is a
# regular file or a folder with a safe name, and that every hook is called NN-*.sh. Sets
# CUSTOM_DIR_PATH (absolute or as given), CUSTOM_FILES (paths below files/) and CUSTOM_HOOKS (names
# in provision/), both sorted. Arguments: value directory-for-relative-paths
read_custom_dir() {
  local value="$1" base="$2" dir kind path name rest
  local -a files=() hooks=()
  case "$value" in
    /*) dir="$value" ;;
    *) dir="$base/$value" ;;
  esac
  [ -d "$dir" ] || fail "local.env: CUSTOM_DIR: directory not found: $dir"
  while IFS= read -r -d '' kind && IFS= read -r -d '' path; do
    name="${path%%/*}"
    rest="${path#*/}"
    case "$name" in
      files)
        [ "$name" != "$path" ] || { [ "$kind" = d ] || fail "local.env: CUSTOM_DIR: '$path' must be a folder"; continue; }
        [[ "$rest" =~ ^[/$CUSTOM_NAME_CHARS]+$ ]] ||
          fail "local.env: CUSTOM_DIR: '$path' has a name with other characters than letters, digits and . _ + @ = : -"
        case "$kind" in
          d) ;;
          f)
            [ -r "$dir/$path" ] || fail "local.env: CUSTOM_DIR: '$path' is not readable"
            files+=("$rest")
            ;;
          l) fail "local.env: CUSTOM_DIR: '$path' is a symbolic link (only regular files and folders are copied)" ;;
          *) fail "local.env: CUSTOM_DIR: '$path' is neither a regular file nor a folder" ;;
        esac
        ;;
      provision)
        [ "$name" != "$path" ] || { [ "$kind" = d ] || fail "local.env: CUSTOM_DIR: '$path' must be a folder"; continue; }
        [ "$kind" = f ] || fail "local.env: CUSTOM_DIR: '$path' must be a regular file (hooks are provision/NN-*.sh)"
        [[ "$rest" =~ ^[0-9]{2}-[$CUSTOM_NAME_CHARS]*\.sh$ ]] ||
          fail "local.env: CUSTOM_DIR: '$path' is not a hook: its name must be NN-*.sh with two digits (letters, digits and . _ + @ = : - only)"
        [ -r "$dir/$path" ] || fail "local.env: CUSTOM_DIR: '$path' is not readable"
        hooks+=("$rest")
        ;;
      *) fail "local.env: CUSTOM_DIR: '$path' is not allowed (the folder may hold only files/ and provision/)" ;;
    esac
  done < <(find -H "$dir" -mindepth 1 -printf '%y\0%P\0')
  CUSTOM_DIR_PATH="$dir"
  CUSTOM_FILES=()
  CUSTOM_HOOKS=()
  if [ "${#files[@]}" -gt 0 ]; then
    mapfile -t CUSTOM_FILES < <(printf '%s\n' "${files[@]}" | LC_ALL=C sort)
  fi
  if [ "${#hooks[@]}" -gt 0 ]; then
    mapfile -t CUSTOM_HOOKS < <(printf '%s\n' "${hooks[@]}" | LC_ALL=C sort)
  fi
}

# Reads the optional keys from CONFIG_VALUES of the caller (load_local_env), validates them and sets
# the globals named in the header. Argument: directory for relative paths
load_customisations() {
  local base="$1"
  CUSTOM_TOUCH_DEVICE="${CONFIG_VALUES[TOUCH_CALIBRATION_DEVICE]:-}"
  CUSTOM_TOUCH_MATRIX="${CONFIG_VALUES[TOUCH_CALIBRATION_MATRIX]:-}"
  CUSTOM_SOUND_CARD="${CONFIG_VALUES[SOUND_CARD]:-}"
  CUSTOM_SOUND_CONTROL="${CONFIG_VALUES[SOUND_MIXER_CONTROL]:-}"
  CUSTOM_SOUND_DB="${CONFIG_VALUES[SOUND_MIXER_DB]:-}"
  CUSTOM_DIR_PATH=""
  CUSTOM_FILES=()
  CUSTOM_HOOKS=()
  if [ -n "$CUSTOM_TOUCH_DEVICE" ] && [ -z "$CUSTOM_TOUCH_MATRIX" ]; then
    fail "local.env: TOUCH_CALIBRATION_MATRIX is missing (it is needed with TOUCH_CALIBRATION_DEVICE)"
  fi
  if [ -z "$CUSTOM_TOUCH_DEVICE" ] && [ -n "$CUSTOM_TOUCH_MATRIX" ]; then
    fail "local.env: TOUCH_CALIBRATION_DEVICE is missing (it is needed with TOUCH_CALIBRATION_MATRIX)"
  fi
  if [ -n "$CUSTOM_TOUCH_DEVICE" ]; then
    check_touch_calibration "$CUSTOM_TOUCH_DEVICE" "$CUSTOM_TOUCH_MATRIX"
  fi
  if [ -n "$CUSTOM_SOUND_CONTROL" ] && [ -z "$CUSTOM_SOUND_DB" ]; then
    fail "local.env: SOUND_MIXER_DB is missing (it is needed with SOUND_MIXER_CONTROL)"
  fi
  if [ -z "$CUSTOM_SOUND_CONTROL" ] && [ -n "$CUSTOM_SOUND_DB" ]; then
    fail "local.env: SOUND_MIXER_CONTROL is missing (it is needed with SOUND_MIXER_DB)"
  fi
  if [ -n "$CUSTOM_SOUND_CONTROL" ] && [ -z "$CUSTOM_SOUND_CARD" ]; then
    fail "local.env: SOUND_CARD is missing (it is needed with SOUND_MIXER_CONTROL and SOUND_MIXER_DB)"
  fi
  if [ -n "$CUSTOM_SOUND_CARD" ]; then
    check_sound_output "$CUSTOM_SOUND_CARD" "$CUSTOM_SOUND_CONTROL" "$CUSTOM_SOUND_DB"
  fi
  if [ -n "${CONFIG_VALUES[CUSTOM_DIR]:-}" ]; then
    read_custom_dir "${CONFIG_VALUES[CUSTOM_DIR]}" "$base"
  fi
}

# Prints the record lines of the customisations that are on (PI-16), one per line, nothing when
# there is none. The same lines go to /etc/openresus-image-release, the manifest and the log.
customisation_lines() {
  local hook_names
  if [ -n "$CUSTOM_TOUCH_DEVICE" ]; then
    printf 'CUSTOM_TOUCH_CALIBRATION=%s %s\n' "${CUSTOM_TOUCH_DEVICE,,}" "$CUSTOM_TOUCH_MATRIX"
  fi
  if [ -n "$CUSTOM_SOUND_CONTROL" ]; then
    printf 'CUSTOM_SOUND=%s %s %sdB\n' "$CUSTOM_SOUND_CARD" "$CUSTOM_SOUND_CONTROL" "$CUSTOM_SOUND_DB"
  elif [ -n "$CUSTOM_SOUND_CARD" ]; then
    printf 'CUSTOM_SOUND=%s\n' "$CUSTOM_SOUND_CARD"
  fi
  if [ "${#CUSTOM_FILES[@]}" -gt 0 ]; then
    printf 'CUSTOM_DIR_FILES=%s\n' "${#CUSTOM_FILES[@]}"
  fi
  if [ "${#CUSTOM_HOOKS[@]}" -gt 0 ]; then
    hook_names="$(printf '%s,' "${CUSTOM_HOOKS[@]}")"
    printf 'CUSTOM_DIR_HOOKS=%s\n' "${hook_names%,}"
  fi
}

# Logs which customisations are on (the record lines, which hold no secret), or that there is none.
log_customisations() {
  local lines line
  lines="$(customisation_lines)"
  if [ -z "$lines" ]; then
    log "customisations: none"
    return 0
  fi
  while IFS= read -r line; do
    log "customisation: $line"
  done <<<"$lines"
}

# Prints the arguments for Packer that carry the typed options, as NUL-separated words (read them
# with mapfile -d ''); nothing for an option that is off, so an uncustomised build runs the same
# command as before.
customisation_packer_args() {
  if [ -n "$CUSTOM_TOUCH_DEVICE" ]; then
    printf '%s\0' -var "touch_calibration_device=${CUSTOM_TOUCH_DEVICE,,}" -var "touch_calibration_matrix=$CUSTOM_TOUCH_MATRIX"
  fi
  if [ -n "$CUSTOM_SOUND_CARD" ]; then
    printf '%s\0' -var "sound_card=$CUSTOM_SOUND_CARD"
  fi
  if [ -n "$CUSTOM_SOUND_CONTROL" ]; then
    printf '%s\0' -var "sound_mixer_control=$CUSTOM_SOUND_CONTROL" -var "sound_mixer_db=$CUSTOM_SOUND_DB"
  fi
}

# Writes the staged copy of the customisations that Packer uploads to the image, and that
# lib/finish.sh reads for the manifest. Argument: stage directory (made empty first). Layout:
#   release.txt       the record lines (empty when nothing is customised)
#   files.list        one line per custom file: <octal mode> <sha256> <path below files/>
#   hooks.list        one line per hook: <sha256> <name>
#   files/, provision/  copies of the custom folder (empty folders when there is none)
stage_customisations() {
  local stage="$1" path mode hash
  rm -rf "$stage"
  mkdir -p "$stage/files" "$stage/provision"
  customisation_lines >"$stage/release.txt"
  : >"$stage/files.list"
  : >"$stage/hooks.list"
  # Empty folders of files/ are not copied: a folder is made when a file needs it (PI-15).
  if [ "${#CUSTOM_FILES[@]}" -gt 0 ]; then
    for path in "${CUSTOM_FILES[@]}"; do
      mkdir -p "$stage/files/$(dirname "$path")"
      cp --preserve=mode "$CUSTOM_DIR_PATH/files/$path" "$stage/files/$path"
      mode="$(stat -c '%a' "$stage/files/$path")"
      hash="$(sha256sum "$stage/files/$path" | cut -d' ' -f1)"
      printf '%s %s %s\n' "$mode" "$hash" "$path" >>"$stage/files.list"
    done
  fi
  if [ "${#CUSTOM_HOOKS[@]}" -gt 0 ]; then
    for path in "${CUSTOM_HOOKS[@]}"; do
      cp --preserve=mode "$CUSTOM_DIR_PATH/provision/$path" "$stage/provision/$path"
      hash="$(sha256sum "$stage/provision/$path" | cut -d' ' -f1)"
      printf '%s %s\n' "$hash" "$path" >>"$stage/hooks.list"
    done
  fi
}
