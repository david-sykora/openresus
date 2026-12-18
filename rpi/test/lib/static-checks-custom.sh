#!/usr/bin/env bash
# Runs inside the static container (sourced by static-container.sh, not on the host): the checks of
# the optional customisations of the image (PI-12 to PI-16) and of their documentation
# (PI-17). They hold for an uncustomised image (every customisation file must be absent) and for a
# customised one. The expected values come from /input/local.env and /input/custom (the custom
# folder, mounted by static.sh) when they are given; without them the record in the release file of
# the image is the reference. Needs check.sh, static-checks-system.sh (image_stat), the helpers
# build_check and local_env_text of static-checks-repo.sh, local_env_value and release_value of the
# other check files, $ROOT, $RUN and /rpi. Every function is one check body.

# ---- PI-12: the optional keys of local.env ---------------------------------------------------------

# Runs build.sh --check with the valid local.env plus extra lines, expects the exit status and
# prints the output. Arguments: expected-status extra-lines
check_with() {
  build_check "$1" "$(local_env_text)"$'\n'"$2"
}

# Fails unless build.sh --check refuses the extra lines with a message that names the key.
# Arguments: key extra-lines
refused_naming() {
  local out
  out="$(check_with 1 "$2")" || { printf '%s\n' "$out"; return 1; }
  expect_match "message for [$2]" "local\\.env: .*$1" "$out"
}

check_new_keys_accepted() {
  local dir=/tmp/custom-ok out
  rm -rf "$dir"
  mkdir -p "$dir/files/etc" "$dir/provision"
  echo content >"$dir/files/etc/example.conf"
  echo ': # hook' >"$dir/provision/10-example.sh"
  out="$(check_with 0 "TOUCH_CALIBRATION_DEVICE=1234:ABCD
TOUCH_CALIBRATION_MATRIX=-1 0 1 0 1 0
SOUND_CARD=USBAUDIO
SOUND_MIXER_CONTROL=PCM
SOUND_MIXER_DB=-20
CUSTOM_DIR=$dir")" || { printf '%s\n' "$out"; return 1; }
  expect_match "touch line (ids in lower case)" 'CUSTOM_TOUCH_CALIBRATION=1234:abcd -1 0 1 0 1 0' "$out"
  expect_match "sound line" 'CUSTOM_SOUND=USBAUDIO PCM -20dB' "$out"
  expect_match "files line" 'CUSTOM_DIR_FILES=1' "$out"
  expect_match "hooks line" 'CUSTOM_DIR_HOOKS=10-example.sh' "$out"
  expect_no_match_text "the output of --check" "correct horse" "$out"
  out="$(build_check 0 "$(local_env_text)")"
  expect_match "no customisation" 'customisations: none' "$out"
  # Values at the edges of the ranges, a card without a mixer and a custom folder given relative to local.env.
  check_with 0 $'TOUCH_CALIBRATION_DEVICE=ffff:0000\nTOUCH_CALIBRATION_MATRIX=10 -10 0.000001 -0.5 3 10.000000' >/dev/null
  check_with 0 $'SOUND_CARD=a\nSOUND_MIXER_CONTROL=Master Playback.1-x_y\nSOUND_MIXER_DB=-120' >/dev/null
  check_with 0 $'SOUND_CARD=Card_1234567890\nSOUND_MIXER_CONTROL=P\nSOUND_MIXER_DB=24.00' >/dev/null
  check_with 0 'SOUND_CARD=USBAUDIO' >/dev/null
  check_with 0 $'SOUND_CARD=USBAUDIO\nSOUND_MIXER_CONTROL=PCM\nSOUND_MIXER_DB=0' >/dev/null
  # A custom folder that is a symbolic link to a folder is followed (the entries inside are checked).
  ln -sfn "$dir" /tmp/custom-link
  expect_match "linked custom folder" 'CUSTOM_DIR_FILES=1' "$(check_with 0 'CUSTOM_DIR=custom-link')"
  mkdir -p /tmp/custom-rel/files
  check_with 0 'CUSTOM_DIR=custom-rel' >/dev/null
  # An empty custom folder is not a customisation.
  expect_match "empty folder" 'customisations: none' "$(check_with 0 'CUSTOM_DIR=custom-rel')"
}

# Prints nothing and succeeds when the text does not contain the string. Arguments: what string text
expect_no_match_text() {
  [[ "$3" != *"$2"* ]] || { printf '%s: contains %s\n' "$1" "$2"; return 1; }
}

