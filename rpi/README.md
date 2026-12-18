# OpenResus Raspberry Pi 4 appliance image

This directory builds a flashable image for a Raspberry Pi 4 that works as an offline OpenResus
appliance (ADR 0025). Booted on a Pi 4 with a display, the image:

- opens its own Wi-Fi access point;
- runs the OpenResus server;
- shows the OpenResus home page full screen in a kiosk browser;
- accepts SSH only for one administrator, with a key.

OpenResus is a training tool, not a medical device, and must not be used for patient care.

**No prebuilt image is published.** You build the image yourself, from a clone of this repository,
and the build is yours: your SSH key, your Wi-Fi name and password and your Wi-Fi country go into
it.

The build is one script, `rpi/build.sh`. It needs Docker and nothing else, besides one binfmt
registration. Its inputs are in two files:

- `rpi/versions.env` pins every input except the OpenResus commit, which is the one you have checked
  out;
- `rpi/local.env`, which git ignores, holds the secrets and local choices.

The way from a clone to a running appliance follows the sections below: "Host prerequisites",
"`local.env`", "Build", "Flashing and first boot", "Connecting a tablet".

## Overview

```
                               Raspberry Pi 4 (image openresus-rpi4-<version>)
  +-----------------------------------------------------------------------------------------+
  |  display (HDMI)                                                                         |
  |     ^                                                                                   |
  |  kiosk.service  -- user "kiosk" -- cage (Wayland) -- Chromium --> http://localhost/     |
  |                                                            |                            |
  |  openresus.service -- user "openresus" -- node, port 80 <--+   /var/lib/openresus       |
  |         ^  serves the web app, /api and Socket.IO              (SQLite database)        |
  |         |                                                                               |
  |  NetworkManager hotspot "wlan0": 10.42.0.1/24, DHCP + DNS      avahi: openresus.local   |
  |         ^                                                                               |
  |  sshd -- only user "administrator", key only, sudo without password (port 22)           |
  +---------|-------------------------------------------------------------------------------+
            | Wi-Fi (WPA2, SSID, password and country from local.env)
            v
   tablets and laptops:  http://10.42.0.1   or   http://openresus.local
```

| Part             | What                                                                                                                                                                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base             | Raspberry Pi OS Lite arm64 (Trixie), pinned by URL and sha256; customised in a chroot with qemu-user by Packer and the `packer-builder-arm` plugin                                                                                                         |
| App              | `/opt/openresus/<OpenResus version>/` (`server/bin/main.mjs`, `migrations/`, `web/`, the licence files `LICENSE`, `THIRD-PARTY-NOTICES.txt` and `OFL.txt`), link `/opt/openresus/current`; Node in `/opt/node/<version>/`, linked as `/usr/local/bin/node` |
| Users            | `root` locked; `administrator` (uid 1000, SSH key, sudo without password); `openresus` runs the server; `kiosk` runs the kiosk; the last two have no login and no sudo                                                                                     |
| Services         | `openresus.service`, `kiosk.service`, `NetworkManager`, `avahi-daemon`, `ssh`, `fake-hwclock`                                                                                                                                                              |
| Network          | access point only: no uplink, the wired port is not configured, and a firewall rule drops everything that would be forwarded from the access point (no NAT, no routing)                                                                                    |
| Not in the image | no first-boot wizard, no cloud-init, no reverse proxy, no HTTPS, no updates over the air, no read-only root file system, no web analytics (the appliance is offline and sets none of the `ANALYTICS_` variables)                                           |

Raspberry Pi OS packages come from the OS repositories and cannot be pinned (they offer no
snapshots), so two builds of the same commit can differ in the versions of the Debian packages.
Every build records the installed packages in the manifest instead.

## Host prerequisites

The build is made for a Linux x86-64 host; other hosts are not supported or tested.
It needs:

- **bash 4 or newer** and **Docker** (the engine, with permission to run containers). Nothing else is
  installed on the host: Packer, the plugin, Node, pnpm and git run in containers.
- **Privileged containers.** Packer maps the image to loop devices and mounts it, so the build
  container runs with `--privileged` and `/dev` mounted. A host that forbids this (rootless Docker,
  some managed CI runners) cannot build the image.
- **The arm64 binfmt registration.** The chroot runs arm64 programs under qemu-user through the
  kernel's `binfmt_misc`, so the host needs the `qemu-aarch64` entry (enabled, with the `F` flag).
  Register it once (it is lost on reboot):

  ```
  docker run --privileged --rm tonistiigi/binfmt@sha256:400a4873b838d1b89194d982c45e5fb3cda4593fbfd7e08a02e76b03b21166f0 --install arm64
  ```

  `build.sh` checks `/proc/sys/fs/binfmt_misc/qemu-aarch64` first and prints this command when the
  entry is missing. It never changes the registration itself.

