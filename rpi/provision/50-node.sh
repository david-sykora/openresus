#!/usr/bin/env bash
# Runs in the image chroot. Installs the pinned Node.js tarball (linux-arm64) to
# /opt/node/<version>/, owned by root, and links /usr/local/bin/node to it (PI-03). Only the
# interpreter and the licence files are kept; the server needs no npm.
set -euo pipefail

version="$OPENRESUS_NODE_VERSION"
target="/opt/node/$version"

install -d -m 0755 -o root -g root /opt /opt/node
rm -rf "$target"
install -d -m 0755 "$target"
tar --extract --xz --file /tmp/openresus-node.tar.xz --directory "$target" --strip-components=1 \
  --exclude='*/lib' --exclude='*/include' --exclude='*/share' --exclude='*/CHANGELOG.md'
# npm, npx and corepack are links into the excluded lib/ folder.
rm -f "$target/bin/npm" "$target/bin/npx" "$target/bin/corepack"
chown -R root:root "$target"
chmod -R go-w "$target"
ln -sfn "$target/bin/node" /usr/local/bin/node

actual="$(/usr/local/bin/node --version)"
if [ "$actual" != "v$version" ]; then
  echo "50-node.sh: node reports $actual, expected v$version" >&2
  exit 1
fi
