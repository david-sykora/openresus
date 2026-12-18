#!/usr/bin/env bash
# Runs in the image chroot. Enables SSH at boot and restricts it to the administrator with a key
# (PI-05). The image holds no SSH host keys; the base image generates them on the first boot.
set -euo pipefail

install -m 0644 -o root -g root /tmp/openresus-files/ssh/10-openresus.conf /etc/ssh/sshd_config.d/10-openresus.conf

# Start the daemon directly at boot (not through socket activation).
systemctl disable ssh.socket
systemctl enable ssh.service

# Check the configuration with temporary host keys, which are removed again.
ssh-keygen -A
install -d -m 0755 /run/sshd
sshd -t
effective="$(sshd -T -C user=administrator,host=localhost,addr=127.0.0.1)"
for setting in "permitrootlogin no" "passwordauthentication no" "kbdinteractiveauthentication no" "allowusers administrator"; do
  echo "$effective" | grep -qx "$setting" || { echo "40-ssh.sh: sshd does not report '$setting'" >&2; exit 1; }
done
rm -f /etc/ssh/ssh_host_*
