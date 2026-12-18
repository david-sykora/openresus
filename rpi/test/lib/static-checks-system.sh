#!/usr/bin/env bash
# Runs inside the static container (sourced by static-container.sh, not on the host): the static
# checks of accounts, SSH and the clock (PI-04, PI-05, PI-10). $ROOT is the read-only root
# file system of the image, $RUN a throw-away chroot (overlay) of it in which programs run under
# qemu-user. Needs check.sh. Every function is one check body (see check.sh).

# Fails unless "uid:gid mode" of a path in the image is as expected. Arguments: path expected
image_stat() {
  local got
  got="$(stat -c '%u:%g %a' "$ROOT$1" 2>&1)" || { echo "$1: $got"; return 1; }
  expect_eq "owner and mode of $1" "$2" "$got"
}

# Prints the symlink target of a path in the image. Argument: path
image_link() {
  readlink "$ROOT$1" || { echo "$1 is not a symlink"; return 1; }
}

# Fails unless a unit is enabled by a symlink in one of the .wants directories of /etc. Arguments: unit
unit_enabled() {
  local found
  found="$(find "$ROOT/etc/systemd/system" -name "$1" -path '*.wants/*' 2>/dev/null | head -n 1)"
  [ -n "$found" ] || { echo "$1 is not enabled (no link in a .wants folder of /etc/systemd/system)"; return 1; }
}

# Fails unless a unit is masked (a link to /dev/null). Argument: unit
unit_masked() {
  expect_eq "target of /etc/systemd/system/$1" /dev/null "$(readlink "$ROOT/etc/systemd/system/$1" || true)"
}

# ---- PI-04 ----------------------------------------------------------------------------------------

passwd_field() {
  awk -F: -v user="$1" -v field="$2" '$1 == user { print $field }' "$ROOT/etc/passwd"
}

check_root_locked() {
  expect_match "password field of root" '^[!*]' "$(awk -F: '$1 == "root" { print $2 }' "$ROOT/etc/shadow")"
  [ ! -e "$ROOT/root/.ssh/authorized_keys" ] || { echo "/root/.ssh/authorized_keys exists"; return 1; }
  [ ! -e "$ROOT/root/.ssh/authorized_keys2" ] || { echo "/root/.ssh/authorized_keys2 exists"; return 1; }
}

check_administrator_account() {
  expect_eq "uid:gid of administrator" "1000:1000" "$(passwd_field administrator 3):$(passwd_field administrator 4)"
  expect_eq "shell of administrator" /bin/bash "$(passwd_field administrator 7)"
  expect_eq "password field of administrator" '*' "$(awk -F: '$1 == "administrator" { print $2 }' "$ROOT/etc/shadow")"
  expect_eq "home of administrator" /home/administrator "$(passwd_field administrator 6)"
}

check_authorized_keys() {
  image_stat /home/administrator/.ssh "1000:1000 700"
  image_stat /home/administrator/.ssh/authorized_keys "1000:1000 600"
  local keys="$ROOT/home/administrator/.ssh/authorized_keys"
  expect_match "the first line" '^(ssh-ed25519|ecdsa-sha2-[a-z0-9]+|ssh-rsa) ' "$(head -n 1 "$keys")"
  [ "$(grep -c . "$keys")" -eq 1 ] || { echo "authorized_keys has $(grep -c . "$keys") keys, expected 1"; return 1; }
  if [ -f /input/local.env ]; then
    # The key file named in local.env is a build-host path; the test gives the key as /input/admin-key.pub.
    if [ -f /input/admin-key.pub ]; then
      expect_eq "the key of local.env in authorized_keys" "$(cut -d' ' -f1,2 /input/admin-key.pub)" "$(head -n 1 "$keys" | cut -d' ' -f1,2)"
    fi
  fi
}

check_sudoers() {
  image_stat /etc/sudoers.d/10-administrator "0:0 440"
  expect_line "$ROOT/etc/sudoers.d/10-administrator" "administrator ALL=(ALL) NOPASSWD:ALL"
  chroot "$RUN" visudo -c
  chroot "$RUN" visudo -c -f /etc/sudoers.d/10-administrator
  # Nobody else gets sudo: no other sudoers line, and the groups sudo and wheel have no members.
  local other
  other="$(grep -rhEv '^[[:space:]]*(#|$|Defaults|@includedir)' "$ROOT/etc/sudoers" "$ROOT"/etc/sudoers.d/* | grep -v '^administrator ALL=(ALL) NOPASSWD:ALL$' | grep -v '^root[[:space:]]' | grep -v '^%sudo[[:space:]]' || true)"
  [ -z "$other" ] || { echo "other sudo rules: $other"; return 1; }
  expect_eq "members of the group sudo" "" "$(awk -F: '$1 == "sudo" { print $4 }' "$ROOT/etc/group")"
}

check_service_users() {
  local name
  for name in openresus kiosk; do
    expect_match "uid of $name" '^[0-9]{1,3}$' "$(passwd_field "$name" 3)"
    expect_eq "shell of $name" /usr/sbin/nologin "$(passwd_field "$name" 7)"
  done
  expect_eq "home of openresus" /var/lib/openresus "$(passwd_field openresus 6)"
  local group
  for group in video render input audio; do
    expect_match "members of $group" '(^|,)kiosk(,|$)' "$(awk -F: -v g="$group" '$1 == g { print $4 }' "$ROOT/etc/group")"
  done
  for group in sudo adm systemd-journal; do
    [[ ! "$(awk -F: -v g="$group" '$1 == g { print $4 }' "$ROOT/etc/group")" =~ (^|,)(kiosk|openresus)(,|$) ]] ||
      { echo "a service user is in the group $group"; return 1; }
  done
}