- About **20 GB of free disk space**, and an internet connection for the first build (downloads are
  cached in `rpi/cache/`). The memory the build needs has not been measured.
- The OpenResus repository as a normal git clone: a folder with `.git`, not an archive of the files
  and not a worktree.

## `local.env`

Copy `rpi/local.env.example` to `rpi/local.env` and fill it in. The file is read as data (`KEY=value`
lines, no quotes, no shell code), every key of the table below must be present, and nothing in it is
committed. The optional keys that adapt the image to your own hardware are in "Customising the
image".

| Key                         | Meaning                                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------- |
| `ADMIN_SSH_PUBLIC_KEY_FILE` | path of the administrator's public key file (`ssh-ed25519`, `ecdsa-sha2-*` or `ssh-rsa`) |
| `AP_SSID`                   | name of the Wi-Fi network, 1 to 32 bytes, not the placeholder of the example file        |
| `AP_PASSWORD`               | WPA2 password, 8 to 63 printable ASCII characters, not the placeholder of the example    |
| `AP_BAND`                   | `bg` (2.4 GHz, the default) or `a` (5 GHz)                                               |
| `AP_CHANNEL`                | 1 to 13 for `bg` (default 6); 36, 40, 44, 48, 149, 153, 157, 161 or 165 for `a`          |
| `WIFI_COUNTRY`              | two-letter country code in capital letters, for example `DE`, `GB` or `US`; no default   |

`rpi/build.sh --check` validates `local.env` and `versions.env` without Docker. A wrong value stops
the build with a message that names the key, for example
`build.sh: local.env: AP_PASSWORD must be 8 to 63 characters (got 7)`.

**The image contains the Wi-Fi password.** The SSID and the password are written to a root-only
NetworkManager file (mode 0600) in the image. Treat the image like the password.

**The Wi-Fi country is required and has no default.** It is the ISO 3166-1 two-letter code of the
country where the Pi is used. It becomes the regulatory domain of the radio
(`cfg80211.ieee80211_regdom` on the kernel command line of the image), which decides which channels
and how much power are allowed there. A wrong country can make the access point illegal in the place
where you use it, or invisible, so the build stops until you have chosen one: the example file holds
a placeholder that is refused. The check accepts any two capital letters and does not know which
countries the Pi's regulatory database lists; `iw reg get` on the Pi shows the domain that is in
force.

**The channel check follows the band, not the country.** `AP_CHANNEL` is checked against the channels
of the band (1 to 13 for `bg`; the 5 GHz channels that need no radar detection for `a`). Which of
them your country allows is not checked: choose one that it allows. Channel 6 on `bg` is allowed in
nearly every country; channels 12 and 13 are not allowed everywhere (for example not in North
America), and the 5 GHz channels differ from country to country.

## Build

```
rpi/build.sh                   # reads rpi/local.env, builds the checked-out commit, writes rpi/out/
rpi/build.sh --check           # only validate the inputs
rpi/build.sh --ref REF         # build another commit of this clone: a branch, a tag or a commit hash
rpi/build.sh --local-env FILE  # another secrets file (for tests)
rpi/build.sh --out-dir DIR     # another output directory
```

The build never asks a question. With the downloads cached it takes about four minutes on a 32-core
host (measured: 226 s, of which the provisioning under qemu-user emulation, mostly the installation
of the browser, is about 140 s and the compression about 45 s). The first build adds the downloads.
The image is about 4 GiB raw and about 800 MB compressed.

`rpi/test/lint.sh` runs shellcheck on every script and `packer validate` on the template without
building anything.

### Which commit is built

Without `--ref` the app in the image is built from the commit that this clone has checked out
(`HEAD`). With `--ref` it is the commit that a branch, a tag or a hash of this clone names. Nothing
in `rpi/` pins a commit.

The build takes the committed files with `git archive`, so files that you changed and did not commit
are never in the image; `build.sh` says so when it sees such changes.

### Steps

All steps run in Docker, one container image per tool:

1. Validate `versions.env` and `local.env`; check Docker and the binfmt handler.
2. Download the base image and the Node tarball into `rpi/cache/`, check their sha256 (a different hash
   stops the build), decompress the base image and grow its root partition to `IMAGE_SIZE`.
3. Build OpenResus from the checked-out commit, or from `--ref`: `git archive` into an empty directory,
   `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm build:server`.
