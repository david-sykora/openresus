#!/usr/bin/env bash
# Static checks of a built Raspberry Pi image: maps the partitions read-only in a
# privileged container, reads the files and runs the programs that must run (node, sshd -T,
# visudo -c, the bundle with a temporary database) under qemu-user in a throw-away chroot. Prints
# one line per check that starts with the requirement ID of rpi/TESTING.md (PI-xx), a summary,
# and exits non-zero when a check failed. The input image is never changed: its sha256 is compared
# before and after. Needs Docker and the arm64 binfmt registration (see rpi/README.md); a few
# minutes.
#
# Usage: rpi/test/static.sh [--local-env FILE] [--admin-key-pub FILE] IMAGE.img[.xz]
#   --local-env FILE       the local.env the image was built with: SSID, password, band, channel and the
#                          optional customisations (with the custom folder that CUSTOM_DIR names) are
#                          then compared with the image (without it only their shape is checked, and
#                          the customisation files must agree with the record in the release file)
#   --admin-key-pub FILE   the public key of that local.env, compared with authorized_keys
# Output: rpi/test/out/static.log (the same lines) and rpi/test/out/static-result.txt.
set -euo pipefail

TEST_SCRIPT=static.sh
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/test-common.sh
. "$here/lib/test-common.sh"
test_init_paths "$here"

usage() {
  sed -n '2,/^set -euo/p' "${BASH_SOURCE[0]}" | sed '$d' | sed 's/^# \{0,1\}//'
}

local_env=""
admin_key_pub=""
image_argument=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --local-env)
      [ "$#" -ge 2 ] || tfail "--local-env needs a file"
      local_env="$2"
      shift
      ;;
    --admin-key-pub)
      [ "$#" -ge 2 ] || tfail "--admin-key-pub needs a file"
      admin_key_pub="$2"
      shift
      ;;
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

require_docker
load_test_versions "$test_dir/versions.env"
ensure_tools_image
resolve_image "$image_argument"

started=$SECONDS
log_file="$out_dir/static.log"
rm -f "$out_dir/static-result.txt"
container_name="openresus-rpi-static-$$"
trap 'docker rm --force "$container_name" >/dev/null 2>&1 || true' EXIT

mounts=(--volume "$rpi_dir:/rpi:ro" --volume "$out_dir:/out" --volume "$IMAGE_RAW:/image/image.img:ro"
  --volume "$(dirname "$IMAGE_INPUT"):/images:ro")
if [ -n "$local_env" ]; then
  [ -f "$local_env" ] || tfail "local.env not found: $local_env"
  mounts+=(--volume "$(cd "$(dirname "$local_env")" && pwd)/$(basename "$local_env"):/input/local.env:ro")
  # The custom folder is relative to the directory of local.env, like the key file (PI-12).
  custom_dir="$(sed -n 's/^CUSTOM_DIR=//p' "$local_env")"
  if [ -n "$custom_dir" ]; then
    case "$custom_dir" in
      /*) ;;
      *) custom_dir="$(dirname "$local_env")/$custom_dir" ;;
    esac
    [ -d "$custom_dir" ] || tfail "the custom folder of local.env was not found: $custom_dir"
    mounts+=(--volume "$(cd "$custom_dir" && pwd):/input/custom:ro")
  fi
fi
if [ -n "$admin_key_pub" ]; then
  [ -f "$admin_key_pub" ] || tfail "public key not found: $admin_key_pub"
  mounts+=(--volume "$(cd "$(dirname "$admin_key_pub")" && pwd)/$(basename "$admin_key_pub"):/input/admin-key.pub:ro")
fi

loops_before="$(loop_device_count)"
tlog "static checks of $IMAGE_INPUT (input sha256 ${IMAGE_INPUT_SHA256:0:16}...)"
status=0
docker run --rm --name "$container_name" --init --privileged --network none \
  --volume /dev:/dev "${mounts[@]}" \
  --env IMAGE=/image/image.img --env "IMAGE_INPUT_PATH=/images/$(basename "$IMAGE_INPUT")" \
  "$TOOLS_IMAGE" bash /rpi/test/lib/static-container.sh 2>&1 | tee "$log_file" || status=$?
# The status of docker run is the one of the pipeline's first command only with pipefail (set above).

echo | tee -a "$log_file"
unchanged=0
report_input_unchanged 2>&1 | tee -a "$log_file" || unchanged=1
if [ "$(loop_device_count)" -gt "$loops_before" ]; then
  echo "static.sh: a loop device was left attached (losetup --list)" | tee -a "$log_file" >&2
  unchanged=1
fi
printf 'static.sh: finished in %ss; log %s\n' "$((SECONDS - started))" "$log_file" | tee -a "$log_file"
[ "$status" -eq 0 ] && [ "$unchanged" -eq 0 ]
