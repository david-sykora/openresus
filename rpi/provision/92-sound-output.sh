#!/usr/bin/env bash
# Runs in the image chroot. Sets the default sound output and its volume (PI-14): with
# SOUND_CARD in local.env, /etc/asound.conf names that ALSA card as the default; with SOUND_MIXER_CONTROL
# and SOUND_MIXER_DB a udev rule and a oneshot unit set the volume every time the card appears, after the
# ALSA state restore. It does nothing unless OPENRESUS_SOUND_CARD is set (the values were validated by
# build.sh and are checked again below).
set -euo pipefail

card="${OPENRESUS_SOUND_CARD:-}"
control="${OPENRESUS_SOUND_CONTROL:-}"
db="${OPENRESUS_SOUND_DB:-}"
files=/tmp/openresus-files
# "&" in a replacement text must stay literal.
shopt -u patsub_replacement 2>/dev/null || true

if [ -z "$card" ]; then
  [ -z "$control" ] && [ -z "$db" ] || { echo "92-sound-output.sh: a mixer setting without a sound card" >&2; exit 1; }
  exit 0
fi
[[ "$card" =~ ^[A-Za-z][A-Za-z0-9_]{0,14}$ ]] || { echo "92-sound-output.sh: the card id is not an ALSA card id" >&2; exit 1; }

# Installs a template with the card (and, when given, the control and the volume) filled in.
# Arguments: template-file target-file
fill_in() {
  local text
  text="$(cat "$1")"
  text="${text//@CARD@/"$card"}"
  text="${text//@CONTROL@/"$control"}"
  text="${text//@DB@/"$db"}"
  printf '%s\n' "$text" >"$2"
  chown root:root "$2"
  chmod 0644 "$2"
  if grep -q '@[A-Z_]*@' "$2"; then
    echo "92-sound-output.sh: a placeholder was not filled in in $2" >&2
    exit 1
  fi
}

fill_in "$files/alsa/asound.conf.template" /etc/asound.conf
echo "92-sound-output.sh: /etc/asound.conf names the ALSA card $card as the default"

if [ -n "$control" ]; then
  [[ "$control" =~ ^[A-Za-z0-9._-]([A-Za-z0-9\ ._-]{0,42}[A-Za-z0-9._-])?$ ]] || { echo "92-sound-output.sh: the mixer control name is not valid" >&2; exit 1; }
  [[ "$db" =~ ^-?[0-9]+(\.[0-9]{1,2})?$ ]] || { echo "92-sound-output.sh: the volume is not a number of dB" >&2; exit 1; }
  install -d -m 0755 -o root -g root /etc/udev/rules.d /etc/systemd/system
  fill_in "$files/udev/99-openresus-sound-volume.rules.template" /etc/udev/rules.d/99-openresus-sound-volume.rules
  fill_in "$files/systemd/openresus-sound-volume.service.template" /etc/systemd/system/openresus-sound-volume.service
  echo "92-sound-output.sh: the volume of $card is set to ${db} dB (control $control) whenever the card appears"
fi
