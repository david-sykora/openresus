#!/usr/bin/env bash
# Runs inside the app build container (sourced by build-inputs-container.sh, not on the host): the
# checks of the commit that an image is built from (PI-03). They need git, which the tools container
# of the static suite does not have, and no image. Needs check.sh, static-checks-repo.sh
# (local_env_text) and /rpi (the rpi/ directory of the repository, read-only). Every function is one
# check body.

REF_REPO=/tmp/ref-repo

# Makes a repository of three commits in REF_REPO: the first on the branch "first-branch", the second
# tagged "v-second", the third (HEAD) on "main". Sets REF_FIRST, REF_SECOND and REF_THIRD.
make_ref_repository() {
  rm -rf "$REF_REPO"
  mkdir -p "$REF_REPO"
  git -C "$REF_REPO" init --quiet --initial-branch=main
  local commit=(git -C "$REF_REPO" -c user.name=test -c user.email=test@example.invalid commit --quiet --allow-empty --message)
  "${commit[@]}" first
  REF_FIRST="$(git -C "$REF_REPO" rev-parse HEAD)"
  git -C "$REF_REPO" branch first-branch
  "${commit[@]}" second
  REF_SECOND="$(git -C "$REF_REPO" rev-parse HEAD)"
  git -C "$REF_REPO" tag v-second
  "${commit[@]}" third
  REF_THIRD="$(git -C "$REF_REPO" rev-parse HEAD)"
}

# Prints the commit that resolve-ref.sh finds for a ref in REF_REPO. Argument: ref
resolve() {
  bash /rpi/lib/resolve-ref.sh "$1" "$REF_REPO"
}

check_ref_resolution() {
  make_ref_repository
  expect_eq "HEAD, the default" "$REF_THIRD" "$(resolve HEAD)"
  expect_eq "a branch" "$REF_FIRST" "$(resolve first-branch)"
  expect_eq "a tag" "$REF_SECOND" "$(resolve v-second)"
  expect_eq "an expression" "$REF_SECOND" "$(resolve 'HEAD~1')"
  expect_eq "a full hash" "$REF_FIRST" "$(resolve "$REF_FIRST")"
  expect_eq "an abbreviated hash" "$REF_SECOND" "$(resolve "${REF_SECOND:0:10}")"
}

check_ref_refused() {
  make_ref_repository
  local value out
  for value in no-such-branch 0000000000000000000000000000000000000000 -x "a b" 'a;b' ""; do
    out="$(resolve "$value" 2>&1)" && { echo "the ref '$value' was accepted: $out"; return 1; }
    expect_match "message for the ref '$value'" "resolve-ref\\.sh: .*(not a commit|not a usable git ref)" "$out"
  done
}

# build.sh passes HEAD to the app build when --ref is not given, and the given ref otherwise (the
# step that runs the app build is the only one that is observed: `docker` is a stand-in that writes
# down its arguments and stops there).
build_ref_seen() {
  local clone=/tmp/ref-build-clone bin=/tmp/stub-bin log=/tmp/stub-docker.log out=/tmp/stub-out line
  local copy="$clone/rpi"
  rm -rf "$clone" "$bin" "$out" "$log"
  # A clone in the sense of build.sh: a folder with .git and rpi/ (only what build.sh reads is copied).
  mkdir -p "$copy" "$clone/.git" "$bin" "$out"
  cp -a /rpi/build.sh /rpi/lib /rpi/versions.env "$copy/"
  printf 'enabled\nflags: F\n' >/tmp/stub-binfmt
  cat >"$bin/docker" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$STUB_DOCKER_LOG"
case "$*" in
  *app-build.sh*) exit 1 ;;
  *base.img.sha256*) printf '%064d\n' 0 >"$STUB_WORK_DIR/base.img.sha256" ;;
esac
exit 0
STUB
  chmod +x "$bin/docker"
  printf '%s\n' "$(local_env_text)" >/tmp/test-local.env
  PATH="$bin:$PATH" STUB_DOCKER_LOG="$log" STUB_WORK_DIR="$out/work" BINFMT_HANDLER=/tmp/stub-binfmt \
    "$copy/build.sh" --local-env /tmp/test-local.env --out-dir "$out" "$@" >/dev/null 2>&1 || true
  line="$(grep -F 'app-build.sh' "$log" || true)"
  [ -n "$line" ] || { echo "build.sh never started the app build; the stand-in saw:"; cat "$log"; return 1; }
  sed -n 's|.*app-build\.sh \([^ ]*\) /work/app.*|\1|p' <<<"$line"
}

check_build_default_ref() {
  expect_eq "the ref that build.sh gives the app build by default" HEAD "$(build_ref_seen)"
}

check_build_explicit_ref() {
  expect_eq "the ref of --ref" v-second "$(build_ref_seen --ref v-second)"
  expect_eq "a commit hash of --ref" "$(printf 'a%.0s' {1..40})" "$(build_ref_seen --ref "$(printf 'a%.0s' {1..40})")"
}

run_ref_checks() {
  check PI-03 "resolve-ref.sh turns HEAD, a branch, a tag, an expression and a hash into the full commit hash" check_ref_resolution
  check PI-03 "resolve-ref.sh refuses an unknown ref, a hash that is no commit and a ref that git would read as an option" check_ref_refused
  check PI-03 "build.sh builds HEAD, the checked-out commit, when --ref is not given" check_build_default_ref
  check PI-03 "build.sh builds the commit that --ref names" check_build_explicit_ref
}
