#!/usr/bin/env bash
# Runs in the image chroot. Runs the hooks of the custom folder (provision/NN-*.sh, staged by build.sh
# in /tmp/openresus-custom/provision) once each as root, in numeric order, after the built-in scripts
# up to 90-kiosk.sh and before 95-release.sh (PI-15). A failing hook stops the build with
# its name. A hook gets a clean environment (PATH, HOME, LC_ALL and OPENRESUS_IMAGE_VERSION only), so
# none of the secrets of local.env that the scripts of the build hold in their environment reach it;
# its output goes to the build log like the output of every script. It does nothing
# when there are no hooks.
set -euo pipefail

stage=/tmp/openresus-custom
list="$stage/hooks.list"
count=0

if [ -s "$list" ]; then
  # The list is read on descriptor 3 and a hook gets no standard input, so that a hook that reads
  # its input cannot swallow the lines of the later hooks.
  while read -r hash name <&3; do
    hook="$stage/provision/$name"
    [ -f "$hook" ] || { echo "94-custom-hooks.sh: the hook $name was not uploaded" >&2; exit 1; }
    [ "$(sha256sum "$hook" | cut -d' ' -f1)" = "$hash" ] || { echo "94-custom-hooks.sh: the hook $name differs from the staged copy (sha256)" >&2; exit 1; }
    echo "94-custom-hooks.sh: running the hook $name"
    status=0
    (cd / && env -i PATH="$PATH" HOME=/root LC_ALL=C OPENRESUS_IMAGE_VERSION="$OPENRESUS_IMAGE_VERSION" bash "$hook" </dev/null) || status=$?
    if [ "$status" -ne 0 ]; then
      echo "94-custom-hooks.sh: the hook $name failed (exit status $status)" >&2
      exit 1
    fi
    count=$((count + 1))
  done 3<"$list"
fi

expected=0
if [ -s "$stage/release.txt" ]; then
  expected="$(sed -n 's/^CUSTOM_DIR_HOOKS=//p' "$stage/release.txt" | tr ',' '\n' | grep -c . || true)"
fi
[ "$count" -eq "$expected" ] || { echo "94-custom-hooks.sh: ran $count hooks, the record says $expected" >&2; exit 1; }
