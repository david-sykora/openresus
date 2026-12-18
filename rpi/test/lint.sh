#!/usr/bin/env bash
# Static checks of the Raspberry Pi image sources (PI-01, PI-11): shellcheck on every shell script
# under rpi/ (through a Docker image pinned by digest in versions.env), a check that each script
# starts with a header comment, and `packer validate` and `packer fmt -check` of the Packer template
# (in the builder image), and a check that the firewall table loads (nft, in a throw-away container).
# The Python of the calibration helper (PI-18 to PI-23) is compiled and its unit tests run in the tools
# container (the static suite runs the same tests with the image's own Python). The checks of the build
# inputs (rpi/test/build-inputs.sh: the Wi-Fi country key and the commit that is built) run last.
# It needs Docker (and network access for the nftables check) and builds nothing. Run it from anywhere: rpi/test/lint.sh
set -euo pipefail

rpi_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=../lib/common.sh
. "$rpi_dir/lib/common.sh"
# shellcheck source=../lib/config.sh
. "$rpi_dir/lib/config.sh"
export BUILD_STARTED_AT=$SECONDS
load_versions "$rpi_dir/versions.env"
require_command docker "the only tool the checks need"

mapfile -t scripts < <(cd "$rpi_dir" && find . -name '*.sh' -not -path './out/*' -not -path './cache/*' -not -path './test/out/*' | sort)
[ "${#scripts[@]}" -gt 0 ] || fail "no shell scripts found under $rpi_dir"

section "Header comments"
status=0
for script in "${scripts[@]}"; do
  # Line 1 is the shebang; line 2 must start the header comment.
  if [ "$(sed -n 2p "$rpi_dir/$script")" != "#" ] && ! sed -n 2p "$rpi_dir/$script" | grep -q '^# '; then
    log "FAIL $script: line 2 is not a header comment"
    status=1
  fi
done
[ "$status" -eq 0 ] || exit 1
log "ok: ${#scripts[@]} scripts start with a header comment"

section "shellcheck"
step docker run --rm --volume "$rpi_dir:/mnt:ro" --workdir /mnt "$SHELLCHECK_IMAGE" \
  --external-sources --source-path=SCRIPTDIR --shell=bash "${scripts[@]}"
log "ok: shellcheck found nothing in ${#scripts[@]} scripts"

section "packer validate"
# Dummy inputs: validation reads the template, not the files, but the provisioners name them.
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir "$work/app" "$work/custom"
: >"$work/base.img"
: >"$work/node.tar.xz"
: >"$work/pins.txt"
step docker run --rm --volume "$rpi_dir:/rpi:ro" --volume "$work:/work" --workdir /rpi \
  --env SETUP_QEMU=false --env PACKER_LOG=0 --env PACKER_CACHE_DIR=/work/packer_cache \
  --env PKR_VAR_admin_ssh_key_b64=ZHVtbXk= --env PKR_VAR_ap_ssid_b64=ZHVtbXk= --env PKR_VAR_ap_password_b64=ZHVtbXk= \
  "$PACKER_BUILDER_IMAGE" validate \
  -var image_version=1.0.0-r1 -var git_commit=0000000000000000000000000000000000000000 \
  -var build_date=2026-01-01T00:00:00Z -var base_image_sha256=0000000000000000000000000000000000000000000000000000000000000000 -var node_version=24.0.0 -var image_size=4G \
  -var ap_band=bg -var ap_channel=6 -var wifi_country=DE /rpi/packer/openresus.pkr.hcl
log "ok: packer validate"
step docker run --rm --volume "$rpi_dir:/rpi:ro" --workdir /rpi --env PACKER_LOG=0 --env SETUP_QEMU=false \
  --entrypoint /bin/packer "$PACKER_BUILDER_IMAGE" fmt -check -diff /rpi/packer
log "ok: packer fmt (the template is formatted)"

section "nftables"
# The firewall table is checked, and loaded into the network namespace of a throw-away container
# (never the host's), with a native nft: it cannot be checked in the image chroot (no netlink under
# qemu-user). The package comes from the repository of the app build image.
step docker run --rm --cap-add NET_ADMIN --volume "$rpi_dir:/rpi:ro" --entrypoint sh "$APP_BUILD_IMAGE" -c \
  'apt-get update -qq >/dev/null && apt-get install -y -qq --no-install-recommends nftables >/dev/null 2>&1 \
   && nft --check --file /rpi/files/nftables/openresus-ap.nft \
   && nft --file /rpi/files/nftables/openresus-ap.nft \
   && nft list table inet openresus_ap | grep -q "iifname \"wlan0\" counter packets 0 bytes 0 drop"'
log "ok: the firewall table loads and drops forwarding from wlan0"
section "python"
# The helper, the unit tests and their support module must compile; the tests run against the files of
# the repository with the Python of the tools container (nothing is written: the mount is read-only).
# shellcheck source=lib/test-common.sh
. "$rpi_dir/test/lib/test-common.sh"
TEST_SCRIPT=lint.sh
test_dir="$rpi_dir/test"
load_test_versions "$test_dir/versions.env"
require_docker
ensure_tools_image
step docker run --rm --network none --volume "$rpi_dir:/rpi:ro" "$TOOLS_IMAGE" python3 -I -B -c '
import pathlib
for path in [pathlib.Path("/rpi/files/calibrate/openresus-calibrate-touch"), *pathlib.Path("/rpi/test/calibration").glob("*.py")]:
    compile(path.read_text(encoding="utf-8"), str(path), "exec")
    print("compiles:", path)
'
step docker run --rm --network none --volume "$rpi_dir:/rpi:ro" "$TOOLS_IMAGE" \
  python3 -I -B -m unittest discover -s /rpi/test/calibration
log "ok: the calibration helper compiles and its unit tests pass"
section "build inputs"
# The checks of versions.env, local.env (the Wi-Fi country) and the commit of the build (PI-03, PI-07).
step "$rpi_dir/test/build-inputs.sh"
section "Done"