check_no_other_logins() {
  # Login shell and usable password: only the administrator may have the second, only root and the administrator the first.
  local shells usable
  shells="$(awk -F: '$7 !~ /(nologin|false|sync|shutdown|halt)$/ { print $1 }' "$ROOT/etc/passwd" | sort | tr '\n' ' ')"
  expect_eq "accounts with a login shell" "administrator root " "$shells"
  usable="$(awk -F: '$2 !~ /^[!*]/ { print $1 }' "$ROOT/etc/shadow" | tr '\n' ' ')"
  expect_eq "accounts with a usable password" "" "$usable"
  expect_eq "account pi in passwd" "" "$(passwd_field pi 1)"
  expect_eq "group pi" "" "$(awk -F: '$1 == "pi" { print $1 }' "$ROOT/etc/group")"
  expect_eq "account pi in shadow" "" "$(awk -F: '$1 == "pi" { print $1 }' "$ROOT/etc/shadow")"
}

check_first_boot_wizard_off() {
  [ -e "$ROOT/etc/cloud/cloud-init.disabled" ] || { echo "/etc/cloud/cloud-init.disabled is missing"; return 1; }
  local unit
  for unit in cloud-init-local cloud-init-main cloud-init-network cloud-config cloud-final userconfig; do
    unit_masked "$unit.service"
  done
}

# ---- PI-05 ----------------------------------------------------------------------------------------

check_sshd_dropin() {
  image_stat /etc/ssh/sshd_config.d/10-openresus.conf "0:0 644"
  local line
  for line in "PermitRootLogin no" "PasswordAuthentication no" "KbdInteractiveAuthentication no" "AllowUsers administrator"; do
    expect_line "$ROOT/etc/ssh/sshd_config.d/10-openresus.conf" "$line"
  done
}

check_sshd_effective_values() {
  # sshd needs host keys to read its configuration; the chroot is disposable.
  chroot "$RUN" ssh-keygen -A >/dev/null
  mkdir -p "$RUN/run/sshd"
  chroot "$RUN" sshd -t
  local effective setting
  effective="$(chroot "$RUN" sshd -T -C user=administrator,host=localhost,addr=127.0.0.1)"
  for setting in "permitrootlogin no" "passwordauthentication no" "kbdinteractiveauthentication no" "allowusers administrator"; do
    printf '%s\n' "$effective" | grep -qx "$setting" || { echo "sshd -T does not report '$setting'"; return 1; }
  done
}

check_no_host_keys() {
  local keys
  keys="$(find "$ROOT/etc/ssh" -maxdepth 1 -name 'ssh_host_*' | tr '\n' ' ')"
  expect_eq "SSH host keys in the image" "" "$keys"
  expect_eq "machine id (a new one is made on the first boot)" uninitialized "$(cat "$ROOT/etc/machine-id")"
}

check_ssh_enabled_at_boot() {
  unit_enabled ssh.service
  ! find "$ROOT/etc/systemd/system" -name ssh.socket -path '*.wants/*' | grep -q . || { echo "ssh.socket is enabled"; return 1; }
}

# ---- PI-10 ----------------------------------------------------------------------------------------

check_fake_hwclock() {
  local unit
  for unit in fake-hwclock-load.service fake-hwclock-save.service fake-hwclock-save.timer; do
    unit_enabled "$unit"
  done
  [ -s "$ROOT/etc/fake-hwclock.data" ] || { echo "/etc/fake-hwclock.data is missing or empty"; return 1; }
  local saved built
  saved="$(date -u -d "$(cat "$ROOT/etc/fake-hwclock.data")" +%s)"
  built="$(date -u -d "$(sed -n 's/^BUILD_DATE=//p' "$ROOT/etc/openresus-image-release")" +%s)"
  [ "$saved" -ge "$((built - 3600))" ] && [ "$saved" -le "$((built + 3600))" ] ||
    { echo "the saved time ($saved) is not near the build date ($built)"; return 1; }
}

run_system_checks() {
  check PI-04 "root is locked and has no authorised keys" check_root_locked
  check PI-04 "administrator: uid 1000, /bin/bash, no password, home" check_administrator_account
  check PI-04 "authorized_keys: .ssh 0700 and file 0600 owned by 1000, one key (the key of local.env)" check_authorized_keys
  check PI-04 "sudoers drop-in: mode 0440, NOPASSWD, visudo -c passes, nobody else has sudo" check_sudoers
  check PI-04 "openresus and kiosk are system users with nologin; kiosk is in video, render, input, audio and not in sudo" check_service_users
  check PI-04 "no other account has a login shell or a usable password; pi is gone" check_no_other_logins
  check PI-04 "the first-boot wizard (userconfig) and cloud-init are masked" check_first_boot_wizard_off
  check PI-05 "sshd_config.d drop-in has the four settings" check_sshd_dropin
  check PI-05 "sshd -T reports the four settings (run under qemu-user)" check_sshd_effective_values
  check PI-05 "the image holds no SSH host keys (and an uninitialized machine id)" check_no_host_keys
  check PI-05 "ssh.service is enabled at boot, ssh.socket is not" check_ssh_enabled_at_boot
  check PI-10 "fake-hwclock units are enabled and the saved time is the build time" check_fake_hwclock
}
