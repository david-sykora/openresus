#!/usr/bin/env bash
# Runs inside the boot container (sourced by boot-container.sh, not on the host): starts QEMU with
# the overlay, talks to the guest over SSH and to QEMU over QMP, and waits for conditions. Needs $work, $SSH_PORT, $HTTP_PORT, $TEST_KEY (private key file), $KERNEL_VERSION and
# the variables set by boot-container.sh. The waits poll with a timeout; the guest is emulated and
# its speed varies, so a fixed delay would be wrong.

work="${work:?boot-container.sh sets work}"
QMP_SOCKET=/run/qmp.sock
GUEST_ADDRESS=10.0.2.15
GUEST_GATEWAY=10.0.2.2
QEMU_PID=

# Starts the virtual machine in the background.
start_qemu() {
  local cmdline word kept=""
  for word in $CMDLINE_FROM_IMAGE; do
    case "$word" in
      console=* | root=* | rootfstype=* | init=* | quiet | splash | resize) ;;
      *) kept="$kept $word" ;;
    esac
  done
  cmdline="console=ttyAMA0 root=/dev/vda2 rootfstype=ext4${kept} net.ifnames=0"
  cmdline="$cmdline modules-load=mac80211_hwsim mac80211_hwsim.radios=2"
  cmdline="$cmdline openresus.test.ip=$GUEST_ADDRESS/24 openresus.test.gw=$GUEST_GATEWAY"
  printf '%s\n' "$cmdline" >"$work/cmdline.txt"
  rm -f "$QMP_SOCKET"
  # -cpu max with pauth-impdef: the same CPU model, without the slow architectural pointer checks.
  # Guest clock: a fixed date in the past, as on a Pi 4 without a battery-backed clock.
  qemu-system-aarch64 \
    -machine virt -cpu max,pauth-impdef=on -smp "$SMP" -m "$MEMORY" -accel tcg,thread=multi \
    -kernel /kernel/vmlinuz -initrd /kernel/initrd.img -append "$cmdline" \
    -drive "if=none,id=disk0,file=$work/overlay.qcow2,format=qcow2,cache=unsafe" \
    -device virtio-blk-pci,drive=disk0 \
    -netdev "user,id=net0,hostfwd=tcp:127.0.0.1:$SSH_PORT-:22,hostfwd=tcp:127.0.0.1:$HTTP_PORT-:80" \
    -device virtio-net-pci,netdev=net0,romfile= \
    -device virtio-gpu-pci -device qemu-xhci -device usb-kbd -device usb-tablet \
    -rtc base=2020-01-01T00:00:00,clock=vm \
    -display none -monitor none -serial "file:$work/serial.log" \
    -qmp "unix:$QMP_SOCKET,server=on,wait=off" \
    >"$work/qemu.log" 2>&1 &
  QEMU_PID=$!
}

# True while the virtual machine process exists.
qemu_alive() {
  [ -n "$QEMU_PID" ] && kill -0 "$QEMU_PID" 2>/dev/null
}

# Sends one QMP command and prints the reply line. Argument: JSON of the command
qmp() {
  { printf '{"execute":"qmp_capabilities"}\n%s\n' "$1"; sleep 2; } |
    socat -t 3 - "UNIX-CONNECT:$QMP_SOCKET" | tail -n 1
}

# Saves a screenshot of the guest display as a PNG. Argument: file
screendump() {
  local reply
  reply="$(qmp "{\"execute\":\"screendump\",\"arguments\":{\"filename\":\"$1\",\"format\":\"png\"}}")"
  case "$reply" in *'"return"'*) ;; *) echo "screendump failed: $reply" >&2; return 1 ;; esac
}

# Runs a shell command line in the guest as the administrator, over the forwarded SSH port; the
# argument is parsed by the shell of the guest (pipes, redirections, quotes). Argument: command line
gsh() {
  ssh -i "$TEST_KEY" -p "$SSH_PORT" -o BatchMode=yes -o StrictHostKeyChecking=no \
    -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -o ConnectTimeout=20 \
    -o ServerAliveInterval=10 -o ServerAliveCountMax=30 \
    administrator@127.0.0.1 "$1"
}

# Runs a program in the guest as the administrator; every argument arrives as one word. Arguments:
# program and its arguments
g() {
  gsh "$(printf '%q ' "$@")"
}

# Runs a command in the guest as root (sudo without a password). Arguments: command...
gsudo() {
  g sudo -n "$@"
}

# Polls a command until it succeeds or the time is up. The deadline is on the wall clock.
# Arguments: seconds interval command...
wait_until() {
  local seconds="$1" interval="$2" deadline
  shift 2
  deadline=$((SECONDS + seconds))
  while [ "$SECONDS" -lt "$deadline" ]; do
    if "$@" >/dev/null 2>&1; then
      return 0
    fi
    qemu_alive || { echo "the virtual machine has stopped" >&2; return 1; }
    sleep "$interval"
  done
  return 1
}

# True when the guest answers an SSH command.
guest_ssh_ready() {
  g true
}

# The last lines of the guest console, for the failure message of a timeout.
serial_tail() {
  tail -n "${1:-25}" "$work/serial.log" 2>/dev/null | tr -d '\r' || true
}
