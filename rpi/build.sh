#!/usr/bin/env bash
# Builds the OpenResus Raspberry Pi 4 appliance image (ADR 0025, ADR 0027, PI-01 to PI-03, PI-09,
# PI-12 to PI-16; docs in rpi/README.md). This is the only entry point of the build.
#
# It validates rpi/versions.env and rpi/local.env (with its optional keys that customise the image:
# touch calibration, sound output, a custom folder), then runs every tool in Docker: the downloads and
# the app build in the APP_BUILD_IMAGE, and Packer with the packer-builder-arm plugin in the
# PACKER_BUILDER_IMAGE (privileged, with loop devices). Apart from Docker and bash the host needs
# only the arm64 binfmt registration, which build.sh checks first and explains if it is missing.
# The build never asks a question, so tests can call it. (BINFMT_HANDLER, default
# /proc/sys/fs/binfmt_misc/qemu-aarch64, names the file that the binfmt check reads; it exists so that
# the check itself can be tested.)
#
# The app in the image is built from the checked-out commit (HEAD of this clone); --ref builds another
# commit of the same clone. Uncommitted changes are never shipped. The release file of the image and
# the manifest record the full hash of the commit and the version of its package.json.
#
# Outputs, in rpi/out/ (git ignores it): openresus-rpi4-<version>.img.xz, its .sha256 and
# openresus-rpi4-<version>.manifest.txt, where <version> is <OpenResus version>-r<N>.
#
# Usage: rpi/build.sh [--check] [--ref REF] [--local-env FILE] [--out-dir DIR] [--keep-work]
#   --check           validate versions.env and local.env, print which customisations are on,
#                     build nothing, need no Docker
#   --ref REF         build this commit instead of HEAD: a branch, a tag or a commit hash of this
#                     clone (default HEAD, the checked-out commit)
#   --local-env FILE  read the secrets from FILE instead of rpi/local.env
#   --out-dir DIR     write outputs, work files and the log to DIR instead of rpi/out
#   --keep-work       keep the work directory (raw image, app build) after the build
set -euo pipefail

BUILD_STARTED_AT=$SECONDS
rpi_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$rpi_dir/.." && pwd)"

# shellcheck source=lib/common.sh
. "$rpi_dir/lib/common.sh"
# shellcheck source=lib/config.sh
. "$rpi_dir/lib/config.sh"
# shellcheck source=lib/custom-config.sh
. "$rpi_dir/lib/custom-config.sh"

usage() {
  sed -n '2,/^set -euo/p' "${BASH_SOURCE[0]}" | sed '$d' | sed 's/^# \{0,1\}//'
}

if [ "${BASH_VERSINFO[0]}" -lt 4 ]; then
  fail "bash 4 or newer is required (this is bash $BASH_VERSION)"
fi

check_only=false
keep_work=false
ref=HEAD
local_env="$rpi_dir/local.env"
out_dir="$rpi_dir/out"
while [ "$#" -gt 0 ]; do
  case "$1" in
    --check) check_only=true ;;
    --keep-work) keep_work=true ;;
    --ref)
      [ "$#" -ge 2 ] || fail "--ref needs a branch, a tag or a commit"
      ref="$2"
      shift
      ;;
    --local-env)
      [ "$#" -ge 2 ] || fail "--local-env needs a file"
      local_env="$2"
      shift
      ;;
    --out-dir)
      [ "$#" -ge 2 ] || fail "--out-dir needs a directory"
      out_dir="$2"
      shift
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      usage >&2
      fail "unknown argument '$1'"
      ;;
  esac
  shift
done

