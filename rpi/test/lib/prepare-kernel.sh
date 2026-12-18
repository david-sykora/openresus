#!/usr/bin/env bash
# Runs inside the tools container, with network access (not on the host): downloads the pinned
# Debian arm64 kernel package and the static busybox package, checks their sha256, and makes the
# files the boot test needs in the cache directory: vmlinuz, the modules folder with its
# index (made by depmod), and the initrd. The initrd holds the static busybox, the drivers that
# mount the root file system and the network port, and rpi/test/lib/initrd-init.sh as /init.
# Arguments: cache-dir kernel-url kernel-sha256 kernel-version busybox-url busybox-sha256
set -euo pipefail

cache="$1" kernel_url="$2" kernel_sha="$3" kernel_version="$4" busybox_url="$5" busybox_sha="$6"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Downloads one file and checks its hash; a cached file with the right hash is kept.
# Arguments: url sha256 destination
fetch() {
  if [ -f "$3" ] && [ "$(sha256sum "$3" | cut -d' ' -f1)" = "$2" ]; then
    return 0
  fi
  rm -f "$3.part"
  curl --fail --location --silent --show-error --retry 3 --output "$3.part" "$1"
  actual="$(sha256sum "$3.part" | cut -d' ' -f1)"
  if [ "$actual" != "$2" ]; then
    rm -f "$3.part"
    echo "prepare-kernel.sh: sha256 mismatch for $1 (expected $2, got $actual)" >&2
    exit 1
  fi
  mv "$3.part" "$3"
}

mkdir -p "$cache"
fetch "$kernel_url" "$kernel_sha" "$cache/kernel.deb"
fetch "$busybox_url" "$busybox_sha" "$cache/busybox.deb"

# The result is valid while the inputs and this script are the same.
stamp="$(cat "$cache/kernel.deb" "$cache/busybox.deb" "$here/initrd-init.sh" "${BASH_SOURCE[0]}" | sha256sum | cut -d' ' -f1)"
if [ "$(cat "$cache/kernel.stamp" 2>/dev/null)" = "$stamp" ] && [ -f "$cache/vmlinuz" ] && [ -f "$cache/initrd.img" ]; then
  echo "kernel and initrd are up to date ($stamp)"
  exit 0
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
rm -rf "$cache/modules" "$cache/vmlinuz" "$cache/initrd.img" "$cache/kernel.stamp"

# Kernel image and modules (the package is usr-merged: modules are in usr/lib/modules).
dpkg-deb --extract "$cache/kernel.deb" "$work/kernel"
cp "$work/kernel/boot/vmlinuz-$kernel_version" "$cache/vmlinuz"
mkdir -p "$cache/modules"
cp -a "$work/kernel/usr/lib/modules/$kernel_version" "$cache/modules/"
# The package ships no module index; make it (depmod reads other architectures too).
ln -s usr/lib "$work/kernel/lib"
depmod --basedir "$work/kernel" "$kernel_version"
cp "$work/kernel/usr/lib/modules/$kernel_version"/modules.* "$cache/modules/$kernel_version/"

# The initrd: busybox, the drivers (decompressed, in load order) and /init.
mkdir -p "$work/initrd"/{bin,dev,proc,sys,newroot,modules}
dpkg-deb --fsys-tarfile "$cache/busybox.deb" | tar --extract --directory "$work/initrd" --strip-components=3 ./usr/bin/busybox
mv "$work/initrd/busybox" "$work/initrd/bin/busybox"
number=0
for module in virtio_blk virtio_net ext4; do
  while read -r _ path; do
    name="$(basename "$path" .ko.xz)"
    set -- "$work/initrd/modules/"*"-$name.ko"
    if [ ! -e "$1" ]; then
      number=$((number + 1))
      xz --decompress --stdout "$path" >"$work/initrd/modules/$(printf '%02d' "$number")-$name.ko"
    fi
  done < <(modprobe --dirname "$work/kernel" --set-version "$kernel_version" --show-depends "$module")
done
install -m 0755 "$here/initrd-init.sh" "$work/initrd/init"
(
  cd "$work/initrd"
  find . -exec touch -h -d @0 {} +
  find . | LC_ALL=C sort | cpio --quiet --create --format=newc --owner=0:0 --reproducible | gzip -n -9
) >"$cache/initrd.img"
printf '%s\n' "$stamp" >"$cache/kernel.stamp"
ls -l "$cache/vmlinuz" "$cache/initrd.img"
find "$work/initrd/modules" -type f -printf '%f '
echo
