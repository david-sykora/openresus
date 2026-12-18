#!/usr/bin/env bash
# Runs in the image chroot. Creates the accounts of the appliance (PI-04):
#   root           locked, no keys, not used
#   administrator  uid 1000, SSH key only (from local.env), sudo without a password
#   openresus      system user that runs the server, no login
#   kiosk          system user that runs the kiosk, in the groups of the display, input and sound
# Nothing else may log in: the script checks the result at the end.
set -euo pipefail

passwd --lock root
rm -f /root/.ssh/authorized_keys

for group in adm systemd-journal video render input audio; do
  getent group "$group" >/dev/null || { echo "30-users.sh: group '$group' is missing" >&2; exit 1; }
done

useradd --uid 1000 --user-group --create-home --shell /bin/bash --groups adm,systemd-journal administrator
# "*" is no valid password hash: no password can ever match, but a key login still works.
usermod --password '*' administrator
install -d -m 0700 -o administrator -g administrator /home/administrator/.ssh
printf '%s' "$OPENRESUS_ADMIN_SSH_KEY_B64" | base64 -d >/home/administrator/.ssh/authorized_keys
echo >>/home/administrator/.ssh/authorized_keys
chown administrator:administrator /home/administrator/.ssh/authorized_keys
chmod 0600 /home/administrator/.ssh/authorized_keys

install -m 0440 -o root -g root /tmp/openresus-files/sudoers.d/10-administrator /etc/sudoers.d/10-administrator
visudo -c

useradd --system --user-group --home-dir /var/lib/openresus --no-create-home --shell /usr/sbin/nologin openresus
useradd --system --user-group --home-dir /var/lib/kiosk --create-home --shell /usr/sbin/nologin \
  --groups video,render,input,audio kiosk
chmod 0700 /var/lib/kiosk
usermod --password '*' openresus
usermod --password '*' kiosk

# Check: no account other than administrator has a login shell and a usable password.
if [ "$(id -u administrator)" != "1000" ]; then
  echo "30-users.sh: administrator does not have uid 1000" >&2
  exit 1
fi
bad="$(awk -F: '$2 !~ /^[!*]/ { print $1 }' /etc/shadow | grep -vx administrator || true)"
if [ -n "$bad" ]; then
  echo "30-users.sh: accounts with a usable password: $bad" >&2
  exit 1
fi
