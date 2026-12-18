#!/usr/bin/env bash
# Builds the OpenResus container image for linux/amd64 and linux/arm64 with docker buildx
# (ADR 0025, decision 7; docs in docker/README.md). To run OpenResus you do not need it: the image is
# published as openresus/openresus. `--load` puts your own build into your own Docker engine.
#
# Needs, on the host: bash, git (a clone of the repository, not an archive: the image records the
# commit), node (it reads the version from package.json) and docker with the buildx plugin. The
# script checks them first and says which one is missing. The build itself runs in Docker and
# downloads the base image and the npm packages (the network is needed).
#
# Run it from anywhere; the build context is always the repository root. Without arguments it
# prints the usage and builds nothing. Pushing (--push, after `docker login`) is for whoever owns the
# repository on the registry.
#
# Environment:
#   IMAGE_REPO        repository name, default openresus/openresus
#   IMAGE_SOURCE      URL of the source code for the OCI label, default the public repository
#   IMAGE_TAG_SUFFIX  appended to every tag, for local test images (docker/test.sh); never pushed
#   BUILDX_BUILDER    buildx builder to use (docker buildx ls); default: the current one
#   BUILDX_GIT_INFO   default false: the provenance then records no git remote; the OCI labels
#                     already name the source and the revision

set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

DEFAULT_PLATFORMS="linux/amd64,linux/arm64"
DEFAULT_SOURCE="https://github.com/david-sykora/openresus"

IMAGE_REPO="${IMAGE_REPO:-openresus/openresus}"
IMAGE_SOURCE="${IMAGE_SOURCE:-$DEFAULT_SOURCE}"
IMAGE_TAG_SUFFIX="${IMAGE_TAG_SUFFIX:-}"

usage() {
  cat <<'USAGE'
Usage: docker/build.sh [--build] [--platform <list>] [--load] [--push]

  --build            build for linux/amd64 and linux/arm64 and keep nothing (checks the build)
  --platform <list>  platforms to build, comma separated (default linux/amd64,linux/arm64)
  --load             load a single-platform build into the local Docker engine (for tests);
                     without --platform it builds for the platform of this machine
  --push             push the multi-platform manifest to the registry of IMAGE_REPO; refused unless the
                     platforms are the default two, the working tree is clean and HEAD has the tag
                     v<version>. Needs `docker login` and a repository that you own.
  -h, --help         show this text

Tags: <version>, <major>.<minor> and latest, from the version in package.json (with --load they are
names in your local engine only).
Environment: IMAGE_REPO (repository name, default openresus/openresus), IMAGE_SOURCE (default the
public repository, the OCI source label), BUILDX_BUILDER,
IMAGE_TAG_SUFFIX (appended to every tag, for local test images; refused with --push).
USAGE
}

fail() {
  echo "build.sh: $*" >&2
  exit 1
}

# Prints and runs one step, so the log shows exactly what happened.
step() {
  echo "+ $*"
  "$@"
}

# Stops with a message unless the command exists. Arguments: command, what the script needs it for
need() {
  command -v "$1" >/dev/null 2>&1 || fail "'$1' is not installed or not on PATH ($2)"
}

if [ "$#" -eq 0 ]; then
  usage
  exit 2
fi

platforms=""
load=false
push=false
while [ "$#" -gt 0 ]; do
  case "$1" in
    --build) ;; # the default: build and keep nothing
    --platform)
      [ "$#" -ge 2 ] || fail "--platform needs a value"
      platforms="$2"
      shift
      ;;
    --platform=*) platforms="${1#--platform=}" ;;
    --load) load=true ;;
    --push) push=true ;;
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

need git "the image records the commit it was built from"
git rev-parse --git-dir >/dev/null 2>&1 ||
  fail "this is not a git clone (an archive of the files is not enough: the image records the commit); clone the repository"
need node "it reads the version from package.json"
need docker "it runs the build"
docker buildx version >/dev/null 2>&1 ||
  fail "docker buildx is not available (install the buildx plugin of Docker, see docker/README.md)"

version="$(node -p "require('./package.json').version")"
if ! [[ "$version" =~ ^([0-9]+)\.([0-9]+)\.[0-9]+$ ]]; then
  fail "version '$version' in package.json is not <major>.<minor>.<patch>"
fi
minor_tag="${BASH_REMATCH[1]}.${BASH_REMATCH[2]}"

if [ "$load" = true ] && [ "$push" = true ]; then
  fail "--load and --push cannot be combined"
fi

host_platform() {
  case "$(uname -m)" in
    x86_64 | amd64) echo "linux/amd64" ;;
    aarch64 | arm64) echo "linux/arm64" ;;
    *) fail "unsupported host architecture '$(uname -m)'; pass --platform" ;;
  esac
}

if [ -z "$platforms" ]; then
  if [ "$load" = true ]; then
    platforms="$(host_platform)"
  else
    platforms="$DEFAULT_PLATFORMS"
  fi
fi
if [ "$load" = true ] && [[ "$platforms" == *,* ]]; then
  fail "--load needs a single platform (the local engine holds one platform per tag); use --platform"
fi

revision="$(git rev-parse HEAD)"

if [ "$push" = true ]; then
  [ -z "$IMAGE_TAG_SUFFIX" ] || fail "--push refused: IMAGE_TAG_SUFFIX is for local test images"
  [ "$platforms" = "$DEFAULT_PLATFORMS" ] ||
    fail "--push refused: it pushes the multi-platform manifest (${DEFAULT_PLATFORMS}), not '${platforms}'"
  [ -z "$(git status --porcelain)" ] ||
    fail "--push refused: the working tree is not clean (commit or stash first)"
  git tag --points-at HEAD | grep -qxF "v${version}" ||
    fail "--push refused: HEAD has no tag v${version} (git tag v${version} on the release commit)"
fi

tags=("${version}" "${minor_tag}" "latest")
tag_args=()
for tag in "${tags[@]}"; do
  tag_args+=(--tag "${IMAGE_REPO}:${tag}${IMAGE_TAG_SUFFIX}")
done

if [ "$push" = true ]; then
  output=(--push)
elif [ "$load" = true ]; then
  output=(--load)
else
  output=(--output type=cacheonly)
fi

export BUILDX_GIT_INFO="${BUILDX_GIT_INFO:-false}"

builder=()
if [ -n "${BUILDX_BUILDER:-}" ]; then
  builder=(--builder "$BUILDX_BUILDER")
fi

created="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

echo "build.sh: ${IMAGE_REPO} ${version} (${revision:0:12}) for ${platforms}"
started="$(date +%s)"
step docker buildx build \
  ${builder[@]+"${builder[@]}"} \
  --file docker/Dockerfile \
  --platform "$platforms" \
  --build-arg "IMAGE_VERSION=${version}" \
  --build-arg "IMAGE_REVISION=${revision}" \
  --build-arg "IMAGE_SOURCE=${IMAGE_SOURCE}" \
  --build-arg "IMAGE_CREATED=${created}" \
  "${tag_args[@]}" \
  "${output[@]}" \
  .
echo "build.sh: done in $(($(date +%s) - started)) s"

if [ "$push" = true ]; then
  step docker buildx imagetools inspect "${IMAGE_REPO}:${version}"
fi
