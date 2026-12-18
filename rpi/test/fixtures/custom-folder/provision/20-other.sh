#!/usr/bin/env bash
# Second test hook of the custom folder (rpi/test/fixtures/custom-folder): records that the first
# hook had already run, so that the static suite can check the numeric order of the hooks (PI-15).
set -euo pipefail

{
  echo "hook=20-other.sh"
  echo "first-hook-done=$([ -f /etc/openresus-custom-test/hook-10 ] && echo yes || echo no)"
} >>/etc/openresus-custom-test/hook-20