4. Packer copies the image, mounts it, and runs `rpi/provision/NN-*.sh` in the chroot, in numeric
   order, one concern per script: packages, first boot, users, SSH, Node, app, network, time, kiosk,
   the optional customisations (touch calibration, sound output, custom files, custom hooks), release
   file and cleanup.
5. Compress the image and write the checksum and the manifest.

### Outputs

In `rpi/out/` (git ignores it), where `<version>` is `<OpenResus version>-r<N>`:

| File                                     | Content                                                                 |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| `openresus-rpi4-<version>.img.xz`        | the image, xz compressed                                                |
| `openresus-rpi4-<version>.img.xz.sha256` | `sha256sum` line of the file above                                      |
| `openresus-rpi4-<version>.manifest.txt`  | all pins, the git commit, the size and hash, and `dpkg -l` of the image |
| `build.log`                              | the log of the last build (never holds a secret)                        |

The image records what was built. `/etc/openresus-image-release` holds:

- `GIT_COMMIT`, the full 40-character hash;
- `IMAGE_VERSION`, the `version` of that commit's `package.json`, then `-r` and the revision;
- the build date and the pins;
- one line per customisation, only when you customised the image ("What is recorded").

The manifest has the commit and the version too, as `git commit:` and `version:`.

### What the build downloads

Nothing is installed on the host, but these come from the network. The files are cached in
`rpi/cache/`, the container images in the Docker engine.

| What                                                                                                                                                | From                                                                            | Checked by                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Raspberry Pi OS Lite arm64 image (`.img.xz`)                                                                                                        | the URL `BASE_IMAGE_URL` of `versions.env` (the Raspberry Pi servers)           | its sha256 (`BASE_IMAGE_SHA256`); a mismatch stops                                        |
| Node.js for linux-arm64 (`.tar.xz`)                                                                                                                 | the URL `NODE_URL` of `versions.env` (nodejs.org)                               | its sha256 (`NODE_SHA256`)                                                                |
| Three container images: the app build, Packer with its arm64 plugin, and (only if the binfmt registration is missing) the binfmt installer          | the default registry of Docker (Docker Hub)                                     | the digest in `versions.env`                                                              |
| pnpm and the npm packages of OpenResus                                                                                                              | the npm registry, during `pnpm install --frozen-lockfile` in the app build      | the lockfile of the built commit; pnpm itself by corepack from the `packageManager` field |
| The Debian packages of the image (the browser, the kiosk compositor, a font, the graphics drivers, `fake-hwclock`, and what the base image updates) | the package repositories of Raspberry Pi OS, in the chroot, during provisioning | not pinned: the manifest lists every installed package and version                        |

The first download is about 570 MB (the base image and the Node tarball); the container images and
the packages come on top. The test suites download more (see `TESTING.md`).

### Files in `rpi/`

| Path                       | Purpose                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------- |
| `build.sh`                 | the only entry point                                                                  |
| `versions.env`             | pins of every input, and the image revision `N`                                       |
| `local.env.example`        | secrets and local choices (copy to `local.env`)                                       |
| `lib/`                     | helpers of `build.sh`: validation, downloads, app build, image growth, outputs        |
| `custom/`                  | your own custom folder (git ignores it; optional, see "Customising the image")        |
| `packer/openresus.pkr.hcl` | the Packer template                                                                   |
| `provision/NN-*.sh`        | the provisioning scripts of the chroot, one concern each                              |
| `files/`                   | configuration files that the scripts install (units, NetworkManager, SSH, fonts, ...) |
| `test/lint.sh`             | shellcheck, `packer validate` and the checks of the build inputs                      |

## Flashing and first boot

Check the hash, then write the image to a microSD card (16 GB or more) or a USB drive with any
imaging tool:

```
cd rpi/out
sha256sum --check openresus-rpi4-<version>.img.xz.sha256
xz --decompress --stdout openresus-rpi4-<version>.img.xz | sudo dd of=/dev/sdX bs=4M conv=fsync status=progress
```

Replace `/dev/sdX` with the card; `dd` destroys everything on it.

Put the card into the Pi 4, connect a display and power. The first boot:

- grows the partition and the root file system to the whole card and generates the SSH host keys;
- starts the access point, the server and, as soon as the server answers `/api/health`, the kiosk.

Expect the OpenResus home page on the display about one to two minutes after power on for the first
boot, and about one minute for later boots; the Wi-Fi network appears a little earlier. These times
are estimates: they are not measured on hardware yet.
If the display stays black for more than five minutes see "Troubleshooting".

## Connecting a tablet

1. Join the Wi-Fi network named in `AP_SSID` with the password `AP_PASSWORD`. The network has no
   internet access on purpose.