# ---- 1. Validate the inputs (no Docker needed) ------------------------------------------------
# The ref goes to git inside the container: a leading "-" would be read as an option there.
[[ "$ref" =~ ^[A-Za-z0-9][A-Za-z0-9._/@~^+-]*$ ]] || fail "--ref '${ref:0:60}' is not a usable git ref (letters, digits and . _ / @ ~ ^ + - only, no leading -)"
load_versions "$rpi_dir/versions.env"
case "$local_env" in
  /*) ;;
  *) local_env="$PWD/$local_env" ;;
esac
load_local_env "$local_env" "$(dirname "$local_env")"
log "versions.env and local.env are valid (access point band $AP_BAND, channel $AP_CHANNEL, Wi-Fi country $WIFI_COUNTRY)"
log_customisations
if $check_only; then
  exit 0
fi

# ---- 2. Check the host: Docker and the arm64 binfmt handler ------------------------------------
require_command docker "the only tool the build needs besides bash"
docker info >/dev/null 2>&1 || fail "cannot talk to the Docker daemon (is it running, and may this user use it?)"

# Packer runs arm64 programs in a chroot through the kernel's binfmt_misc. The handler must be
# registered with the "F" flag (the emulator is opened at registration), so that it also works inside
# the privileged build container.
check_binfmt() {
  local handler="${BINFMT_HANDLER:-/proc/sys/fs/binfmt_misc/qemu-aarch64}"
  if [ -r "$handler" ] && grep -q '^enabled' "$handler" && grep -q '^flags:.*F' "$handler"; then
    return 0
  fi
  cat >&2 <<HINT
build.sh: the arm64 binfmt handler is not registered on this host (or lacks the F flag).
The image build runs arm64 programs under qemu-user. Register the handler once (it is lost on
reboot) with a privileged container, then run build.sh again:

  docker run --privileged --rm $BINFMT_IMAGE --install arm64

HINT
  exit 1
}
check_binfmt

# ---- 3. Directories, log, secrets file ---------------------------------------------------------
mkdir -p "$out_dir" "$rpi_dir/cache"
out_dir="$(cd "$out_dir" && pwd)"
cache_dir="$rpi_dir/cache"
work_dir="$out_dir/work"
log_file="$out_dir/build.log"
container_name="openresus-rpi-build-$$"
host_user="$(id -u):$(id -g)"

require_command sha256sum "it records the hash of every custom file"
rm -rf "$work_dir"
mkdir -p "$work_dir"
: >"$log_file"
exec > >(tee -a "$log_file") 2>&1
log "build log: $log_file"
log_customisations

# Removes the work directory. Packer runs privileged, so some files in it belong to root: they are
# removed by a container first. Nothing of a build is left behind except the outputs and the log
# (a stale app build or raw image in the work directory would also be picked up by the linters).
remove_work_dir() {
  [ -d "$work_dir" ] || return 0
  docker run --rm --volume "$work_dir:/work" --entrypoint sh "$PACKER_BUILDER_IMAGE" \
    -c 'rm -rf /work/* /work/.[!.]*' >/dev/null 2>&1 || true
  rmdir "$work_dir" 2>/dev/null || log "note: could not remove $work_dir; remove it with sudo"
}

cleanup() {
  local status=$?
  rm -f "$work_dir/packer.env"
  if docker ps -q --filter "name=$container_name" 2>/dev/null | grep -q .; then
    docker stop "$container_name" >/dev/null 2>&1 || true
  fi
  if ! $keep_work; then
    remove_work_dir
  fi
  if [ "$status" -ne 0 ]; then
    log "build.sh: FAILED (exit $status) after $((SECONDS - BUILD_STARTED_AT))s; the log is $log_file"
  fi
}
trap cleanup EXIT

# Runs a command in the app build container as the host user, with the repository (read-only), the
# rpi/ directory (read-only), the cache and the work directory mounted. Arguments: command...
in_app_container() {
  step docker run --rm --user "$host_user" \
    --volume "$repo_root:/repo:ro" --volume "$rpi_dir:/rpi:ro" \
    --volume "$cache_dir:/cache" --volume "$work_dir:/work" \
    --env HOME=/tmp/home --env PNPM_STORE=/cache/pnpm-store \
    "$APP_BUILD_IMAGE" "$@"
}

# ---- 4. Downloads (sha256 checked) -----------------------------------------------------------------
base_xz="/cache/${BASE_IMAGE_URL##*/}"
node_tar="/cache/${NODE_URL##*/}"
section "Downloading and checking the pinned inputs"
in_app_container bash /rpi/lib/fetch.sh "$BASE_IMAGE_URL" "$BASE_IMAGE_SHA256" "$base_xz"
in_app_container bash /rpi/lib/fetch.sh "$NODE_URL" "$NODE_SHA256" "$node_tar"
in_app_container bash /rpi/lib/decompress.sh "$base_xz" /work/base.img

# ---- 4b. Grow the root partition of the base image -----------------------------------------------------
section "Growing the root partition to $IMAGE_SIZE"
step docker run --rm --volume "$rpi_dir:/rpi:ro" --volume "$work_dir:/work" --entrypoint bash \
  "$PACKER_BUILDER_IMAGE" /rpi/lib/grow-image.sh partition /work/base.img "$IMAGE_SIZE"
