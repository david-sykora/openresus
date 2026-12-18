#!/bin/busybox sh
# The /init of the initrd of the boot test. It runs under the static busybox of the initrd,
# not on the host. It loads the block and network drivers of the Debian kernel (they are modules
# there), mounts the root file system named by root=, gives the network port an address when the
# kernel command line holds openresus.test.ip= (and openresus.test.gw=), and starts the init of the
# image. The address is test scaffolding outside the image: the image configures no wired port, and
# the test needs one for its SSH and HTTP port forwards.
/bin/busybox --install -s /bin
export PATH=/bin
mount -t proc proc /proc
mount -t sysfs sysfs /sys
mount -t devtmpfs devtmpfs /dev

# Value of a kernel command line parameter: param name
param() {
  read -r cmdline </proc/cmdline
  for word in $cmdline; do
    case "$word" in
      "$1="*)
        echo "${word#*=}"
        return 0
        ;;
    esac
  done
  return 0
}

for module in /modules/*.ko; do
  insmod "$module" || echo "initrd: loading $module failed"
done

root="$(param root)"
waited=0
while [ ! -b "$root" ] && [ "$waited" -lt 120 ]; do
  sleep 1
  waited=$((waited + 1))
done
mount -t ext4 -o ro "$root" /newroot || {
  echo "initrd: cannot mount the root file system $root"
  exec sh
}

address="$(param openresus.test.ip)"
gateway="$(param openresus.test.gw)"
if [ -n "$address" ]; then
  ip link set lo up
  ip link set eth0 up
  ip addr add "$address" dev eth0
  if [ -n "$gateway" ]; then
    ip route add default via "$gateway"
  fi
fi

umount /proc
umount /sys
mount --move /dev /newroot/dev
exec switch_root /newroot /sbin/init
