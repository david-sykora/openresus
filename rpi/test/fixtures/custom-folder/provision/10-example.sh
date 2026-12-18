#!/usr/bin/env bash
# Test hook of the custom folder (rpi/test/fixtures/custom-folder): writes a marker file that
# says what the hook could see, so that the static suite can check when and how hooks run (PI-15).
set -euo pipefail

mkdir -p /etc/openresus-custom-test
{
  echo "hook=10-example.sh"
  echo "user=$(id -u)"
  echo "kiosk-unit=$([ -f /etc/systemd/system/kiosk.service ] && echo present || echo missing)"
  echo "release-file=$([ -e /etc/openresus-image-release ] && echo present || echo missing)"
  echo "custom-file=$([ -f /etc/openresus-custom-test/plain.conf ] && echo present || echo missing)"
  echo "secrets=$(env | grep -c -E '^OPENRESUS_(ADMIN_SSH_KEY|AP_)' || true)"
} >>/etc/openresus-custom-test/hook-10