check_touch_keys_refused() {
  local device matrix
  for device in 1234abcd 12g4:abcd 1234:abc 1234:abcd5 ' 1234:abcd' 'abcd:1234:0000'; do
    refused_naming TOUCH_CALIBRATION_DEVICE $'TOUCH_CALIBRATION_DEVICE='"$device"$'\nTOUCH_CALIBRATION_MATRIX=1 0 0 0 1 0'
  done
  for matrix in '1 0 0 0 1' '1 0 0 0 1 0 0' '1  0 0 0 1 0' '1,5 0 0 0 1 0' '11 0 0 0 1 0' '-10.000001 0 0 0 1 0' \
    '1.1234567 0 0 0 1 0' '+1 0 0 0 1 0' '1. 0 0 0 1 0' '.5 0 0 0 1 0' 'a 0 0 0 1 0' '1 0 0 0 1 0 ' '0 0 0 0 0 99999999999'; do
    refused_naming TOUCH_CALIBRATION_MATRIX $'TOUCH_CALIBRATION_DEVICE=1234:abcd\nTOUCH_CALIBRATION_MATRIX='"$matrix"
  done
  refused_naming TOUCH_CALIBRATION_MATRIX 'TOUCH_CALIBRATION_DEVICE=1234:abcd'
  refused_naming TOUCH_CALIBRATION_DEVICE 'TOUCH_CALIBRATION_MATRIX=1 0 0 0 1 0'
}

check_sound_keys_refused() {
  local card control db
  for card in 1USB USB-AUDIO USBAUDIOUSBAUDIOX 'USB AUDIO' '_USB'; do
    refused_naming SOUND_CARD "SOUND_CARD=$card"
  done
  for control in ' PCM' 'PCM ' 'PCM!' 'PCM"' "$(printf 'P%.0s' {1..45})"; do
    refused_naming SOUND_MIXER_CONTROL $'SOUND_CARD=USBAUDIO\nSOUND_MIXER_CONTROL='"$control"$'\nSOUND_MIXER_DB=-20'
  done
  for db in -120.01 24.01 1.234 abc '- 5' '+3' 200 -121 ; do
    refused_naming SOUND_MIXER_DB $'SOUND_CARD=USBAUDIO\nSOUND_MIXER_CONTROL=PCM\nSOUND_MIXER_DB='"$db"
  done
  refused_naming SOUND_MIXER_DB $'SOUND_CARD=USBAUDIO\nSOUND_MIXER_CONTROL=PCM'
  refused_naming SOUND_MIXER_CONTROL $'SOUND_CARD=USBAUDIO\nSOUND_MIXER_DB=-20'
  refused_naming SOUND_CARD $'SOUND_MIXER_CONTROL=PCM\nSOUND_MIXER_DB=-20'
}

check_empty_and_unknown_keys_refused() {
  local key out
  for key in TOUCH_CALIBRATION_DEVICE TOUCH_CALIBRATION_MATRIX SOUND_CARD SOUND_MIXER_CONTROL SOUND_MIXER_DB CUSTOM_DIR; do
    out="$(check_with 1 "$key=")" || { printf '%s\n' "$out"; return 1; }
    expect_match "message for an empty $key" "key '$key' is empty \\(remove the line to leave it off\\)" "$out"
  done
  out="$(check_with 1 $'SOUND_CARD=USBAUDIO\nSOUND_CARD=USBAUDIO')"
  expect_match "message for a repeated key" "key 'SOUND_CARD' is given twice" "$out"
  out="$(check_with 1 'SOUND_VOLUME=20')"
  expect_match "message for an unknown key" "unknown key 'SOUND_VOLUME'" "$out"
  # The required keys keep their rules.
  out="$(build_check 1 "$(local_env_text | sed 's/^AP_BAND=.*/AP_BAND=/')")"
  expect_match "message for an empty required key" "key 'AP_BAND' is empty" "$out"
  out="$(build_check 1 "$(local_env_text | sed '/^AP_SSID=/d')")"
  expect_match "message for a missing required key" "key 'AP_SSID' is missing" "$out"
}

