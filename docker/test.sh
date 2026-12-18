#!/usr/bin/env bash
# Builds the container image for the host platform (and for arm64 when this machine can run it),
# starts it and checks it (DK-09).
#
# Usage: docker/test.sh
#
# Each check prints one line that starts with its requirement ID ("DK-04 ok: ..." or
# "DK-04 FAIL: ..."); the script exits non-zero when any check failed. It never pushes.
#
# Needs docker (with buildx) and curl. The container port is published on 127.0.0.1 at a free
# port that the system chooses, so a development server on port 3000 or 5173 is never touched.
# Test containers, volumes and images are removed at the end; KEEP_TEST_IMAGES=1 keeps the images.
# Test images are tagged openresus-local/openresus-test:<version>-<arch>.

set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

TEST_REPO="openresus-local/openresus-test"
HEALTHY_TIMEOUT_SECONDS=150
STOP_TIMEOUT_SECONDS=20

version="$(node -p "require('./package.json').version")"
work_dir="$(mktemp -d)"
failures=0
containers=()
volumes=()
images=()

cleanup() {
  local name
  for name in ${containers[@]+"${containers[@]}"}; do
    docker rm --force "$name" >/dev/null 2>&1 || true
  done
  for name in ${volumes[@]+"${volumes[@]}"}; do
    docker volume rm --force "$name" >/dev/null 2>&1 || true
  done
  if [ "${KEEP_TEST_IMAGES:-0}" != "1" ]; then
    for name in ${images[@]+"${images[@]}"}; do
      docker image rm --force "$name" >/dev/null 2>&1 || true
    done
  fi
  rm -rf "$work_dir"
}
trap cleanup EXIT

pass() {
  echo "$1 ok: $2"
}

fail() {
  echo "$1 FAIL: $2"
  failures=$((failures + 1))
}

# check <id> <description> <command...>: runs the command quietly; ok when it succeeds.
check() {
  local id="$1" description="$2"
  shift 2
  if "$@" >/dev/null 2>&1; then
    pass "$id" "$description"
  else
    fail "$id" "$description"
  fi
}

# check_equal <id> <description> <expected> <actual>
check_equal() {
  if [ "$3" = "$4" ]; then
    pass "$1" "$2 ($4)"
  else
    fail "$1" "$2: expected '$3', got '$4'"
  fi
}

for tool in docker curl node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "test.sh: $tool is required" >&2
    exit 1
  }
done

# build.sh without arguments prints the usage and builds nothing; unknown arguments are refused.
if usage_output="$(docker/build.sh 2>&1)"; then
  fail DK-06 "build.sh without arguments must not succeed"
elif [[ "$usage_output" == Usage:* ]]; then
  pass DK-06 "build.sh without arguments prints the usage and builds nothing"
else
  fail DK-06 "build.sh without arguments printed no usage"
fi
check DK-06 "build.sh refuses an unknown argument" bash -c '! docker/build.sh --bogus'

# DK-02: the build context holds nothing local or secret. A probe build mounts the context that
# .dockerignore lets through and writes what it should not hold to stray.txt. rpi/ is left out as a
# whole: it holds the Wi-Fi password of local.env, the custom folder and the cache, and the image
# needs nothing from it.
context_probe() {
  local node_image
  node_image="$(sed -n 's/^ARG NODE_IMAGE=//p' docker/Dockerfile)"
  printf '%s\n' "FROM ${node_image} AS probe" \
    'RUN --mount=type=bind,target=/context cd /context && { if [ -e rpi ]; then echo rpi/; fi; find . \( -name ".env*" ! -name ".env.example" -o -name "*.sqlite*" -o -name ".brandguard" -o -name "local.env" \) -print; } >/stray.txt' \
    'FROM scratch' \
    'COPY --from=probe /stray.txt /' |
    docker build --file - --output "type=local,dest=$work_dir/context" . >"$work_dir/context.log" 2>&1
}
if context_probe; then
  stray="$(tr '\n' ' ' <"$work_dir/context/stray.txt" | sed 's/ $//')"
  if [ -z "$stray" ]; then
    pass DK-02 "the build context holds no rpi/, .env, local.env, database or .brandguard"
  else
    fail DK-02 "the build context holds: ${stray}"
  fi
