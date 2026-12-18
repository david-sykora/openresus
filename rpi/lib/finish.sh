#!/usr/bin/env bash
# Runs inside the app build container (not on the host): turns the raw image of Packer into the
# three outputs of PI-09: openresus-rpi4-<version>.img.xz, its .sha256 and the manifest with every
# pin, the git commit, the customisations (PI-16: the record lines, and the hash of every custom
# file and hook) and the package list (`dpkg -l`) of the image.
# Arguments: version raw-image package-list pins-file output-directory commit custom-stage-directory
set -euo pipefail

version="$1"
raw_image="$2"
package_list="$3"
pins_file="$4"
output="$5"
commit="$6"
custom="$7"

name="openresus-rpi4-${version}"
rm -f "$output/$name.img.xz" "$output/$name.img.xz.sha256" "$output/$name.manifest.txt"

raw_bytes="$(stat -c %s "$raw_image")"
echo "compressing $raw_bytes bytes with xz"
xz --threads=0 -6 --stdout "$raw_image" >"$output/$name.img.xz"

(cd "$output" && sha256sum "$name.img.xz" >"$name.img.xz.sha256")
xz_sha="$(cut -d' ' -f1 "$output/$name.img.xz.sha256")"
xz_bytes="$(stat -c %s "$output/$name.img.xz")"

{
  echo "OpenResus Raspberry Pi 4 image manifest"
  echo "version: $version"
  echo "git commit: $commit"
  echo "image: $name.img.xz ($xz_bytes bytes, sha256 $xz_sha)"
  echo "raw image: $raw_bytes bytes"
  echo
  echo "== pins (rpi/versions.env) =="
  grep -Ev '^(#|$)' "$pins_file"
  echo
  echo "== Customisations =="
  if [ -s "$custom/release.txt" ]; then
    cat "$custom/release.txt"
    awk '{ printf "%s  files/%s\n", $2, $3 }' "$custom/files.list"
    awk '{ printf "%s  provision/%s\n", $1, $2 }' "$custom/hooks.list"
  else
    echo "none"
  fi
  echo
  echo "== packages in the image (dpkg -l) =="
  cat "$package_list"
} >"$output/$name.manifest.txt"
ls -l "$output/$name".*