check_custom_dir_refused() {
  local dir=/tmp/custom-bad
  rm -rf "$dir"
  mkdir -p "$dir/files" "$dir/provision"
  refused_naming CUSTOM_DIR "CUSTOM_DIR=/tmp/custom-missing"
  echo x >"$dir/stray.txt"
  refused_naming CUSTOM_DIR "CUSTOM_DIR=$dir"
  rm "$dir/stray.txt"
  mkdir "$dir/other"
  refused_naming CUSTOM_DIR "CUSTOM_DIR=$dir"
  rmdir "$dir/other"
  local name
  for name in 1-short.sh 100-long.sh 10-nosuffix 10-hook.txt 'ab-letters.sh' '10-with space.sh'; do
    : >"$dir/provision/$name"
    refused_naming CUSTOM_DIR "CUSTOM_DIR=$dir"
    rm "$dir/provision/$name"
  done
  mkdir "$dir/provision/10-folder.sh"
  refused_naming CUSTOM_DIR "CUSTOM_DIR=$dir"
  rmdir "$dir/provision/10-folder.sh"
  : >"$dir/files/with space"
  refused_naming CUSTOM_DIR "CUSTOM_DIR=$dir"
  rm "$dir/files/with space"
  ln -s /etc/passwd "$dir/files/link"
  refused_naming CUSTOM_DIR "CUSTOM_DIR=$dir"
  rm "$dir/files/link"
  mkfifo "$dir/files/pipe"
  refused_naming CUSTOM_DIR "CUSTOM_DIR=$dir"
  rm "$dir/files/pipe"
  # A link instead of one of the two folders.
  rmdir "$dir/files"
  ln -s /etc "$dir/files"
  refused_naming CUSTOM_DIR "CUSTOM_DIR=$dir"
  rm "$dir/files"
  # What is left is valid again (the check is not vacuous).
  mkdir "$dir/files"
  check_with 0 "CUSTOM_DIR=$dir" >/dev/null
}

# ---- reference values -------------------------------------------------------------------------------

# The record lines of the customisations in the image. Output: the CUSTOM_* lines of the release file.
actual_custom_lines() {
  grep '^CUSTOM_' "$ROOT/etc/openresus-image-release" || true
}

# The record lines that the image must hold, built from /input/local.env and /input/custom with
# no code of rpi/lib; without local.env the lines the image holds (the checks then prove only that the
# files agree with the record).
expected_custom_lines() {
  if [ ! -f /input/local.env ]; then
    actual_custom_lines
    return 0
  fi
  local device matrix card control db count hooks
  device="$(local_env_value TOUCH_CALIBRATION_DEVICE)"
  matrix="$(local_env_value TOUCH_CALIBRATION_MATRIX)"
  card="$(local_env_value SOUND_CARD)"
  control="$(local_env_value SOUND_MIXER_CONTROL)"
  db="$(local_env_value SOUND_MIXER_DB)"
  if [ -n "$device" ]; then
    printf 'CUSTOM_TOUCH_CALIBRATION=%s %s\n' "${device,,}" "$matrix"
  fi
  if [ -n "$control" ]; then
    printf 'CUSTOM_SOUND=%s %s %sdB\n' "$card" "$control" "$db"
  elif [ -n "$card" ]; then
    printf 'CUSTOM_SOUND=%s\n' "$card"
  fi
  if [ -n "$(local_env_value CUSTOM_DIR)" ]; then
    [ -d /input/custom ] || { echo "local.env names a CUSTOM_DIR but static.sh mounted no /input/custom" >&2; return 1; }
    count="$(find /input/custom/files -type f 2>/dev/null | wc -l)"
    hooks="$(find /input/custom/provision -maxdepth 1 -type f -printf '%f\n' 2>/dev/null | LC_ALL=C sort | paste -sd, -)"
    if [ "$count" -gt 0 ]; then
      printf 'CUSTOM_DIR_FILES=%s\n' "$count"
    fi
    if [ -n "$hooks" ]; then
      printf 'CUSTOM_DIR_HOOKS=%s\n' "$hooks"
    fi
  fi
}

# The value after "NAME=" in the expected record lines. Argument: name
custom_line_value() {
  expected_custom_lines | sed -n "s/^$1=//p"
}

# ---- PI-13 ----------------------------------------------------------------------------------------------

TOUCH_RULE=/etc/udev/rules.d/99-openresus-touch-calibration.rules

check_touch_rule() {
  local value device matrix
  value="$(custom_line_value CUSTOM_TOUCH_CALIBRATION)"
  if [ -z "$value" ]; then
    [ ! -e "$ROOT$TOUCH_RULE" ] || { echo "$TOUCH_RULE exists although no touch calibration was asked for"; return 1; }
    return 0
  fi
  device="${value%% *}"
  matrix="${value#* }"
  image_stat "$TOUCH_RULE" "0:0 644"
  expect_eq "the rule file" \
    "ACTION==\"add|change\", SUBSYSTEM==\"input\", KERNEL==\"event*\", ATTRS{idVendor}==\"${device%%:*}\", ATTRS{idProduct}==\"${device##*:}\", ENV{LIBINPUT_CALIBRATION_MATRIX}=\"$matrix\"" \
    "$(cat "$ROOT$TOUCH_RULE")"
  expect_eq "lines in the rule file" 1 "$(wc -l <"$ROOT$TOUCH_RULE")"
  # udev's own syntax check of the rule (under qemu-user).
  chroot "$RUN" udevadm verify "$TOUCH_RULE"
}

