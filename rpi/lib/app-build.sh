#!/usr/bin/env bash
# Runs inside the app build container (not on the host): builds the production bundle of OpenResus
# from a git commit (PI-03). The ref is resolved to one full commit hash first
# (lib/resolve-ref.sh); `git archive` writes the committed files of that commit into an empty
# directory, so uncommitted changes of the working tree are never shipped. Then it runs
# `pnpm install --frozen-lockfile`, `pnpm build` and `pnpm build:server` and copies the result to
# the output directory: server/ (the bundle), migrations/, web/ (the web build) and the licence files
# of the build, which the provisioning installs under /opt/openresus/<version>/.
# Arguments: ref output-directory (the ref is HEAD, the checked-out commit, unless build.sh --ref names another)
# Environment: PNPM_STORE (package store, kept between builds)
set -euo pipefail

ref="$1"
output="$2"
source_dir="$(mktemp -d)"

commit="$(bash "$(dirname "${BASH_SOURCE[0]}")/resolve-ref.sh" "$ref" /repo)"
if [ -n "$(GIT_OPTIONAL_LOCKS=0 git -c safe.directory=/repo -C /repo status --porcelain --untracked-files=no 2>/dev/null || true)" ]; then
  echo "app-build.sh: note: the working tree has uncommitted changes; the image holds the committed files of $commit only" >&2
fi
echo "app-build.sh: building commit $commit (ref $ref)"
git -c safe.directory=/repo -C /repo archive --format=tar "$commit" | tar -x -C "$source_dir"
cd "$source_dir"

# The commit must have the production build; fail with a clear message if it does not.
grep -q '"build:server"' package.json || {
  echo "app-build.sh: commit $commit has no 'build:server' script, so the production build is missing" >&2
  exit 1
}

# HUSKY=0: the `prepare` script must not touch git hooks in a directory without a repository.
export CI=true HUSKY=0 COREPACK_ENABLE_DOWNLOAD_PROMPT=0
export npm_config_store_dir="${PNPM_STORE:?}"
mkdir -p "$HOME/bin"
# pnpm comes from the `packageManager` field of package.json, through corepack.
corepack enable --install-directory "$HOME/bin"
export PATH="$HOME/bin:$PATH"

pnpm install --frozen-lockfile
pnpm build
pnpm build:server

rm -rf "$output"
mkdir -p "$output"
cp -a dist/server "$output/server"
cp -a dist/migrations "$output/migrations"
cp -a apps/web/dist "$output/web"
# The image must not be shipped without the licence texts of what it contains.
for file in LICENSE OFL.txt THIRD-PARTY-NOTICES.txt; do
  [ -s "dist/$file" ] || {
    echo "app-build.sh: the build of commit $commit wrote no dist/$file" >&2
    exit 1
  }
  cp -a "dist/$file" "$output/$file"
done
for file in LICENSE.txt THIRD-PARTY-NOTICES.txt; do
  [ -s "$output/web/$file" ] || {
    echo "app-build.sh: the web build of commit $commit has no $file" >&2
    exit 1
  }
done

version="$(node -p "require('./package.json').version")"
{
  echo "commit=$commit"
  echo "version=$version"
} >"$output/../app.info"
echo "built OpenResus $version from $commit"
