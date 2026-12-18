#!/usr/bin/env bash
# Check helpers of the image test suites: one line per check that starts with the
# requirement ID, a summary, and small assertions that name what is wrong. Sourced by the scripts
# that run the checks (inside the tools container or on the host); it sets no shell options.
#
# A check body runs in a subshell with `set -e`, so the first failing command fails the check. That
# only works while the caller does not use `set -e` itself (bash ignores it for commands in a
# condition), so the scripts that source this file use `set -uo pipefail` and call `check` as a
# plain command.

# File descriptor 3 is the real standard output, so that notes show even inside a passing check.
exec 3>&1

CHECK_TOTAL=0
CHECK_FAILED=0
CHECK_OK_IDS=" "

# Runs one check and prints its line. Arguments: requirement-id description command [args...]
# Output of the command is shown (indented, first 12 lines) only when the check fails.
check() {
  local id="$1" description="$2" status=0 detail
  shift 2
  CHECK_TOTAL=$((CHECK_TOTAL + 1))
  detail="$(mktemp)"
  # Not in a condition or after || : bash would ignore set -e there.
  (
    set -e
    "$@"
  ) >"$detail" 2>&1
  status=$?
  if [ "$status" -eq 0 ]; then
    printf '%s %s: ok\n' "$id" "$description"
    case "$CHECK_OK_IDS" in *" $id "*) ;; *) CHECK_OK_IDS="$CHECK_OK_IDS$id " ;; esac
  else
    CHECK_FAILED=$((CHECK_FAILED + 1))
    printf '%s %s: FAIL\n' "$id" "$description"
    sed -e 's/^/    /' "$detail" | head -n 12
  fi
  rm -f "$detail"
  return 0
}

# Records a failed check without running a body, for a step that could not even start. Arguments:
# requirement-id description message
check_fail() {
  CHECK_TOTAL=$((CHECK_TOTAL + 1))
  CHECK_FAILED=$((CHECK_FAILED + 1))
  printf '%s %s: FAIL\n    %s\n' "$1" "$2" "$3"
}

# Prints a note line (visible also while a check passes). Arguments: text
note() {
  printf 'NOTE %s\n' "$*" >&3
}

# Prints the summary and the requirement IDs that had at least one passing check; returns 1 when a
# check failed. Argument: suite name
check_summary() {
  printf '\n%s: %s checks, %s failed\n' "$1" "$CHECK_TOTAL" "$CHECK_FAILED"
  printf '%s: requirement IDs with a passing check:%s\n' "$1" "${CHECK_OK_IDS% }"
  [ "$CHECK_FAILED" -eq 0 ]
}

# ---- assertions (each prints what is wrong and returns 1) ---------------------------------------

# Fails unless the two strings are equal. Arguments: what expected actual
expect_eq() {
  [ "$2" = "$3" ] || { printf '%s: expected [%s], got [%s]\n' "$1" "$2" "$3"; return 1; }
}

# Fails unless the file holds the line exactly. Arguments: file line
expect_line() {
  [ -f "$1" ] || { printf '%s: file is missing\n' "$1"; return 1; }
  grep -Fxq -- "$2" "$1" || { printf '%s: line not found: %s\n' "$1" "$2"; return 1; }
}

# Fails unless the file contains the fixed text somewhere. Arguments: file text
expect_text() {
  [ -f "$1" ] || { printf '%s: file is missing\n' "$1"; return 1; }
  grep -Fq -- "$2" "$1" || { printf '%s: text not found: %s\n' "$1" "$2"; return 1; }
}

# Fails when the file contains a match of the extended regular expression. Arguments: file regex
expect_no_match() {
  [ -f "$1" ] || { printf '%s: file is missing\n' "$1"; return 1; }
  if grep -Eq -- "$2" "$1"; then
    printf '%s: unexpected match of %s: %s\n' "$1" "$2" "$(grep -E -- "$2" "$1" | head -n 3)"
    return 1
  fi
}

# Fails unless the string matches the extended regular expression. Arguments: what regex actual
expect_match() {
  [[ "$3" =~ $2 ]] || { printf '%s: [%s] does not match %s\n' "$1" "$3" "$2"; return 1; }
}