# ---- PI-14 ----------------------------------------------------------------------------------------------

check_sound_files() {
  local value card control db rest
  value="$(custom_line_value CUSTOM_SOUND)"
  if [ -z "$value" ]; then
    local file
    for file in /etc/asound.conf /etc/udev/rules.d/99-openresus-sound-volume.rules /etc/systemd/system/openresus-sound-volume.service; do
      [ ! -e "$ROOT$file" ] || { echo "$file exists although no sound output was asked for"; return 1; }
    done
    return 0
  fi
  card="${value%% *}"
  control=""
  db=""
  if [ "$value" != "$card" ]; then
    rest="${value#* }"
    db="${rest##* }"
    db="${db%dB}"
    control="${rest% *}"
  fi
  image_stat /etc/asound.conf "0:0 644"
  local conf="$ROOT/etc/asound.conf" line
  for line in 'pcm.!default {' '  type plug' "  slave.pcm \"dmix:CARD=$card,DEV=0\"" 'ctl.!default {' '  type hw' "  card \"$card\"" '}'; do
    expect_line "$conf" "$line"
  done
  expect_no_match "$conf" '^[[:space:]]*defaults\.'
  if [ -z "$control" ]; then
    local file
    for file in /etc/udev/rules.d/99-openresus-sound-volume.rules /etc/systemd/system/openresus-sound-volume.service; do
      [ ! -e "$ROOT$file" ] || { echo "$file exists although no mixer control was asked for"; return 1; }
    done
    return 0
  fi
  image_stat /etc/udev/rules.d/99-openresus-sound-volume.rules "0:0 644"
  image_stat /etc/systemd/system/openresus-sound-volume.service "0:0 644"
  expect_line "$ROOT/etc/udev/rules.d/99-openresus-sound-volume.rules" \
    "ACTION==\"change\", SUBSYSTEM==\"sound\", KERNEL==\"card*\", ENV{SOUND_INITIALIZED}==\"1\", ATTR{id}==\"$card\", TAG+=\"systemd\", ENV{SYSTEMD_WANTS}+=\"openresus-sound-volume.service\""
  local unit="$ROOT/etc/systemd/system/openresus-sound-volume.service"
  expect_line "$unit" "ExecStart=/usr/bin/amixer -c $card sset \"$control\" -- ${db}dB"
  expect_line "$unit" "Type=oneshot"
  expect_line "$unit" "After=alsa-restore.service"
  expect_no_match "$unit" '^(User|Group|DynamicUser)='
  # The unit is started by the rule only (no [Install] section, no enable link): no long-running service.
  expect_no_match "$unit" '^(\[Install\]|ExecStart=.*(sh|bash) )'
  ! find "$ROOT/etc/systemd/system" -name openresus-sound-volume.service -path '*.wants/*' | grep -q . ||
    { echo "openresus-sound-volume.service is enabled by a link; only the rule may start it"; return 1; }
  chroot "$RUN" udevadm verify /etc/udev/rules.d/99-openresus-sound-volume.rules
  local output status=0
  output="$(chroot "$RUN" systemd-analyze verify /etc/systemd/system/openresus-sound-volume.service 2>&1)" || status=$?
  [ "$status" -le 1 ] || { echo "systemd-analyze verify exited with $status: $output"; return 1; }
  output="$(printf '%s\n' "$output" | grep -E 'openresus-sound-volume' | grep -vE 'Failed to (connect|open|get)|Cannot (connect|find)' || true)"
  expect_eq "systemd-analyze verify of the sound volume unit" "" "$output"
}

# ---- PI-15 ----------------------------------------------------------------------------------------------

