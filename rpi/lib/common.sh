#!/usr/bin/env bash
# Shared helpers of rpi/build.sh: messages and a step timer (PI-01).
# This file is sourced, never run. It sets no shell options; the caller does.

# Prints a message to stdout.
log() {
  printf '%s\n' "$*"
}

# Prints an error to stderr and stops the build.
fail() {
  printf 'build.sh: %s\n' "$*" >&2
  exit 1
}

# Prints a section heading with the time since the start of the build.
section() {
  printf '\n== %s (%ss since start) ==\n' "$*" "$((SECONDS - BUILD_STARTED_AT))"
}

# Prints and runs one command, so the log shows what happened. Secrets are never passed as
# arguments, only through --env-file, so nothing sensitive is printed here.
step() {
  printf '+ %s\n' "$*"
  "$@"
}

# Stops the build unless the named command exists on the host. Arguments: command, reason
require_command() {
  command -v "$1" >/dev/null 2>&1 || fail "'$1' is not installed or not on PATH ($2)"
}
