#!/usr/bin/env bash
# Runs in the image chroot. Installs the OpenResus production build (server bundle, migrations, web
# build and licence files, made by rpi/lib/app-build.sh from the pinned commit) to /opt/openresus/<version>/ with the
# symlink /opt/openresus/current, owned by root and not writable by the service users (PI-03).
# <version> is the OpenResus version, without the image revision. The layout is the one the server
# expects: the bundle looks for migrations two folders above its own file.
set -euo pipefail

app_version="${OPENRESUS_IMAGE_VERSION%-r*}"
target="/opt/openresus/$app_version"

install -d -m 0755 -o root -g root /opt/openresus
rm -rf "$target"
install -d -m 0755 "$target"
cp -a /tmp/openresus-app/server /tmp/openresus-app/migrations /tmp/openresus-app/web "$target/"
cp -a /tmp/openresus-app/LICENSE /tmp/openresus-app/OFL.txt /tmp/openresus-app/THIRD-PARTY-NOTICES.txt "$target/"
chown -R root:root /opt/openresus
chmod -R go-w /opt/openresus
chmod -R a+rX /opt/openresus
ln -sfn "$app_version" /opt/openresus/current

# Smoke test under emulation: start the bundle with a temporary database and ask it for its health.
test_dir="$(mktemp -d)"
HOST=127.0.0.1 PORT=18080 OPENRESUS_DB_PATH="$test_dir/test.sqlite" PUBLIC_ORIGIN=http://localhost \
  WEB_ROOT=/opt/openresus/current/web \
  /usr/local/bin/node /opt/openresus/current/server/bin/main.mjs >"$test_dir/server.log" 2>&1 &
server_pid=$!
healthy=false
for _ in $(seq 1 90); do
  if curl --fail --silent --max-time 2 --output /dev/null http://127.0.0.1:18080/api/health; then
    healthy=true
    break
  fi
  sleep 1
done
kill "$server_pid" 2>/dev/null || true
wait "$server_pid" 2>/dev/null || true
if ! $healthy; then
  echo "60-app.sh: the bundle did not answer /api/health under emulation; its log:" >&2
  cat "$test_dir/server.log" >&2
  exit 1
fi
rm -rf "$test_dir"

# The web root must be in place.
[ -f /opt/openresus/current/web/index.html ] || { echo "60-app.sh: web/index.html is missing" >&2; exit 1; }