2. Open `http://10.42.0.1` or `http://openresus.local` in the browser. The address always works. The
   name needs the tablet to ask the hotspot's DNS server: it does by default, but some browsers use
   their own "secure DNS" and then fail, so prefer the address when in doubt.
3. Android shows "no internet" for such a network and may switch back to mobile data. Keep the tablet on
   the network by accepting the question "Stay connected?" (or "Use this network as is"), and switch off
   mobile data (and any "switch to mobile data" or "adaptive Wi-Fi" setting) while you train.

The server accepts only the origins `http://localhost`, `http://10.42.0.1` and `http://openresus.local`
(`PUBLIC_ORIGIN` in `/etc/openresus/server.env`). Use exactly these addresses, not another name for the Pi.

### The Pi's own screen

The Pi's own screen is a browser on `http://localhost/`: it can be a control panel or a device like any
other browser.

The instructor opens the control panel on a tablet, at `http://10.42.0.1` (or `http://openresus.local`).
A QR code of a control panel that is open on the Pi's own screen at `http://localhost` points to
`localhost`, which is the tablet itself and no use there: the app warns about it. Show the QR code
from the control panel on the tablet instead.

### A QR code scanner on the Pi

A USB QR code scanner that types like a keyboard can join the Pi's own screen to a session: scan the
device link (the QR code of a device), and the "Training code" field takes the session code from the
link. Set the scanner to send Enter after the code, so that the lookup starts by itself.

The field is not cleared before a scan: **clear it before you scan**. A link scanned after an earlier
code was left in the field is appended to it and shows "invalid code".

## SSH

Log in as `administrator` with the key whose public part is in `local.env`, over the access point:

```
ssh administrator@10.42.0.1        # or administrator@openresus.local
sudo systemctl status openresus kiosk    # sudo needs no password
```

SSH refuses root, passwords and every other user (`/etc/ssh/sshd_config.d/10-openresus.conf`). The
root account is locked. The SSH host keys are generated on the first boot, so every flashed card has
its own; reflashing changes them (remove the old entry from your `known_hosts`).

### The wired port

The wired port is not configured, on purpose: no connection profile auto-connects `eth0`. To use it
temporarily (for example to update packages or to reach the Pi from a laptop with a cable), as the
administrator:

```
sudo nmcli connection add type ethernet ifname eth0 con-name wired-temporary ipv4.method auto connection.autoconnect no
sudo nmcli connection up wired-temporary
# ... when finished:
sudo nmcli connection delete wired-temporary
```

On a Pi 4 the wired interface may be named `end0` instead of `eth0` (the image does not turn the old
names on). Find the name with `nmcli device` or `ip link` and use it as `ifname` in the first command.
The profile never connects at boot and is gone after the `delete`.

Even while `eth0` is up, the tablets on the access point cannot reach the wired network or the
internet through the Pi; they reach only the Pi itself (the web app on port 80, DHCP, DNS and mDNS).
The access point shares its address with `ipv4.method=shared` (that is how NetworkManager provides
DHCP and DNS), which turns on forwarding and masquerading, so `openresus-firewall.service` loads a
firewall table that drops every packet that would be forwarded from `wlan0`.
`sudo nft list table inet openresus_ap` shows the rule.

From the wired side the Pi itself is reachable: the server and SSH listen on every interface, so do
not leave the Pi on an untrusted network.

### Sound

Sound goes through ALSA to the default output; Chromium plays device sounds and alarms without a user
gesture. On a Pi 4 the default is the first sound card, which is usually HDMI. To make the choice
permanent in the image, use `SOUND_CARD` ("Sound output" below).

To choose the output on a running Pi, as the administrator list the cards and write
`/etc/asound.conf`, naming the card by its ALSA id (the word after the number in `aplay -l`), never
by number:

```
aplay -l                              # cards, for example: card 0 vc4-hdmi-0, card 2 Headphones [Headphones]
sudo tee /etc/asound.conf <<'CONF'    # Headphones = the ALSA id of the headphone jack in this example
pcm.!default {
  type plug
  slave.pcm "dmix:CARD=Headphones,DEV=0"
}
ctl.!default {
  type hw
  card "Headphones"
}
CONF
sudo systemctl restart kiosk
```

**Do not write `defaults.pcm.card <id>` (or `defaults.ctl.card <id>`) with an id**: ALSA rejects a string
there ("card is not a string") and breaks, and then no sound works. The form above is the one that works
with an id. Remove `/etc/asound.conf` to return to the default.

Set the volume with `alsamixer -c <card>` (or `amixer`); it is saved on shutdown. The percentages of
`amixer` are not linear: on a control with a range of -102 dB to 0 dB, 20 % can be -102 dB, which is
nearly silent. Prefer dB: `amixer -c <card> sset <control> -- -20dB`.

