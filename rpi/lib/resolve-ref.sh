#!/usr/bin/env bash
# Runs inside the app build container (not on the host): turns the ref that rpi/build.sh was given
# (HEAD, the checked-out commit, unless --ref names another) into the full hash of the commit it
# names (PI-03), so that the image always records one exact commit. A branch, a tag, an abbreviated
# or a full hash and expressions such as HEAD~1 are accepted; a ref that names no commit stops the
# build with a message. Prints the 40-character hash and nothing else on stdout.
# Arguments: ref repository-directory
set -euo pipefail

ref="$1"
repository="$2"

# A ref that starts with "-" would be read as an option by git; build.sh checks the same.
if [[ ! "$ref" =~ ^[A-Za-z0-9][A-Za-z0-9._/@~^+-]*$ ]]; then
  echo "resolve-ref.sh: '${ref:0:60}' is not a usable git ref (letters, digits and . _ / @ ~ ^ + - only, no leading -)" >&2
  exit 1
fi
commit="$(git -c "safe.directory=$repository" -C "$repository" rev-parse --verify --quiet --end-of-options "${ref}^{commit}" || true)"
if [[ ! "$commit" =~ ^[0-9a-f]{40}$ ]]; then
  echo "resolve-ref.sh: '$ref' is not a commit of this repository (see --ref in rpi/README.md)" >&2
  exit 1
fi
printf '%s\n' "$commit"