# Fails unless a path of the image is owned by root and not writable by group or world. Argument: path
root_owned_not_writable() {
  local got
  got="$(stat -c '%u:%g %a' "$ROOT$1")" || { echo "$1 does not exist"; return 1; }
  expect_eq "owner of $1" "0:0" "${got%% *}"
  [ $((8#${got##* } & 8#022)) -eq 0 ] || { echo "$1 is writable by group or world (mode ${got##* })"; return 1; }
}

check_custom_files() {
  local custom=/input/custom
  if [ -z "$(custom_line_value CUSTOM_DIR_FILES)" ]; then
    [ ! -e "$ROOT/tmp/openresus-custom" ] || { echo "/tmp/openresus-custom is left in the image"; return 1; }
    [ ! -e "$ROOT/etc/openresus-custom-test" ] || { echo "/etc/openresus-custom-test exists although no custom folder was given"; return 1; }
    return 0
  fi
  local path mode expected
  while IFS= read -r -d '' path; do
    path="${path#"$custom/files"}"
    mode="$(stat -c '%a' "$custom/files$path")"
    expected="$(printf '%o' "$((8#$mode & ~8#022))")"
    cmp -s "$custom/files$path" "$ROOT$path" || { echo "$path differs from the custom folder"; return 1; }
    image_stat "$path" "0:0 $expected"
  done < <(find "$custom/files" -type f -print0)
  while IFS= read -r -d '' path; do
    path="${path#"$custom/files"}"
    [ -n "$path" ] || continue
    root_owned_not_writable "$path"
  done < <(find "$custom/files" -type d -print0)
  # The folder that the files create is new: 0755.
  if [ -d "$custom/files/etc/openresus-custom-test" ]; then
    image_stat /etc/openresus-custom-test "0:0 755"
  fi
  # Folders that existed keep their modes (a custom file under /etc does not change /etc).
  image_stat /etc "0:0 755"
  [ ! -e "$ROOT/tmp/openresus-custom" ] || { echo "/tmp/openresus-custom is left in the image"; return 1; }
}

check_custom_hooks() {
  local hooks
  hooks="$(custom_line_value CUSTOM_DIR_HOOKS)"
  if [ -z "$hooks" ]; then
    [ ! -e "$ROOT/etc/openresus-custom-test/hook-10" ] || { echo "a test hook ran although no hook was given"; return 1; }
    return 0
  fi
  # Only the test hooks (rpi/test/fixtures/custom-folder/provision) leave markers to check.
  if [[ ",$hooks," != *",10-example.sh,"* || ",$hooks," != *",20-other.sh,"* ]]; then
    note "the custom folder is not the test fixture: only the count of the hooks was checked (by the build)"
    return 0
  fi
  # The test hooks leave markers: they ran once, as root, in
  # numeric order, after 90-kiosk.sh (the kiosk unit exists) and before 95-release.sh (no release
  # file yet), after the custom files, and without the secrets of local.env in their environment.
  [ -f "$ROOT/etc/openresus-custom-test/hook-10" ] || { echo "the marker of 10-example.sh is missing: the hook did not run"; return 1; }
  local marker="$ROOT/etc/openresus-custom-test/hook-10" line
  for line in "hook=10-example.sh" "user=0" "kiosk-unit=present" "release-file=missing" "custom-file=present" "secrets=0"; do
    expect_line "$marker" "$line"
  done
  # Each marker is appended to: a hook that ran twice would leave two "hook=" lines.
  expect_eq "hook= lines of 10-example.sh" 1 "$(grep -c '^hook=' "$marker")"
  expect_eq "hook= lines of 20-other.sh" 1 "$(grep -c '^hook=' "$ROOT/etc/openresus-custom-test/hook-20")"
  expect_line "$ROOT/etc/openresus-custom-test/hook-20" "hook=20-other.sh"
  expect_line "$ROOT/etc/openresus-custom-test/hook-20" "first-hook-done=yes"
}

# Runs one of the provisioning scripts in the throw-away chroot with a hand-made stage in
# /tmp/openresus-custom; sets STAGE_OUTPUT and STAGE_STATUS. Arguments: script-name [NAME=value...]
run_stage_script() {
  local script="$1"
  shift
  cp "/rpi/provision/$script" "$RUN/tmp/$script"
  STAGE_STATUS=0
  STAGE_OUTPUT="$(chroot "$RUN" env OPENRESUS_IMAGE_VERSION=1.0.0-r1 "$@" bash "/tmp/$script" 2>&1)" || STAGE_STATUS=$?
}

# Starts a new stage in the chroot: one file etc/stagetest/a.conf (source mode 664) and the hooks
# 10-ok.sh, 20-reads.sh (reads its standard input), 30-last.sh. The lists and the record are written
# here, not by rpi/lib, so that the scripts are checked against an independent stage.
new_stage() {
  local stage="$RUN/tmp/openresus-custom" hook
  rm -rf "$stage" "$RUN/etc/stagetest" "$RUN"/tmp/stage-ran-*
  mkdir -p "$stage/files/etc/stagetest" "$stage/provision"
  echo "staged content" >"$stage/files/etc/stagetest/a.conf"
  cat >"$stage/provision/10-ok.sh" <<'HOOK'
echo "$OPENRESUS_AP_PASSWORD_B64" >/tmp/stage-ran-10-secret
touch /tmp/stage-ran-10
HOOK
  printf 'cat >/dev/null; touch /tmp/stage-ran-20\n' >"$stage/provision/20-reads.sh"
  printf 'touch /tmp/stage-ran-30\n' >"$stage/provision/30-last.sh"
  printf '664 %s etc/stagetest/a.conf\n' "$(sha256sum "$stage/files/etc/stagetest/a.conf" | cut -d' ' -f1)" >"$stage/files.list"
  : >"$stage/hooks.list"
  for hook in 10-ok.sh 20-reads.sh 30-last.sh; do
    printf '%s %s\n' "$(sha256sum "$stage/provision/$hook" | cut -d' ' -f1)" "$hook" >>"$stage/hooks.list"
  done
  printf 'CUSTOM_DIR_FILES=1\nCUSTOM_DIR_HOOKS=10-ok.sh,20-reads.sh,30-last.sh\n' >"$stage/release.txt"
}

# Fails unless the last stage script failed and its output names the thing. Argument: text
expect_stage_failure() {
  [ "$STAGE_STATUS" -ne 0 ] || { echo "the script succeeded, expected a failure naming $1"; return 1; }
  [[ "$STAGE_OUTPUT" == *"$1"* ]] || { printf 'the failure does not name %s: %s\n' "$1" "$STAGE_OUTPUT"; return 1; }
}

check_custom_scripts_failure_paths() {
  local stage="$RUN/tmp/openresus-custom"
  # Good stage: the file is installed (mode 664 -> 644, root), the hooks run in order, also the one that reads stdin.
  new_stage
  run_stage_script 93-custom-files.sh
  [ "$STAGE_STATUS" -eq 0 ] || { echo "93 failed on a good stage: $STAGE_OUTPUT"; return 1; }
  expect_eq "owner and mode of the installed file" "0:0 644" "$(stat -c '%u:%g %a' "$RUN/etc/stagetest/a.conf")"
  run_stage_script 94-custom-hooks.sh OPENRESUS_AP_PASSWORD_B64=c2VjcmV0
  [ "$STAGE_STATUS" -eq 0 ] || { echo "94 failed on a good stage: $STAGE_OUTPUT"; return 1; }
  for number in 10 20 30; do
    [ -e "$RUN/tmp/stage-ran-$number" ] || { echo "the hook $number did not run (a hook that reads its input must not skip the next ones)"; return 1; }
  done
  expect_eq "the secret in the environment of a hook" "" "$(cat "$RUN/tmp/stage-ran-10-secret")"
  # A failing hook stops the run with its name; the later hook does not run.
  new_stage
  printf 'exit 7\n' >"$stage/provision/20-reads.sh"
  printf '%s %s\n' "$(sha256sum "$stage/provision/10-ok.sh" | cut -d' ' -f1)" 10-ok.sh >"$stage/hooks.list"
  printf '%s %s\n%s %s\n' "$(sha256sum "$stage/provision/20-reads.sh" | cut -d' ' -f1)" 20-reads.sh \
    "$(sha256sum "$stage/provision/30-last.sh" | cut -d' ' -f1)" 30-last.sh >>"$stage/hooks.list"
  run_stage_script 94-custom-hooks.sh
  expect_stage_failure 20-reads.sh
  [ ! -e "$RUN/tmp/stage-ran-30" ] || { echo "a hook ran after the failing one"; return 1; }
  # A hook whose hash differs from the list, a hook list that differs from the record, a file whose hash differs
  # and a file count that differs from the record.
  new_stage
  echo "touch /tmp/stage-ran-30 # changed" >"$stage/provision/30-last.sh"
  run_stage_script 94-custom-hooks.sh
  expect_stage_failure 30-last.sh
  new_stage
  printf 'CUSTOM_DIR_FILES=1\nCUSTOM_DIR_HOOKS=10-ok.sh,20-reads.sh\n' >"$stage/release.txt"
  run_stage_script 94-custom-hooks.sh
  expect_stage_failure "the record says 2"
  new_stage
  echo "changed" >"$stage/files/etc/stagetest/a.conf"
  run_stage_script 93-custom-files.sh
  expect_stage_failure etc/stagetest/a.conf
  [ ! -e "$RUN/etc/stagetest/a.conf" ] || { echo "a file with a wrong hash was installed"; return 1; }
  new_stage
  printf 'CUSTOM_DIR_FILES=2\n' >"$stage/release.txt"
  run_stage_script 93-custom-files.sh
  expect_stage_failure "the record says 2"
  rm -rf "$stage" "$RUN/etc/stagetest" "$RUN"/tmp/stage-ran-* "$RUN"/tmp/93-custom-files.sh "$RUN"/tmp/94-custom-hooks.sh
}

# ---- PI-16 ----------------------------------------------------------------------------------------------

check_release_record() {
  local expected actual
  expected="$(expected_custom_lines)"
  actual="$(actual_custom_lines)"
  expect_eq "the CUSTOM_ lines of /etc/openresus-image-release" "$expected" "$actual"
  image_stat /etc/openresus-image-release "0:0 644"
}

# The text between "== Customisations ==" and the next heading of a manifest. Argument: manifest
manifest_customisations() {
  awk '/^== Customisations ==$/ { inside = 1; next } /^== / { inside = 0 } inside && $0 != "" { print }' "$1"
}

check_manifest_record() {
  local image="$1" base manifest expected sums path
  base="${image%.xz}"
  base="${base%.img}"
  manifest="$base.manifest.txt"
  if [ ! -f "$manifest" ]; then
    echo "no manifest next to the image: skipped"
    return 0
  fi
  grep -Fxq "== Customisations ==" "$manifest" || { echo "the manifest has no section '== Customisations =='"; return 1; }
  expected="$(expected_custom_lines)"
  if [ -z "$expected" ]; then
    expect_eq "the Customisations section of the manifest" none "$(manifest_customisations "$manifest")"
    return 0
  fi
  sums=""
  if [ ! -d /input/custom ]; then
    # Without the custom folder the record lines are the reference; the hash lines are checked against the image.
    local section lines
    section="$(manifest_customisations "$manifest")"
    lines="$(printf '%s\n' "$section" | grep '^CUSTOM_' || true)"
    expect_eq "the record lines of the manifest" "$expected" "$lines"
    while IFS= read -r line; do
      case "$line" in
        CUSTOM_*) ;;
        *)
          expect_match "hash line" '^[0-9a-f]{64}  (files|provision)/[^ ]+$' "$line"
          case "$line" in
            *"  files/"*)
              expect_eq "sha256 of ${line#*  files/} in the image" "${line%% *}" "$(sha256sum "$ROOT/${line#*  files/}" | cut -d' ' -f1)"
              ;;
          esac
          ;;
      esac
    done <<<"$section"
    local files_count hooks_value hooks_count=0
    files_count="$(custom_line_value CUSTOM_DIR_FILES)"
    hooks_value="$(custom_line_value CUSTOM_DIR_HOOKS)"
    if [ -n "$hooks_value" ]; then
      hooks_count="$(printf '%s' "$hooks_value" | tr ',' '\n' | grep -c .)"
    fi
    expect_eq "hash lines of the manifest" "$((${files_count:-0} + hooks_count))" \
      "$(printf '%s\n' "$section" | grep -c -v '^CUSTOM_' || true)"
    return 0
  fi
  if [ -d /input/custom ] && [ -f /input/local.env ]; then
    while IFS= read -r path; do
      sums="$sums$(sha256sum "/input/custom/files/$path" | cut -d' ' -f1)  files/$path"$'\n'
    done < <(cd /input/custom/files 2>/dev/null && find . -type f -printf '%P\n' | LC_ALL=C sort)
    while IFS= read -r path; do
      sums="$sums$(sha256sum "/input/custom/provision/$path" | cut -d' ' -f1)  provision/$path"$'\n'
    done < <(cd /input/custom/provision 2>/dev/null && find . -maxdepth 1 -type f -printf '%P\n' | LC_ALL=C sort)
  fi
  local newline=$'\n' want="$expected"
  if [ -n "$sums" ]; then
    want="$want$newline${sums%"$newline"}"
  fi
  expect_eq "the Customisations section of the manifest" "$want" "$(manifest_customisations "$manifest")"
}

# No secret and no content of a custom file in the release file, the manifest or the build log.
# Argument: the image as given
check_no_secrets_recorded() {
  local image="$1" base file secret token=custom-file-content-token-4f9a1c
  base="${image%.xz}"
  base="${base%.img}"
  local -a files=("$ROOT/etc/openresus-image-release")
  [ ! -f "$base.manifest.txt" ] || files+=("$base.manifest.txt")
  [ ! -f "$(dirname "$image")/build.log" ] || files+=("$(dirname "$image")/build.log")
  local -a secrets=()
  if [ -f /input/local.env ]; then
    secrets+=("$(local_env_value AP_PASSWORD)")
  fi
  if [ -f /input/admin-key.pub ]; then
    secrets+=("$(cut -d' ' -f2 /input/admin-key.pub)")
  fi
  for file in "${files[@]}"; do
    for secret in "${secrets[@]}"; do
      [ -z "$secret" ] || ! grep -Fq -- "$secret" "$file" || { echo "$file holds a secret of local.env"; return 1; }
    done
    ! grep -Fq -- "$token" "$file" || { echo "$file holds the content of a custom file"; return 1; }
  done
  note "checked ${#files[@]} files for ${#secrets[@]} secrets: $(printf '%s ' "${files[@]##*/}")"
}

# The build log names every customisation (the same lines as the release file). Argument: the image as given
check_build_log_names_customisations() {
  local log line
  log="$(dirname "$1")/build.log"
  if [ ! -f "$log" ]; then
    echo "no build.log next to the image: skipped"
    return 0
  fi
  while IFS= read -r line; do
    expect_line "$log" "customisation: $line"
  done < <(expected_custom_lines)
}

# ---- PI-17 ----------------------------------------------------------------------------------------------

check_custom_docs() {
  grep -Fxq '## Customising the image' /rpi/README.md || { echo "rpi/README.md has no section '## Customising the image'"; return 1; }
  local key
  for key in TOUCH_CALIBRATION_DEVICE TOUCH_CALIBRATION_MATRIX SOUND_CARD SOUND_MIXER_CONTROL SOUND_MIXER_DB CUSTOM_DIR; do
    grep -Fq "\`$key\`" /rpi/README.md || { echo "rpi/README.md does not describe $key"; return 1; }
    # The example lists the key commented out, directly below a comment line.
    awk -v key="$key" '
      $0 ~ "^# " key "=" { if (previous ~ /^#/) found = 1 }
      { previous = $0 }
      END { exit !found }' /rpi/local.env.example || { echo "rpi/local.env.example has no commented-out $key= line below a comment"; return 1; }
  done
  expect_no_match /rpi/local.env.example '^(TOUCH_CALIBRATION|SOUND_|CUSTOM_DIR)'
  for key in 'amixer' 'defaults.pcm.card' 'http://10.42.0.1' 'QR code scanner' 'Enter' 'hooks run as root' 'sha256'; do
    grep -Fqi -- "$key" /rpi/README.md || { echo "rpi/README.md does not mention '$key'"; return 1; }
  done
  local id
  for id in PI-12 PI-13 PI-14 PI-15 PI-16 PI-17; do
    grep -Fq "| $id" /rpi/TESTING.md || { echo "rpi/TESTING.md has no row for $id"; return 1; }
  done
  grep -Fq 'run-all.sh --custom' /rpi/TESTING.md || { echo "rpi/TESTING.md does not describe run-all.sh --custom"; return 1; }
}

run_custom_checks() {
  check PI-12 "build.sh --check accepts every new key (ids in lower case in the record, no secret printed) and no new key" check_new_keys_accepted
  check PI-12 "build.sh --check refuses a wrong touch device or matrix and names the key" check_touch_keys_refused
  check PI-12 "build.sh --check refuses a wrong sound card, mixer control or dB value and names the key" check_sound_keys_refused
  check PI-12 "build.sh --check refuses an empty optional key, a repeated or unknown key; required keys keep their rules" check_empty_and_unknown_keys_refused
  check PI-12 "build.sh --check refuses a custom folder with a stray entry, a bad hook name, a link or an odd name" check_custom_dir_refused
  check PI-13 "touch calibration: the udev rule is exactly the rule of the build (0644 root), or absent without the keys" check_touch_rule
  check PI-14 "sound output: asound.conf in card id form, volume rule and unit pass the verifiers; all absent without the keys" check_sound_files
  check PI-15 "custom files: same path, root, mode without group/world write bits, new folders 0755, nothing left in /tmp" check_custom_files
  check PI-15 "custom hooks: run once as root in numeric order after the built-in scripts, before the release file, without secrets" check_custom_hooks
  check PI-15 "the scripts 93 and 94 stop on a failing hook (naming it), a hash or a count that differs; a hook that reads stdin does not hide the next" check_custom_scripts_failure_paths
  check PI-16 "the release file records the customisations (and only them); none without customisation" check_release_record
  if [ -n "${IMAGE_INPUT_PATH:-}" ]; then
    check PI-16 "the manifest has the section Customisations (none, or the record lines with the sha256 of every custom file and hook)" check_manifest_record "$IMAGE_INPUT_PATH"
    check PI-16 "build.log names every customisation" check_build_log_names_customisations "$IMAGE_INPUT_PATH"
    check PI-16 "no secret of local.env and no content of a custom file in the release file, the manifest or build.log" check_no_secrets_recorded "$IMAGE_INPUT_PATH"
  fi
  check PI-17 "README section Customising the image, commented-out optional keys in local.env.example, the rows and the --custom run in TESTING.md" check_custom_docs
}