else
  fail DK-02 "the probe of the build context did not run"
  tail -n 20 "$work_dir/context.log"
fi

host_arch="$(docker version --format '{{.Server.Arch}}')"
case "$host_arch" in
  amd64 | arm64) ;;
  *)
    echo "test.sh: unsupported engine architecture '$host_arch'" >&2
    exit 1
    ;;
esac
other_arch="arm64"
[ "$host_arch" = "arm64" ] && other_arch="amd64"

# Starts the container of one platform; sets container, volume, base_url.
host_port_of() {
  local mapping
  mapping="$(docker port "$1" 3000/tcp | head -n 1)"
  echo "${mapping##*:}"
}

wait_healthy() {
  local name="$1" waited=0 status
  while [ "$waited" -lt "$HEALTHY_TIMEOUT_SECONDS" ]; do
    status="$(docker inspect --format '{{.State.Health.Status}}' "$name")"
    if [ "$status" = "healthy" ]; then
      echo "$waited"
      return 0
    fi
    sleep 2
    waited=$((waited + 2))
  done
  return 1
}

wait_http() {
  local url="$1" waited=0
  while [ "$waited" -lt "$HEALTHY_TIMEOUT_SECONDS" ]; do
    if curl --silent --fail --output /dev/null "$url"; then
      return 0
    fi
    sleep 1
    waited=$((waited + 1))
  done
  return 1
}

http_status() {
  curl --silent --output /dev/null --write-out '%{http_code}' "$@" || echo "000"
}

# The licence files of the server bundle and of the web app are in the image (DK-01).
# Arguments: platform image work-directory
test_licence_files() {
  local platform="$1" image="$2" dir="$3" file
  mkdir -p "$dir"
  for file in LICENSE OFL.txt THIRD-PARTY-NOTICES.txt web/LICENSE.txt web/THIRD-PARTY-NOTICES.txt; do
    docker run --rm --platform "$platform" --entrypoint cat "$image" "/app/${file}" >"$dir/${file//\//-}" 2>/dev/null || true
  done
  check DK-01 "/app/LICENSE is the licence of the repository" cmp -s LICENSE "$dir/LICENSE"
  check DK-01 "/app/web/LICENSE.txt is the licence of the repository" cmp -s LICENSE "$dir/web-LICENSE.txt"
  check DK-01 "/app/OFL.txt holds the font licence" grep -q 'SIL OPEN FONT LICENSE Version 1.1' "$dir/OFL.txt"
  check DK-01 "/app/THIRD-PARTY-NOTICES.txt lists the packages of the server" \
    grep -Eq '^fastify [0-9]' "$dir/THIRD-PARTY-NOTICES.txt"
  check DK-01 "/app/web/THIRD-PARTY-NOTICES.txt lists the packages of the web app" \
    grep -Eq '^solid-js [0-9]' "$dir/web-THIRD-PARTY-NOTICES.txt"
  check DK-01 "/app/web/THIRD-PARTY-NOTICES.txt holds the font licence" \
    grep -q 'SIL OPEN FONT LICENSE Version 1.1' "$dir/web-THIRD-PARTY-NOTICES.txt"
  check DK-01 "/app/web/THIRD-PARTY-NOTICES.txt names the sources of the ECG data" \
    grep -q 'https://creativecommons.org/licenses/by/4.0/' "$dir/web-THIRD-PARTY-NOTICES.txt"
}

