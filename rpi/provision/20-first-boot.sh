#!/usr/bin/env bash
# Runs in the image chroot. Turns off everything in the base image that creates a user or asks a
# question on the first boot (PI-04): cloud-init (it would create the default user "pi" with
# sudo), the user wizard on the console (userconfig.service) and the placeholder account "pi". The image also makes no calls to
# the internet on its own: the daily package timers are off.
set -euo pipefail

# cloud-init does nothing when this file exists (the generator does not enable its units).
touch /etc/cloud/cloud-init.disabled
for unit in cloud-init-local cloud-init-main cloud-init-network cloud-config cloud-final; do
  systemctl mask "${unit}.service"
done

# The base image holds a placeholder account "pi" (uid 1000, no login shell) that the wizard
# renames; remove it with its group and home, so that uid 1000 is free for the administrator.
if getent passwd pi >/dev/null; then
  userdel --remove pi
fi
if getent passwd pi >/dev/null || getent group pi >/dev/null; then
  echo "20-first-boot.sh: the account or group 'pi' still exists" >&2
  exit 1
fi

# The wizard that asks for a new user name and password on the first boot.
systemctl disable userconfig.service
systemctl mask userconfig.service

systemctl disable apt-daily.timer apt-daily-upgrade.timer
