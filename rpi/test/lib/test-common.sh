#!/usr/bin/env bash
# Shared helpers of the image test suites on the host: messages, the pins of
# rpi/test/versions.env, the tools container, and turning an image argument into a raw image file.
# This file is sourced, never run. It sets no shell options; the caller does. Needs bash 4 or newer.

# Directories (set by the sourcing script through test_dir): rpi/test, rpi/, and the ignored places
# for large files (rpi/cache/test) and for logs and screenshots (rpi/test/out).
test_init_paths() {
  test_dir="$(cd "$1" && pwd)"
  rpi_dir="$(cd "$test_dir/.." && pwd)"
  cache_dir="$rpi_dir/cache/test"
  out_dir="$test_dir/out"
  mkdir -p "$cache_dir" "$out_dir"
}

# Prints a message to stdout.
tlog() {
  printf '%s\n' "$*"
}

# Prints an error to stderr and stops. The name of the calling script is the first argument.
tfail() {
  printf '%s: %s\n' "${TEST_SCRIPT:-test}" "$*" >&2
  exit 1
}

# Prints a section heading.
tsection() {
  printf '\n== %s ==\n' "$*"
}

# Stops unless the named command exists on the host. Arguments: command, reason
trequire() {
  command -v "$1" >/dev/null 2>&1 || tfail "'$1' is not installed or not on PATH ($2)"
}

# Reads rpi/test/versions.env as data (never executed) into variables named after the keys, and
# checks their shape. A missing, repeated or unknown key stops the run. Argument: file
load_test_versions() {
  local file="$1" line key value seen=" "
  [ -f "$file" ] || tfail "versions file not found: $file"
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in '' | '#'*) continue ;; esac
    [[ "$line" == *=* ]] || tfail "versions.env: line is not KEY=value: '${line:0:40}'"
    key="${line%%=*}"
    value="${line#*=}"
    case "$key" in
      TOOLS_BASE_IMAGE | KERNEL_VERSION | KERNEL_URL | KERNEL_SHA256 | BUSYBOX_URL | BUSYBOX_SHA256) ;;
      *) tfail "versions.env: unknown key '$key'" ;;
    esac
    case "$seen" in *" $key "*) tfail "versions.env: key '$key' is given twice" ;; esac
    seen="$seen$key "
    printf -v "$key" '%s' "$value"
  done <"$file"
  for key in TOOLS_BASE_IMAGE KERNEL_VERSION KERNEL_URL KERNEL_SHA256 BUSYBOX_URL BUSYBOX_SHA256; do
    case "$seen" in *" $key "*) ;; *) tfail "versions.env: key '$key' is missing" ;; esac
    [ -n "${!key}" ] || tfail "versions.env: key '$key' is empty"
  done
  [[ "$TOOLS_BASE_IMAGE" =~ ^[a-z0-9./_-]+@sha256:[0-9a-f]{64}$ ]] || tfail "versions.env: TOOLS_BASE_IMAGE must be pinned by digest"
  [[ "$KERNEL_SHA256" =~ ^[0-9a-f]{64}$ ]] || tfail "versions.env: KERNEL_SHA256 must be 64 hex digits"
  [[ "$BUSYBOX_SHA256" =~ ^[0-9a-f]{64}$ ]] || tfail "versions.env: BUSYBOX_SHA256 must be 64 hex digits"
  [[ "$KERNEL_URL" =~ ^https://[^[:space:]]+$ ]] || tfail "versions.env: KERNEL_URL must be an https URL"
  [[ "$BUSYBOX_URL" =~ ^https://[^[:space:]]+$ ]] || tfail "versions.env: BUSYBOX_URL must be an https URL"
}

# sha256 of a file (hex only). Argument: file
file_sha256() {
  sha256sum "$1" | cut -d' ' -f1
}

# Makes sure the tools container image exists (built once from rpi/test/docker/Dockerfile on the
# digest-pinned base, tagged with a hash of the Dockerfile and the base) and sets TOOLS_IMAGE.
ensure_tools_image() {
  local id
  id="$(cat "$test_dir/docker/Dockerfile" <(printf '%s' "$TOOLS_BASE_IMAGE") | sha256sum | cut -c1-12)"
  TOOLS_IMAGE="openresus-rpi-test:$id"
  if ! docker image inspect "$TOOLS_IMAGE" >/dev/null 2>&1; then
    tlog "building the tools container $TOOLS_IMAGE (once; needs network for the Debian packages)"
    docker build --quiet --build-arg "TOOLS_BASE_IMAGE=$TOOLS_BASE_IMAGE" --tag "$TOOLS_IMAGE" \
      "$test_dir/docker" >/dev/null || tfail "building the tools container failed"
  fi
}

# Stops unless Docker answers.
require_docker() {
  trequire docker "the only tool the suites need besides bash"
  docker info >/dev/null 2>&1 || tfail "cannot talk to the Docker daemon (is it running, and may this user use it?)"
}

# Turns the image argument into a raw image file. An .img.xz is decompressed into rpi/cache/test/
# (kept between runs, keyed by the sha256 of the .xz); an .img is used as it is. Sets IMAGE_INPUT
# (the file as given, absolute), IMAGE_INPUT_SHA256 (its hash before the run) and IMAGE_RAW (the
# raw file, read-only for the suites). Argument: path
resolve_image() {
  local given="$1" base stamp
  [ -f "$given" ] || tfail "image not found: $given"
  IMAGE_INPUT="$(cd "$(dirname "$given")" && pwd)/$(basename "$given")"
  IMAGE_INPUT_SHA256="$(file_sha256 "$IMAGE_INPUT")"
  case "$IMAGE_INPUT" in
    *.img.xz)
      base="$(basename "${IMAGE_INPUT%.xz}")"
      IMAGE_RAW="$cache_dir/$base"
      stamp="$IMAGE_RAW.source-sha256"
      if [ ! -f "$IMAGE_RAW" ] || [ "$(cat "$stamp" 2>/dev/null)" != "$IMAGE_INPUT_SHA256" ]; then
        tlog "decompressing $IMAGE_INPUT to $IMAGE_RAW"
        rm -f "$IMAGE_RAW" "$IMAGE_RAW.part" "$stamp"
        docker run --rm --user "$(id -u):$(id -g)" --network none \
          --volume "$(dirname "$IMAGE_INPUT"):/in:ro" --volume "$cache_dir:/cache" \
          "$TOOLS_IMAGE" sh -c 'xz --decompress --stdout --threads=0 "/in/$1" >"/cache/$2.part" && mv "/cache/$2.part" "/cache/$2"' \
          sh "$(basename "$IMAGE_INPUT")" "$base" || tfail "decompressing the image failed"
        printf '%s\n' "$IMAGE_INPUT_SHA256" >"$stamp"
      fi
      ;;
    *.img) IMAGE_RAW="$IMAGE_INPUT" ;;
    *) tfail "the image must be a .img or a .img.xz file (got $given)" ;;
  esac
}

# The number of loop devices that exist on the host (0 when losetup is not available).
loop_device_count() {
  losetup --list --noheadings 2>/dev/null | wc -l || true
}

# Prints the check "input unchanged" and returns 1 if the input file changed during the run.
report_input_unchanged() {
  local after
  after="$(file_sha256 "$IMAGE_INPUT")"
  if [ "$after" = "$IMAGE_INPUT_SHA256" ]; then
    printf 'input image sha256 unchanged (%s): ok\n' "${after:0:16}"
    return 0
  fi
  printf 'input image sha256 unchanged: FAIL\n    before %s\n    after  %s\n' "$IMAGE_INPUT_SHA256" "$after"
  return 1
}