### Clock and time

The Raspberry Pi 4 has no battery-backed real-time clock, and the access point has no internet, so there
is no network time. `fake-hwclock` saves the time at shutdown and every hour (`fake-hwclock-save.timer`) and
restores it at the next boot (`fake-hwclock-load.service`), so the clock continues from the last save and
never starts in 1970. A power loss without a clean shutdown loses up to an hour. The first boot after
flashing starts at the build time.

This affects OpenResus: session timestamps and the session retention (`SESSION_RETENTION_DAYS`) follow
this clock. After a long storage the clock is behind by the storage time, and sessions look older or
newer than they are. When it matters, do one of:

- set the time over SSH: `sudo timedatectl set-ntp false`, then
  `sudo timedatectl set-time '2026-12-01 09:30:00'`;
- put the Pi on a network with time for a minute ("The wired port").

The time zone is the one of the base image (`timedatectl`,
`sudo timedatectl set-timezone <Area/City>`).

## Customising the image

An image built without any of the options below is the standard image. To adapt it to your own
display, touch device and sound output you do not edit tracked files:

- optional keys in `rpi/local.env` set the touch calibration and the sound output;
- for anything else, `CUSTOM_DIR` points to a folder of your own with files and provisioning hooks.

Both live in git-ignored places (ADR 0027).

### Optional keys of `local.env`

Every key below is optional, and commented out in `rpi/local.env.example`. A key that is present
must not be empty: `build.sh` stops with `key 'SOUND_CARD' is empty (remove the line to leave it off)`.
A wrong value stops the build with a message that names the key, and so does `rpi/build.sh --check`,
which also prints which customisations are on (never a secret).

| Key                        | Rule                                                                                                                                                | Effect                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `TOUCH_CALIBRATION_DEVICE` | USB id `vvvv:pppp`, four hex digits each (any case)                                                                                                 | the device whose touch input is calibrated; needs `TOUCH_CALIBRATION_MATRIX`    |
| `TOUCH_CALIBRATION_MATRIX` | exactly six decimal numbers separated by single spaces, each `-?digits[.digits]` with at most 6 decimals and an absolute value of at most 10        | the libinput calibration matrix `a b c d e f`; needs `TOUCH_CALIBRATION_DEVICE` |
| `SOUND_CARD`               | an ALSA card id: a letter, then letters, digits or `_`, 1 to 15 characters                                                                          | the default sound output                                                        |
| `SOUND_MIXER_CONTROL`      | a simple mixer control name: 1 to 44 letters, digits, spaces, `.`, `_` or `-`, with no space at either end; needs `SOUND_CARD` and `SOUND_MIXER_DB` | the control whose volume is set                                                 |
| `SOUND_MIXER_DB`           | a number of dB from -120 to 24 with at most 2 decimals; needs `SOUND_MIXER_CONTROL`                                                                 | the volume of that control                                                      |
| `CUSTOM_DIR`               | a folder (relative to the folder of the `local.env` file, like the key file) that exists and holds only `files/` and/or `provision/`                | your own files and hooks, below                                                 |

### Touch calibration

With the two touch keys the image holds the file
`/etc/udev/rules.d/99-openresus-touch-calibration.rules` (root, mode 0644) with one rule, for example

```
ACTION=="add|change", SUBSYSTEM=="input", KERNEL=="event*", ATTRS{idVendor}=="1234", ATTRS{idProduct}=="abcd", ENV{LIBINPUT_CALIBRATION_MATRIX}="-1 0 1 0 1 0"
```

The ids are written in lower case and the numbers as you gave them. udev gives libinput the matrix
whenever the device appears. Without the keys the file does not exist.

libinput applies the matrix also to a touch device that reports itself as an absolute mouse and not as
a touch screen: the calibration worked with such a monitor on a Raspberry Pi 4. Devices differ, so
check the taps on yours after the first boot (the hardware checklist in `TESTING.md`).

### Example 1: a USB touch device whose X axis is mirrored

The touch device has the USB id `1234:abcd` (the ID column of `lsusb`, or `udevadm info -a
/dev/input/eventN` on the Pi) and a tap on the left of the display lands on the right. The matrix
`-1 0 1 0 1 0` mirrors the X axis (`x' = -1*x + 0*y + 1`, `y' = 0*x + 1*y + 0`, on coordinates from 0
to 1). Add to `rpi/local.env`, then build, flash and boot:

```
TOUCH_CALIBRATION_DEVICE=1234:abcd
TOUCH_CALIBRATION_MATRIX=-1 0 1 0 1 0
```

