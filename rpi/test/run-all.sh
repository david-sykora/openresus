#!/usr/bin/env bash
# Builds a test image and runs both suites on it: makes a throw-away SSH key and a test
# local.env (public test values, a random password) under rpi/test/out/run-all/, builds the image
# with rpi/build.sh into rpi/out/test-build/, then runs static.sh and boot.sh on it with that
# local.env and key, and prints the summary of every phase, the time of each and the total. It also
# checks that every requirement ID PI-01 to PI-23 of rpi/TESTING.md had at least one passing check
# and that it left no tracked or untracked file behind (only ignored ones). Exits non-zero when a
# phase failed. With --custom the test local.env also sets every optional customisation (touch
# calibration, sound output with a volume, a custom folder made of rpi/test/fixtures/custom-folder with
# two hooks), so that the same suites prove the customised image (PI-12 to PI-16); the default run
# builds the standard image and the same checks prove that every customisation file is absent.
# Needs what the three scripts need (Docker, privileged containers, the arm64 binfmt registration
# for the build); about 12 minutes on a 32-core host without KVM (longer when checks fail
# and the stage timeouts run out).
#
# Usage: rpi/test/run-all.sh [--custom] [--timeout SECONDS]
#   --custom           build and test the customised variant (default: the standard image)
#   --timeout SECONDS  the stage timeout of boot.sh (default 1800)
# Output: rpi/test/out/run-all.log (run-all-custom.log with --custom: all of it), the logs of the
# phases next to it. The image is built into rpi/out/test-build (test-build-custom with --custom).
set -euo pipefail

TEST_SCRIPT=run-all.sh
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/test-common.sh
. "$here/lib/test-common.sh"
test_init_paths "$here"
repo_root="$(cd "$rpi_dir/.." && pwd)"

usage() {
  sed -n '2,/^set -euo/p' "${BASH_SOURCE[0]}" | sed '$d' | sed 's/^# \{0,1\}//'
}

timeout_seconds=1800
custom=false
while [ "$#" -gt 0 ]; do
  case "$1" in
    --custom) custom=true ;;
    --timeout)
      [ "$#" -ge 2 ] || tfail "--timeout needs a value"
      timeout_seconds="$2"
      shift
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      usage >&2
      tfail "unknown argument '$1'"
      ;;
  esac
  shift
done

require_docker
load_test_versions "$test_dir/versions.env"
ensure_tools_image
suffix=""
if $custom; then
  suffix="-custom"
fi
exec > >(tee "$out_dir/run-all$suffix.log") 2>&1

total_started=$SECONDS
work="$out_dir/run-all$suffix"
build_out="$rpi_dir/out/test-build$suffix"
rm -rf "$work" "$out_dir/build.log" "$out_dir/static-result.txt" "$out_dir/boot-result.txt"
mkdir -p "$work"
have_git=false
status_before=""
if command -v git >/dev/null 2>&1; then
  have_git=true
  status_before="$(git -C "$repo_root" status --porcelain --untracked-files=all)"
fi

tsection "1/4 Test key and local.env"
docker run --rm --user "$(id -u):$(id -g)" --volume "$work:/work" "$TOOLS_IMAGE" \
  ssh-keygen -q -t ed25519 -N '' -C 'openresus-image-test' -f /work/admin-key
password="$(od -An -tx1 -N12 /dev/urandom | tr -d ' \n')"
cat >"$work/local.env" <<LOCAL
ADMIN_SSH_PUBLIC_KEY_FILE=$work/admin-key.pub
AP_SSID=openresus test net
AP_PASSWORD=$password
AP_BAND=bg
AP_CHANNEL=6
WIFI_COUNTRY=DE
LOCAL
if $custom; then
  # Neutral placeholder values. The ids are upper case on purpose (the rule holds them in lower case);
  # the custom folder is given relative to local.env; two files get write bits for group and world
  # (git cannot keep them) that the image must remove.
  cp -R "$test_dir/fixtures/custom-folder" "$work/custom"
  chmod 0664 "$work/custom/files/etc/openresus-custom-test/plain.conf"
  chmod 0775 "$work/custom/files/usr/local/bin/openresus-custom-test"
  cat >>"$work/local.env" <<CUSTOM
