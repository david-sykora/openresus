# 0027 Optional local customisation of the Raspberry Pi image

Status: accepted (2026-12-13)

## Context

ADR 0025 made `rpi/build.sh` build one appliance image whose only local inputs are the
administrator's SSH key and the access point (`rpi/local.env`, every key required, git-ignored).
Some hardware needs changes that fit only that hardware, for example:

- a resistive USB touch monitor that reports itself as an absolute mouse with a mirrored X axis; a
  udev rule that sets the libinput calibration matrix for that USB device fixes it;
- speakers on a USB sound card while the Pi's default card is the headphone jack; an
  `/etc/asound.conf` that names the card by its ALSA id and a mixer volume in dB fixes it.

Done by hand over SSH, both are lost on the next reflash. Every user should be able to make such
changes for their own hardware without editing tracked files, and the image builder should apply
them.

## Decision

1. **Two layers, both optional, both in git-ignored local inputs.**
   - **Typed options** in `rpi/local.env` for the known needs: `TOUCH_CALIBRATION_DEVICE` and
     `TOUCH_CALIBRATION_MATRIX` (a USB `vendor:product` match and the six numbers of the libinput
     calibration matrix), and `SOUND_CARD`, `SOUND_MIXER_CONTROL`, `SOUND_MIXER_DB` (the ALSA card
     id of the default output and an optional mixer volume in dB). They are validated like the
     required keys: a wrong value stops the build with a message that names the key.
   - **A custom folder** named by the optional key `CUSTOM_DIR` (git ignores the suggested
     location `rpi/custom/`), for needs that have no typed option. Files under its `files/` are
     copied over the image root. Its `provision/NN-*.sh` hooks run as root in the build chroot,
     after the built-in provisioning scripts and before the release file and the clean-up.
2. **No customisation means today's image.** Without the new keys the build installs exactly the
   files it installs today; the customisation code paths write nothing.
3. **The image says what was customised.** `/etc/openresus-image-release` and the manifest record
   which customisations were applied (the option values, which hold no secret, and the relative
   paths and sha256 of the custom files and hooks), never a secret and never the content of a
   custom file. Nothing of them is a secret in `build.log` either.
4. **Calibration helper.** Every image carries a touch calibration helper that the administrator
   runs over SSH: it shows a target page in the kiosk, records the raw taps, fits the matrix,
   prints the `local.env` lines and can install the same udev rule on the running Pi. It is part
   of the base image (an administrator needs it before any calibration exists), so it is the one
   intended difference between an uncustomised image with this decision and one without it.

## Consequences

- A user adapts the image to their display, touch device and sound output without forking the
  repository; the values from a calibration on the Pi go into the next build.
- Hooks run as root in the chroot and can change anything. That is the point, and it is the user's
  responsibility: the README says so, the hooks get none of the secrets of `local.env` in their
  environment, and their output goes to `build.log` like the rest of the provisioning.
- The static image suite checks both an uncustomised and a customised image; the build and its
  tests stay outside `pnpm gate` and CI (ADR 0025).
- New typed options can be added later the same way; a need that only one user has stays a hook.
- ADR 0025 stays in force; this ADR extends its build inputs.