A device that needs a different matrix (a rotation, a scale, an offset) takes the six numbers that fit
its taps; the helper of the next section measures them.

### Calibrating the touch screen on the Pi

Every image holds the helper `openresus-calibrate-touch`, so that you can measure the matrix of your
display instead of guessing it. Log in over SSH (see "SSH") and run it as root, with the display and
the touch device connected:

```
sudo openresus-calibrate-touch
```

Step by step:

1. **Device.** The helper looks for input devices with absolute X and Y axes and a touch or left
   button (a touch screen, or a pointer that reports itself as an absolute mouse). With one such
   device it uses that one. With none or with several it stops and lists them (event node, USB ids
   if it has any, name); run it again with `--device /dev/input/eventN`.
2. **Kiosk.** The helper switches the kiosk to a local page
   (`file:///usr/local/share/openresus/calibrate/target.html`, no network, no external resource)
   with a runtime systemd drop-in for `kiosk.service`. The display shows one target at a time on a
   dark background, with a counter ("3 / 9") and the instruction "Tap the centre of the target."
3. **Taps.**
   - Wait first. For 8 seconds the page shows "Please wait" and "Do not tap yet.", with no target:
     the browser needs a few seconds to start, and the helper ignores every tap in its first 8
     seconds. Do not tap while "Please wait" is shown: the helper is ready slightly before the page
     is, so in the last seconds of the wait it may already count a tap that the page ignores. If you
     tapped, press Ctrl+C and start again.
   - Then tap nine times, one tap per target, in the order the targets appear: they are at 5 %, 50 %
     and 95 % of the width and of the height, row by row.
   - The helper prints each tap as it records it. If a tap does not move the target on the display,
     press Ctrl+C and start again.

   The helper reads the raw positions straight from the device (`/dev/input/eventN`), so a matrix
   that is already installed does not distort the measurement, and records one point per tap, where
   the finger is lifted.

4. **Fit.** From the nine points the helper fits the libinput calibration matrix by least squares
   (the raw coordinates are normalised with the range that the device reports, so the resolution of
   the display is not needed). It prints the matrix with 5 decimals, the residual of every target,
   the largest and the rms residual in percent of the screen (and in pixels, when it can read the
   resolution of the display), and two lines for `rpi/local.env`:

   ```
   TOUCH_CALIBRATION_DEVICE=1234:abcd
   TOUCH_CALIBRATION_MATRIX=-1.23969 0.00000 1.09989 0.00000 1.11107 -0.05553
   ```

   Copy them into `rpi/local.env` to build the next image with the calibration (the values above are
   an example). A residual of a few pixels is normal; a tap that missed its target shows as one
   large residual.

5. **Kiosk back.** The helper removes the drop-in and restarts the kiosk, which shows
   `http://localhost/` again. It does this always: after a good run, an error, a timeout, Ctrl+C or
   `kill` (SIGTERM). If the helper is killed with SIGKILL or the power fails, the drop-in is lost at
   the next boot (it lives in `/run`); to remove it at once:

   ```
   sudo rm /run/systemd/system/kiosk.service.d/99-openresus-calibrate.conf
   sudo systemctl daemon-reload && sudo systemctl restart kiosk
   ```

**With `--install`** the helper also calibrates this Pi at once, without a new image:

- It writes `/etc/udev/rules.d/99-openresus-touch-calibration.rules` (root, mode 0644, the same text
  that the build writes for the same values, from the same template), reloads the udev rules,
  triggers a `change` event for the device and restarts the kiosk.
- The rule survives reboots and is replaced by the next `--install`. A newly flashed image has the
  rule of its own `local.env` (or none).
- It refuses, with a message, a device without USB ids (the rule matches the USB vendor and product
  id; the matrix is still printed) and a fit whose largest residual is over 5 % of the width or of
  the height (a mistap: run it again). There is no option that skips these checks.

Without `--install` nothing under `/etc` changes.

| Option                       | Meaning                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------- |
| `--device /dev/input/eventN` | the touch device (default: the only candidate)                                  |
| `--install`                  | write the rule on this Pi, as above                                             |
| `--timeout SECONDS`          | the time limit of the whole run, including the start of the kiosk (default 120) |

| Exit status | Meaning                                                                   |
| ----------- | ------------------------------------------------------------------------- |
| 0           | a good run                                                                |
| 1           | an error or a timeout (fewer than nine taps: no matrix is computed)       |
| 2           | the helper did not start (no root, a wrong option, no or several devices) |
| 3           | the fit is not usable or `--install` was refused                          |
| 130         | it was interrupted (Ctrl+C, SIGTERM or SIGHUP; the kiosk was restored)    |