TOUCH_CALIBRATION_DEVICE=1234:ABCD
TOUCH_CALIBRATION_MATRIX=-1 0 1 0 1 0
SOUND_CARD=USBAUDIO
SOUND_MIXER_CONTROL=PCM
SOUND_MIXER_DB=-20
CUSTOM_DIR=custom
CUSTOM
fi
chmod 600 "$work/local.env" "$work/admin-key"
tlog "wrote $work/local.env and the key pair (test values; the password is random)"

tsection "2/4 Build ($build_out)"
rm -rf "$build_out"
mkdir -p "$build_out"
phase_started=$SECONDS
"$rpi_dir/build.sh" --local-env "$work/local.env" --out-dir "$build_out" >"$out_dir/run-all-build.log" 2>&1 ||
  { tail -n 30 "$out_dir/run-all-build.log"; tfail "the build failed (log: $out_dir/run-all-build.log)"; }
build_seconds=$((SECONDS - phase_started))
tail -n 8 "$out_dir/run-all-build.log"
image="$(find "$build_out" -maxdepth 1 -name 'openresus-rpi4-*.img.xz' | head -n 1)"
[ -n "$image" ] || tfail "the build wrote no image to $build_out"
tlog "image: $image"
# PI-03: without --ref the build takes the checked-out commit, and the manifest records its full hash.
ref_status=0
if $have_git; then
  head_commit="$(git -C "$repo_root" rev-parse HEAD)"
  built_commit="$(sed -n 's/^git commit: //p' "${image%.img.xz}.manifest.txt")"
  if [ "$built_commit" = "$head_commit" ]; then
    tlog "PI-03 the manifest records the checked-out commit ${head_commit:0:12}: ok"
  else
    tlog "PI-03 the manifest records the checked-out commit: FAIL (HEAD $head_commit, manifest '$built_commit')"
    ref_status=1
  fi
fi

tsection "3/4 Static suite"
phase_started=$SECONDS
static_status=0
"$here/static.sh" --local-env "$work/local.env" --admin-key-pub "$work/admin-key.pub" "$image" || static_status=$?
static_seconds=$((SECONDS - phase_started))

tsection "4/4 Boot suite"
phase_started=$SECONDS
boot_status=0
"$here/boot.sh" --local-env "$work/local.env" --admin-key "$work/admin-key" --timeout "$timeout_seconds" "$image" || boot_status=$?
boot_seconds=$((SECONDS - phase_started))

tsection "Summary"
result_value() {
  sed -n "s/^$2=//p" "$1" 2>/dev/null || true
}
covered=" $(result_value "$out_dir/static-result.txt" ok_ids) $(result_value "$out_dir/boot-result.txt" ok_ids) "
missing=""
for number in 01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 21 22 23; do
  case "$covered" in *" PI-$number "*) ;; *) missing="$missing PI-$number" ;; esac
done
coverage_status=0
if [ -z "$missing" ]; then
  tlog "every requirement ID PI-01 to PI-23 has at least one passing check: ok"
else
  tlog "requirement IDs without a passing check:$missing: FAIL"
  coverage_status=1
fi
clean_status=0
if $have_git; then
  status_after="$(git -C "$repo_root" status --porcelain --untracked-files=all)"
  if [ "$status_after" = "$status_before" ]; then
    tlog "no tracked or untracked file added or changed by the run (only ignored files): ok"
  else
    tlog "the run changed the working tree: FAIL"
    diff <(printf '%s\n' "$status_before") <(printf '%s\n' "$status_after") || true
    clean_status=1
  fi
fi
tlog "static suite: $(result_value "$out_dir/static-result.txt" total) checks, $(result_value "$out_dir/static-result.txt" failed) failed"
tlog "boot suite:   $(result_value "$out_dir/boot-result.txt" total) checks, $(result_value "$out_dir/boot-result.txt" failed) failed"
tlog "build ${build_seconds}s, static ${static_seconds}s, boot ${boot_seconds}s, total $((SECONDS - total_started))s"
tlog "screenshot of the kiosk: $out_dir/kiosk-screenshot.png"
if [ "$static_status" -eq 0 ] && [ "$boot_status" -eq 0 ] && [ "$coverage_status" -eq 0 ] && [ "$clean_status" -eq 0 ] && [ "$ref_status" -eq 0 ]; then
  tlog "run-all.sh: PASSED"
else
  tlog "run-all.sh: FAILED (static $static_status, boot $boot_status, coverage $coverage_status, clean tree $clean_status, commit $ref_status)"
  exit 1
fi
