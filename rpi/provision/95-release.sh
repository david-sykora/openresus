#!/usr/bin/env bash
# Runs in the image chroot, last. Writes /etc/openresus-image-release with the version, the commit,
# the build date and the pins (PI-09) and, only when the image was customised, one line per
# customisation (PI-16), saves the clock for fake-hwclock, removes everything that
# must not be in a flashed image (SSH host keys, the machine id, temporary files) and writes the
# package list for the manifest to /tmp/openresus-packages.txt (the Packer template downloads it).
set -euo pipefail

{
  echo "# OpenResus Raspberry Pi 4 appliance image"
  echo "IMAGE_VERSION=$OPENRESUS_IMAGE_VERSION"
  echo "GIT_COMMIT=$OPENRESUS_GIT_COMMIT"
  echo "BUILD_DATE=$OPENRESUS_BUILD_DATE"
  grep -Ev '^(#|$)' /tmp/openresus-pins.txt
  # The record of the customisations (empty when there is none): option values and counts, no secret.
  cat /tmp/openresus-custom/release.txt
} >/etc/openresus-image-release
chmod 0644 /etc/openresus-image-release

# The build chroot has a name server in /etc/resolv.conf (for apt); the appliance is offline and
# must ship none, or the hotspot's DNS server would ask it once the wired port has an uplink.
: >/etc/resolv.conf
if grep -q '^nameserver' /etc/resolv.conf; then
  echo "95-release.sh: /etc/resolv.conf still names a name server" >&2
  exit 1
fi

# The first boot restores this time (the build time) instead of starting in the past.
fake-hwclock save

# The SSH host keys are generated on the first boot; the machine id is set on the first boot too
# (the base image holds the word "uninitialized", which systemd treats as a first boot).
rm -f /etc/ssh/ssh_host_*
printf 'uninitialized\n' >/etc/machine-id
chmod 0444 /etc/machine-id

apt-get clean
rm -f /root/.bash_history /home/administrator/.bash_history
rm -rf /tmp/openresus-files /tmp/openresus-app /tmp/openresus-node.tar.xz /tmp/openresus-pins.txt /tmp/openresus-custom

df -h / | tail -1
dpkg -l >/tmp/openresus-packages.txt