As with the build, the matrix also works for a device that reports itself as an absolute mouse
("Touch calibration"); check the taps on your device.

### Sound output

With `SOUND_CARD` the image holds `/etc/asound.conf` (root, mode 0644):

```
pcm.!default {
  type plug
  slave.pcm "dmix:CARD=USBAUDIO,DEV=0"
}
ctl.!default {
  type hw
  card "USBAUDIO"
}
```

The card is chosen by its ALSA id, never by number (numbers change between boots).

With `SOUND_MIXER_CONTROL` and `SOUND_MIXER_DB` the image also holds a udev rule
(`/etc/udev/rules.d/99-openresus-sound-volume.rules`) and a oneshot unit
(`/etc/systemd/system/openresus-sound-volume.service`). They run
`amixer -c <card> sset <control> -- <dB>dB` every time that card appears, at boot and when it is
plugged in, after the ALSA state restore: the rule fires on the "change" event that the kernel sends
when the card is ready, and the unit is ordered after `alsa-restore.service`. The unit runs as root
only for the length of that one call.

A change with `alsamixer` or `amixer` lasts until the next boot (or until the card appears again).
To change the volume for good, change the key and build again.

The volume is given in dB because the percentages of `amixer` are not linear ("Sound" above). Read
the dB values of a control with `amixer -c <card> sget <control>` before you choose one.

### Example 2: a USB sound card as the default output, at a dB volume

`aplay -l` on the Pi lists, for example, `card 1: USBAUDIO [USB Audio Device]`: the ALSA id is the
word after the number. `amixer -c USBAUDIO scontrols` lists its controls, for example `PCM`. Add to
`rpi/local.env`:

```
SOUND_CARD=USBAUDIO
SOUND_MIXER_CONTROL=PCM
SOUND_MIXER_DB=-20
```

After a reboot the alarms play on that card at -20 dB (`amixer -c USBAUDIO sget PCM` shows the
value). Do not give the volume as a percentage: it is not linear ("Sound"). To find a good value, try `amixer -c USBAUDIO sset PCM -- -20dB` over SSH while an alarm
plays, then put the value into `local.env`.

### The custom folder

`CUSTOM_DIR` names a folder with up to two sub-folders (anything else in it stops the build):

```
rpi/custom/
  files/etc/example.conf         copied to /etc/example.conf in the image
  files/usr/local/bin/example    copied to /usr/local/bin/example
  provision/10-example.sh        a hook
  provision/20-other.sh          another hook
```

**Files.** Every file under `files/` is installed at the same path under the root of the image,
owned by root, with the mode of the source file without group and world write bits. Folders that do
not exist are created with mode 0755; existing folders keep their modes. Only regular files and
folders are allowed (no links), and names use letters, digits and `. _ + @ = : -`.

**Hooks.** Every file `provision/NN-*.sh` (two digits, then a name) runs once as root in the build
chroot:

- in numeric order, after the built-in provisioning scripts up to the kiosk and before the release
  file and the clean-up (`95-release.sh`);
- as `bash <file>`, so a shebang line is ignored;
- with a clean environment (`PATH`, `HOME`, `LC_ALL` and `OPENRESUS_IMAGE_VERSION` only), so it gets
  none of the secrets of `local.env`;
- with its output in `rpi/out/build.log`, like the output of the built-in scripts, so print nothing
  that must stay secret.

A hook that fails stops the build, and the message names it. Hooks run as root and can change
anything in the image, also the Wi-Fi password file that an earlier script wrote: **use only hooks
you wrote or read.**

**Without `CUSTOM_DIR`** nothing of this runs, and the built-in scripts and the Packer template do
not depend on `rpi/custom/` existing.

### What is recorded

Only when something is customised, `/etc/openresus-image-release` gets one line per customisation:

```
CUSTOM_TOUCH_CALIBRATION=1234:abcd -1 0 1 0 1 0
CUSTOM_SOUND=USBAUDIO PCM -20dB
CUSTOM_DIR_FILES=2
CUSTOM_DIR_HOOKS=10-example.sh,20-other.sh
```

`CUSTOM_SOUND` holds the card alone when there is no mixer volume. An empty custom folder is not a
customisation.

The manifest has a section "Customisations" with the same lines and the relative path and sha256 of
every custom file and hook (`none` when there is nothing). The content of a custom file, the Wi-Fi
password and the key are never written to the release file, the manifest or `build.log`.

## Updating