test_platform() {
  local arch="$1" platform="linux/$1"
  local image="${TEST_REPO}:${version}-${arch}"
  local name="openresus-test-${arch}-$$" volume="openresus-test-data-${arch}-$$"
  local log="$work_dir/build-${arch}.log"

  echo "== ${platform} =="
  images+=("$image" "${TEST_REPO}:${version%.*}-${arch}" "${TEST_REPO}:latest-${arch}")
  echo "+ docker/build.sh --platform ${platform} --load (log: ${log})"
  if ! IMAGE_REPO="$TEST_REPO" IMAGE_TAG_SUFFIX="-${arch}" docker/build.sh --platform "$platform" --load >"$log" 2>&1; then
    fail DK-06 "build.sh --platform ${platform} --load"
    tail -n 30 "$log"
    return
  fi
  pass DK-06 "build.sh --platform ${platform} --load built ${image}"

  if ! docker run --rm --platform "$platform" --entrypoint uname "$image" -m >"$work_dir/uname-${arch}" 2>&1; then
    echo "DK-09 skipped: ${platform} cannot run on this machine (register binfmt, see docker/README.md)"
    return
  fi

  local size
  size="$(docker image inspect --format '{{.Size}}' "$image")"
  echo "DK-09 info: image size ${platform}: $((size / 1000000)) MB ($(docker image inspect --format '{{.Architecture}}' "$image"))"

  # DK-03, DK-04, DK-05: what the image declares.
  check_equal DK-03 "user" "node" "$(docker image inspect --format '{{.Config.User}}' "$image")"
  check_equal DK-03 "working directory" "/app" "$(docker image inspect --format '{{.Config.WorkingDir}}' "$image")"
  check_equal DK-03 "stop signal" "SIGTERM" "$(docker image inspect --format '{{.Config.StopSignal}}' "$image")"
  check_equal DK-03 "volume" "map[/data:{}]" "$(docker image inspect --format '{{.Config.Volumes}}' "$image")"
  check_equal DK-03 "exposed port" "map[3000/tcp:{}]" "$(docker image inspect --format '{{.Config.ExposedPorts}}' "$image")"
  local env_lines variable
  env_lines="$(docker image inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$image")"
  for variable in HOST=0.0.0.0 PORT=3000 WEB_ROOT=/app/web OPENRESUS_DB_PATH=/data/openresus.sqlite PUBLIC_ORIGIN=http://localhost:3000; do
    if grep -qxF "$variable" <<<"$env_lines"; then
      pass DK-03 "default ${variable}"
    else
      fail DK-03 "default ${variable} is missing"
    fi
  done
  check_equal DK-04 "health check interval, timeout, start period, retries" \
    "30s 5s 10s 3" \
    "$(docker image inspect --format '{{.Config.Healthcheck.Interval}} {{.Config.Healthcheck.Timeout}} {{.Config.Healthcheck.StartPeriod}} {{.Config.Healthcheck.Retries}}' "$image")"
  check DK-04 "health check calls /api/health with fetch" \
    bash -c "docker image inspect --format '{{.Config.Healthcheck.Test}}' '$image' | grep -q 'fetch(.*/api/health'"
  local label expected
  for label in title description version revision source licenses created; do
    expected="$(docker image inspect --format "{{index .Config.Labels \"org.opencontainers.image.${label}\"}}" "$image")"
    if [ -n "$expected" ] && [ "$expected" != "unknown" ]; then
      pass DK-05 "label ${label}: ${expected:0:60}"
    else
      fail DK-05 "label ${label} is empty or unknown"
    fi
  done
  check_equal DK-05 "label version equals package.json" "$version" \
    "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.version"}}' "$image")"
  check_equal DK-05 "label revision equals HEAD" "$(git rev-parse HEAD)" \
    "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image")"
  check_equal DK-05 "label licenses" "GPL-3.0-only" \
    "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.licenses"}}' "$image")"

  # DK-02, DK-01: nothing local or secret in the image, and nothing but the bundle and its licence
  # files in /app.
  local stray
  stray="$(docker run --rm --platform "$platform" --entrypoint find "$image" /app /data \
    \( -name '.env*' -o -name '*.sqlite*' -o -name '.brandguard' -o -name '.git' -o -name 'reference' -o -name 'assets-src' -o -name 'node_modules' -o -name 'coverage' \) -print)"
  if [ -z "$stray" ]; then
    pass DK-02 "no .env, database, .git, reference, assets-src or node_modules in the image"
  else
    fail DK-02 "unexpected files in the image: ${stray}"
  fi
  check_equal DK-01 "/app holds only the bundle, migrations, web build and licence files" \
    "LICENSE OFL.txt THIRD-PARTY-NOTICES.txt migrations server web" \
    "$(docker run --rm --platform "$platform" --env LC_ALL=C --entrypoint ls "$image" /app | tr '\n' ' ' | sed 's/ $//')"
  test_licence_files "$platform" "$image" "$work_dir/licences-${arch}"
  check_equal DK-03 "/data is owned by uid 1000" "1000" \
    "$(docker run --rm --platform "$platform" --entrypoint stat "$image" -c '%u' /data)"

  # Start with an empty named volume; the system picks the host port.
  containers+=("$name")
  volumes+=("$volume")
  echo "+ docker run --detach --platform ${platform} --publish 127.0.0.1::3000 --volume ${volume}:/data ${image}"
  docker run --detach --name "$name" --platform "$platform" \
    --publish 127.0.0.1::3000 --volume "${volume}:/data" "$image" >/dev/null
  local waited
  if waited="$(wait_healthy "$name")"; then
    pass DK-04 "the container is healthy after ${waited} s"
  else
    fail DK-04 "the container did not become healthy within ${HEALTHY_TIMEOUT_SECONDS} s"
    docker logs "$name" 2>&1 | tail -n 20
    return
  fi

  local port base_url
  port="$(host_port_of "$name")"
  base_url="http://127.0.0.1:${port}"
  echo "DK-09 info: container port 3000 is published at ${base_url}"

  # DK-03: the server process is not root.
  local uid
  uid="$(docker exec "$name" grep '^Uid:' /proc/1/status | awk '{print $2}')"
  check_equal DK-03 "uid of the server process (not root)" "1000" "$uid"

  # DK-09: landing page, client route, health.
  curl --silent --header 'Accept: text/html' "${base_url}/" >"$work_dir/landing-${arch}.html"
  check_equal DK-09 "GET / status" "200" "$(http_status --header 'Accept: text/html' "${base_url}/")"
  check DK-09 "GET / returns the landing HTML" grep -qi '<!doctype html' "$work_dir/landing-${arch}.html"
  curl --silent --header 'Accept: text/html' "${base_url}/d/ABC123" >"$work_dir/device-${arch}.html"
  check_equal DK-09 "GET /d/ABC123 status" "200" "$(http_status --header 'Accept: text/html' "${base_url}/d/ABC123")"
  check DK-09 "GET /d/ABC123 returns index.html" cmp -s "$work_dir/landing-${arch}.html" "$work_dir/device-${arch}.html"
  check_equal DK-09 "GET /api/health status" "200" "$(http_status "${base_url}/api/health")"
  # The address the About dialog links to: the file, not the index.html of a client route.
  curl --silent --header 'Accept: text/html' "${base_url}/THIRD-PARTY-NOTICES.txt" >"$work_dir/notices-${arch}.txt"
  check DK-09 "GET /THIRD-PARTY-NOTICES.txt returns the notices" \
    cmp -s "$work_dir/notices-${arch}.txt" "$work_dir/licences-${arch}/web-THIRD-PARTY-NOTICES.txt"

  # DK-09: the database appears in the volume and survives a restart.
  check DK-09 "database file /data/openresus.sqlite exists in the volume" \
    docker exec "$name" test -s /data/openresus.sqlite
  local created code
  created="$(curl --silent --request POST --header 'content-type: application/json' \
    --data '{"allowedDevices":["monitor-l15"]}' "${base_url}/api/sessions")"
  code="$(sed -n 's/.*"sessionCode":"\([^"]*\)".*/\1/p' <<<"$created")"
  if [ -n "$code" ]; then
    pass DK-09 "session ${code} created through the API"
  else
    fail DK-09 "no session created: ${created:0:120}"
    return
  fi
  local stop_started stop_seconds exit_code
  stop_started="$(date +%s)"
  docker stop --time "$STOP_TIMEOUT_SECONDS" "$name" >/dev/null
  stop_seconds=$(($(date +%s) - stop_started))
  exit_code="$(docker inspect --format '{{.State.ExitCode}}' "$name")"
  check_equal DK-03 "exit code after SIGTERM (clean shutdown, stopped in ${stop_seconds} s)" "0" "$exit_code"
  docker start "$name" >/dev/null
  port="$(host_port_of "$name")"
  base_url="http://127.0.0.1:${port}"
  if wait_http "${base_url}/api/health"; then
    check_equal DK-09 "session ${code} still exists after the restart" "200" \
      "$(http_status "${base_url}/api/sessions/${code}/public")"
  else
    fail DK-09 "the container did not answer after the restart"
  fi
}

test_platform "$host_arch"
test_platform "$other_arch"

if [ "$failures" -eq 0 ]; then
  echo "test.sh: all checks passed"
else
  echo "test.sh: ${failures} check(s) failed"
  exit 1
fi