step docker run --rm --privileged --volume /dev:/dev --volume "$rpi_dir:/rpi:ro" --volume "$work_dir:/work" \
  "$APP_BUILD_IMAGE" bash /rpi/lib/grow-image.sh filesystem /work/base.img "$IMAGE_SIZE"
# Packer checks this hash when it copies the file, which catches a damaged copy.
in_app_container sh -c "sha256sum /work/base.img | cut -d' ' -f1 >/work/base.img.sha256"
base_raw_sha256="$(cat "$work_dir/base.img.sha256")"

# ---- 5. The OpenResus bundle from the checked-out commit (or --ref) ---------------------------------------------
section "Building OpenResus from the commit of '$ref'"
[ -d "$repo_root/.git" ] || fail "$repo_root/.git is not a directory (run build.sh from a normal clone, not a worktree or an archive)"
in_app_container bash /rpi/lib/app-build.sh "$ref" /work/app
app_commit="$(sed -n 's/^commit=//p' "$work_dir/app.info")"
app_version="$(sed -n 's/^version=//p' "$work_dir/app.info")"
[[ "$app_commit" =~ ^[0-9a-f]{40}$ ]] || fail "the app build reported no full commit hash (got '${app_commit:0:60}')"
[[ "$app_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "package.json of the commit has no plain version (got '$app_version')"
image_version="${app_version}-r${IMAGE_REVISION}"
image_name="openresus-rpi4-${image_version}"
log "image version: $image_version (commit $app_commit)"

# ---- 6. Packer builds the image ------------------------------------------------------------------
section "Building the image with Packer ($image_version)"
cp "$rpi_dir/versions.env" "$work_dir/pins.txt"
cp "$cache_dir/${node_tar##*/}" "$work_dir/node.tar.xz"
# The customisations (none: an empty record and empty folders) are staged next to the other inputs.
stage_customisations "$work_dir/custom"
custom_args=()
mapfile -d '' -t custom_args < <(customisation_packer_args)
build_date="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
# The secrets reach Packer through an environment file of the container, not through arguments of
# `docker run`; Packer then gives them to the provisioning scripts in a file that it uploads to the
# chroot and deletes after each script (use_env_var_file), not on a command line.
(
  umask 077
  {
    printf 'PKR_VAR_admin_ssh_key_b64=%s\n' "$(printf '%s' "$ADMIN_SSH_PUBLIC_KEY" | base64 -w0)"
    printf 'PKR_VAR_ap_ssid_b64=%s\n' "$(printf '%s' "$AP_SSID" | base64 -w0)"
    printf 'PKR_VAR_ap_password_b64=%s\n' "$(printf '%s' "$AP_PASSWORD" | base64 -w0)"
  } >"$work_dir/packer.env"
)
# SETUP_QEMU=false: keep the host's binfmt registration; the image's entry point would replace it.
step docker run --rm --privileged --name "$container_name" \
  --volume /dev:/dev --volume "$rpi_dir:/rpi:ro" --volume "$work_dir:/work" \
  --workdir /rpi --env-file "$work_dir/packer.env" \
  --env SETUP_QEMU=false --env PACKER_LOG=0 --env PACKER_CACHE_DIR=/work/packer_cache \
  "$PACKER_BUILDER_IMAGE" build -color=false \
  -var "image_version=$image_version" -var "git_commit=$app_commit" -var "build_date=$build_date" \
  -var "base_image_sha256=$base_raw_sha256" -var "node_version=$NODE_VERSION" -var "image_size=$IMAGE_SIZE" \
  -var "ap_band=$AP_BAND" -var "ap_channel=$AP_CHANNEL" -var "wifi_country=$WIFI_COUNTRY" ${custom_args[@]+"${custom_args[@]}"} \
  /rpi/packer/openresus.pkr.hcl
rm -f "$work_dir/packer.env"

# ---- 7. Compress, hash, write the manifest -----------------------------------------------------------
section "Writing the outputs"
step docker run --rm --user "$host_user" \
  --volume "$rpi_dir:/rpi:ro" --volume "$work_dir:/work" --volume "$out_dir:/out" \
  --env HOME=/tmp/home "$APP_BUILD_IMAGE" \
  bash /rpi/lib/finish.sh "$image_version" /work/openresus.img /work/packages.txt /work/pins.txt /out "$app_commit" /work/custom

section "Done"
log "version:  $image_version"
log "outputs:  $out_dir/$image_name.img.xz"
log "          $out_dir/$image_name.img.xz.sha256"
log "          $out_dir/$image_name.manifest.txt"
log "duration: $((SECONDS - BUILD_STARTED_AT))s"
