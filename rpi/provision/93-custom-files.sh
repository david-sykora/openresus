#!/usr/bin/env bash
# Runs in the image chroot. Copies the files of the custom folder (CUSTOM_DIR in local.env, staged by
# build.sh in /tmp/openresus-custom/files) over the image root (PI-15): the same path under
# /, owner root, the mode of the source file without group or world write bits, missing folders
# created 0755 (existing folders are not changed). The modes and hashes come from the list that
# build.sh wrote (files.list); a file whose hash differs, or a count that differs from the record, stops
# the build. Only file names are logged, never content. It does nothing when there are no custom files.
set -euo pipefail

stage=/tmp/openresus-custom
list="$stage/files.list"
count=0

if [ -s "$list" ]; then
  while read -r mode hash path <&3; do
    source_file="$stage/files/$path"
    target="/$path"
    [ -f "$source_file" ] || { echo "93-custom-files.sh: $path was not uploaded" >&2; exit 1; }
    [ "$(sha256sum "$source_file" | cut -d' ' -f1)" = "$hash" ] || { echo "93-custom-files.sh: $path differs from the staged copy (sha256)" >&2; exit 1; }
    [[ "$mode" =~ ^[0-7]{3,4}$ ]] || { echo "93-custom-files.sh: the mode of $path is not an octal number" >&2; exit 1; }
    install_mode="$(printf '%o' "$((8#$mode & ~8#022))")"
    # Folders on the way are created (0755) only when they are missing, so that /etc or /root keep their modes.
    folder="$(dirname "$target")"
    if [ ! -d "$folder" ]; then
      install -d -m 0755 -o root -g root "$folder"
    fi
    install -m "$install_mode" -o root -g root "$source_file" "$target"
    echo "93-custom-files.sh: installed $target (mode $install_mode)"
    count=$((count + 1))
  done 3<"$list"
fi

expected=0
if [ -s "$stage/release.txt" ]; then
  expected="$(sed -n 's/^CUSTOM_DIR_FILES=//p' "$stage/release.txt")"
  expected="${expected:-0}"
fi
[ "$count" -eq "$expected" ] || { echo "93-custom-files.sh: installed $count files, the record says $expected" >&2; exit 1; }