There is no update in place. A new version is a new image: flash it. **The database is lost** (it
lives on the card in `/var/lib/openresus`); sessions are short-lived training data. To keep one,
copy `/var/lib/openresus/openresus.sqlite*` with `scp` before flashing, as the administrator (with
`sudo cp` into the home folder first, since the file belongs to `openresus`).

## Releasing

No image is published by this repository, and none is promised: an image holds the Wi-Fi password and the
administrator's key of the build that made it, and a Wi-Fi country that is right only where it is
used. **Never publish an image for general use.** The administrator has `sudo` without a password
and SSH is open on the access point, so anyone who knows the Wi-Fi password and holds the private
part of the key has full control of every Pi that runs the image; an image built with a password or
a key that others know gives that control to everyone in range. Give an image only to the people
who run your own devices, as follows.

1. Check out the commit to ship (or name it with `--ref`). The commit gives the OpenResus version of the
   image. When that version is new, set `IMAGE_REVISION` in `versions.env` to 1; for another build of the
   same version, raise it by one. Any other pin (base image, Node, container images) is changed in
   `versions.env`, with its new hash.
2. Run `rpi/build.sh`, then `rpi/test/lint.sh`. Write down the image version and the commit hash that the
   build prints, or read them from the manifest.
3. Commit the changed `versions.env` and tag the commit `rpi/v<image version>` if you want the build to be
   traceable.
4. Hand `openresus-rpi4-<version>.img.xz`, `.sha256` and `.manifest.txt` from `rpi/out/` over the way
   you would hand over the Wi-Fi password: to the people who run your devices, not on a public page.
   Whoever needs an image for other places builds their own with their own `local.env`.

## Tests

The image has three test layers (ADR 0025); [`TESTING.md`](TESTING.md) says what each one proves and
cannot prove, how to read a failure, and holds the checklist for a real Pi 4. The suites run locally
with Docker; they are not part of `pnpm gate` and not in CI.

```
rpi/test/lint.sh                      # shellcheck, packer validate, the firewall table, the helper's unit tests (no image needed)
rpi/test/static.sh IMAGE              # the static suite: reads the image, under a minute
rpi/test/boot.sh IMAGE                # the boot suite in QEMU, about 7 minutes without KVM
rpi/test/run-all.sh                   # builds a test image, then runs both suites on it
rpi/test/run-all.sh --custom          # the same with every customisation of "Customising the image" on
```

## Troubleshooting

Log in over SSH ("SSH"): the image has no password, so SSH over the access point is the only way in.

| Symptom                            | Look at                                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| No Wi-Fi network                   | `journalctl -u NetworkManager -b`, `nmcli device`, `nmcli connection show`, `rfkill list`, `iw reg get` (the country of `local.env`) |
| Tablets reach the wired network    | `sudo nft list table inet openresus_ap` (the rule must be there), `systemctl status openresus-firewall`                              |
| Network but no page                | `systemctl status openresus`, `journalctl -u openresus -b`, `curl -i http://localhost/api/health`                                    |
| Black screen, no kiosk             | `systemctl status kiosk`, `journalctl -u kiosk -b` (cage and Chromium messages), `systemctl status openresus`                        |
| Kiosk restarts in a loop           | `journalctl -u kiosk -b`; the kiosk waits up to 90 s for the server, then fails and starts again                                     |
| `openresus.local` does not resolve | use `http://10.42.0.1`; `systemctl status avahi-daemon`, `cat /etc/NetworkManager/dnsmasq-shared.d/openresus.conf`                   |
| Wrong time                         | `timedatectl`, `cat /etc/fake-hwclock.data`                                                                                          |
| Which image is this                | `cat /etc/openresus-image-release`                                                                                                   |
| SSH refused                        | the key must be the one of `local.env`; `ssh -v administrator@10.42.0.1`; `journalctl -u ssh -b`                                     |

Useful commands, as the administrator (the account is in the groups `adm` and `systemd-journal`, so
`journalctl` works without sudo):

```
journalctl -u openresus -u kiosk -u NetworkManager -b      # everything of this boot
sudo systemctl restart openresus                             # after changing /etc/openresus/server.env
sudo systemctl restart kiosk                                 # the browser and the compositor
sudo rm -rf /var/lib/kiosk/chromium && sudo systemctl restart kiosk   # reset the browser profile
```

### Build problems

- The log is `rpi/out/build.log` (it never holds the key, the SSID or the password).
- The build removes its work directory `rpi/out/work/` when it ends, also after a failure;
  `--keep-work` keeps it for inspection (Packer runs privileged, so files in it belong to root).
- If a build is killed, check for leftover loop devices with `losetup -a` and for containers named
  `openresus-rpi-build-*` with `docker ps`, and remove only those.
