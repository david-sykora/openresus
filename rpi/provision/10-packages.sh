#!/usr/bin/env bash
# Runs in the image chroot. Checks that the base is Raspberry Pi OS (Debian 13, "trixie", arm64) and
# installs the packages the appliance needs on top of it: the kiosk compositor (cage), the browser
# (chromium) and its sandbox, one font family with the fontconfig tools, the graphics drivers that
# the compositor needs and fake-hwclock (PI-08, PI-10). The chromium and cage packages come from the
# OS repositories; their versions are recorded in the manifest (dpkg -l), not pinned.
set -euo pipefail

# shellcheck source=/dev/null
. /etc/os-release
if [ "${VERSION_CODENAME:-}" != "trixie" ]; then
  echo "10-packages.sh: the base image is '${VERSION_CODENAME:-unknown}', expected trixie" >&2
  exit 1
fi
if [ "$(dpkg --print-architecture)" != "arm64" ]; then
  echo "10-packages.sh: the base image is not arm64" >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install --yes --no-install-recommends \
  cage chromium chromium-sandbox fontconfig fonts-liberation libegl-mesa0 libgl1-mesa-dri fake-hwclock
apt-get clean

for program in /usr/bin/cage /usr/bin/chromium /usr/bin/fc-match; do
  [ -x "$program" ] || { echo "10-packages.sh: $program was not installed" >&2; exit 1; }
done
