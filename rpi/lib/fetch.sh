#!/usr/bin/env bash
# Runs inside the app build container (not on the host): downloads one file and checks its sha256
# (PI-02). A file that is already in the cache with the right hash is kept; a download whose hash
# differs is deleted and stops the build. Arguments: url sha256 destination-file
set -euo pipefail

url="$1"
expected="$2"
destination="$3"

if [ -f "$destination" ] && [ "$(sha256sum "$destination" | cut -d' ' -f1)" = "$expected" ]; then
  echo "cached, sha256 ok: $destination"
  exit 0
fi

partial="${destination}.part"
rm -f "$partial"
echo "downloading $url"
curl --fail --location --silent --show-error --retry 3 --output "$partial" "$url"
actual="$(sha256sum "$partial" | cut -d' ' -f1)"
if [ "$actual" != "$expected" ]; then
  rm -f "$partial"
  echo "fetch.sh: sha256 mismatch for $url" >&2
  echo "fetch.sh:   expected $expected" >&2
  echo "fetch.sh:   got      $actual" >&2
  exit 1
fi
mv "$partial" "$destination"
echo "downloaded, sha256 ok: $destination"
