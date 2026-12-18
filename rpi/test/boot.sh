#!/usr/bin/env bash
# Boot test of a built Raspberry Pi image under emulation. It starts
# qemu-system-aarch64 (machine "virt", TCG, no KVM needed) with a generic Debian arm64 kernel (pinned
# in rpi/test/versions.env) over a disposable qcow2 overlay of the image: the overlay gets the
# modules of that kernel and a test SSH key, nothing else; the input image is only the read-only
# backing file and is never changed (its sha256 is compared before and after). mac80211_hwsim
# provides two radios: the first is the access point of the image, the second joins it from a
# network namespace in the guest. Then it checks SSH and sudo, the server and the web app, the kiosk
# (with a screenshot from QMP), the access point, the firewall and a reboot, and prints one line per
# check that starts with the requirement ID of rpi/TESTING.md (PI-xx). QEMU and its tools run
# in a container pinned by digest. Needs Docker and privileged containers (loop devices); the guest is
# a full emulation, so it needs no binfmt registration. About 7 minutes on a 32-core host.
#
# Usage: rpi/test/boot.sh [--local-env FILE] [--admin-key FILE] [--timeout SECONDS] [--cpus N]
#                         [--memory MB] [--keep-work] IMAGE.img[.xz]
#   --local-env FILE   the local.env the image was built with: its SSID and password are used by the
#                      simulated tablet (without it they are read from the keyfile in the guest)
#   --admin-key FILE   the PRIVATE key of local.env's public key: a login with it is checked too
#   --timeout SECONDS  the limit for the whole boot test (the container is stopped after it) and for any
#                      single wait in it (default 1800; a healthy run needs about 7 minutes)
#   --cpus N           virtual CPUs (default 8)      --memory MB  guest memory (default 4096)
#   --keep-work        keep the overlay and the run directory under rpi/cache/test/ for inspection
# Output: rpi/test/out/boot.log (the same lines), boot-serial.log (the guest console),
# kiosk-screenshot.png, boot-result.txt.
set -euo pipefail

TEST_SCRIPT=boot.sh
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/test-common.sh
. "$here/lib/test-common.sh"
test_init_paths "$here"

usage() {
  sed -n '2,/^set -euo/p' "${BASH_SOURCE[0]}" | sed '$d' | sed 's/^# \{0,1\}//'
}

local_env=""
admin_key=""
timeout_seconds=1800
cpus=8
memory=4096
keep_work=false
image_argument=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --local-env | --admin-key | --timeout | --cpus | --memory)
      [ "$#" -ge 2 ] || tfail "$1 needs a value"
      case "$1" in
        --local-env) local_env="$2" ;;
        --admin-key) admin_key="$2" ;;
        --timeout) timeout_seconds="$2" ;;
        --cpus) cpus="$2" ;;
        --memory) memory="$2" ;;
      esac
      shift
      ;;
    --keep-work) keep_work=true ;;
    -h | --help)
      usage
      exit 0
      ;;
    -*)
      usage >&2
      tfail "unknown option '$1'"
      ;;
    *)
      [ -z "$image_argument" ] || tfail "only one image can be given"
      image_argument="$1"
      ;;
  esac
  shift
done
[ -n "$image_argument" ] || { usage >&2; tfail "give the image (.img or .img.xz)"; }
for number in "$timeout_seconds" "$cpus" "$memory"; do
  [[ "$number" =~ ^[1-9][0-9]*$ ]] || tfail "--timeout, --cpus and --memory need whole numbers (got '$number')"
done

require_docker
load_test_versions "$test_dir/versions.env"
ensure_tools_image
resolve_image "$image_argument"

started=$SECONDS
log_file="$out_dir/boot.log"
run_dir="$cache_dir/run-$$"
container_name="openresus-rpi-boot-$$"
cleanup() {
  docker rm --force "$container_name" >/dev/null 2>&1 || true
  if ! $keep_work; then
    # The container wrote as root: remove through a container.
    docker run --rm --volume "$cache_dir:/cache" --entrypoint sh "$TOOLS_IMAGE" -c "rm -rf /cache/run-$$" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT
mkdir -p "$run_dir"
rm -f "$out_dir/boot-result.txt" "$out_dir/kiosk-screenshot.png" "$out_dir/boot-serial.log"

tsection "Kernel and initrd (pinned in rpi/test/versions.env)"
docker run --rm --volume "$test_dir:/test:ro" --volume "$cache_dir:/cache" "$TOOLS_IMAGE" \
  bash /test/lib/prepare-kernel.sh /cache/kernel "$KERNEL_URL" "$KERNEL_SHA256" "$KERNEL_VERSION" "$BUSYBOX_URL" "$BUSYBOX_SHA256"

mounts=(--volume "$test_dir:/test:ro" --volume "$out_dir:/out" --volume "$run_dir:/work"
  --volume "$IMAGE_RAW:/image/image.img:ro" --volume "$cache_dir/kernel:/kernel:ro")
if [ -n "$local_env" ]; then
  [ -f "$local_env" ] || tfail "local.env not found: $local_env"
  mounts+=(--volume "$(cd "$(dirname "$local_env")" && pwd)/$(basename "$local_env"):/input/local.env:ro")
fi
if [ -n "$admin_key" ]; then
  [ -f "$admin_key" ] || tfail "key file not found: $admin_key"
  mounts+=(--volume "$(cd "$(dirname "$admin_key")" && pwd)/$(basename "$admin_key"):/input/admin-key:ro")
fi

loops_before="$(loop_device_count)"
tlog "boot test of $IMAGE_INPUT (input sha256 ${IMAGE_INPUT_SHA256:0:16}...), time limit ${timeout_seconds}s"
status=0
# The ports are inside the container's own network namespace (no --publish): nothing on the host is bound.
timeout --kill-after=30 "$timeout_seconds" docker run --rm --name "$container_name" --init --privileged --network none --volume /dev:/dev "${mounts[@]}" \
  --env IMAGE=/image/image.img --env "KERNEL_VERSION=$KERNEL_VERSION" --env "BOOT_TIMEOUT=$timeout_seconds" \
  --env SSH_PORT=2222 --env HTTP_PORT=8080 --env "SMP=$cpus" --env "MEMORY=$memory" \
  "$TOOLS_IMAGE" bash /test/lib/boot-container.sh 2>&1 | tee "$log_file" || status=$?

if [ "$status" -eq 124 ]; then
  # The limit ran out (a hung guest): stop the container, which unmounts and detaches everything.
  docker rm --force "$container_name" >/dev/null 2>&1 || true
  echo "boot.sh: FAILED: the boot test did not finish within --timeout ${timeout_seconds}s" | tee -a "$log_file"
fi
echo | tee -a "$log_file"
unchanged=0
report_input_unchanged 2>&1 | tee -a "$log_file" || unchanged=1
if [ "$(loop_device_count)" -gt "$loops_before" ]; then
  echo "boot.sh: a loop device was left attached (losetup --list)" | tee -a "$log_file" >&2
  unchanged=1
fi
printf 'boot.sh: finished in %ss; log %s\n' "$((SECONDS - started))" "$log_file" | tee -a "$log_file"
[ "$status" -eq 0 ] && [ "$unchanged" -eq 0 ]
