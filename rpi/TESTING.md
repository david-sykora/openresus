# Testing the Raspberry Pi image

The image of `rpi/README.md` is checked in three layers (ADR 0025), after a
check of the build inputs that needs no image:

| Layer                 | Command                        | Where it runs           | Time                                 |
| --------------------- | ------------------------------ | ----------------------- | ------------------------------------ |
| Build inputs          | `rpi/test/build-inputs.sh`     | Docker, no image        | a few seconds                        |
| Static suite          | `rpi/test/static.sh`           | Docker, reads the image | under 1 minute (measured 14 to 30 s) |
| Boot suite            | `rpi/test/boot.sh`             | Docker, QEMU emulation  | about 7 minutes (measured 418 s)     |
| Hardware checklist    | (this file, by the hand)       | a real Raspberry Pi 4   | about 1 hour                         |
| All of it, built      | `rpi/test/run-all.sh`          | Docker                  | about 12 minutes (build 233 s)       |
| All of it, customised | `rpi/test/run-all.sh --custom` | Docker                  | about 12 minutes                     |

The suites are started by hand; they are not part of `pnpm gate` or of CI. They are shell scripts,
checked by `rpi/test/lint.sh` (shellcheck and `packer validate`); the one exception is the Python of
the touch calibration helper (`rpi/files/calibrate/`, tests in `rpi/test/calibration/`). No
TypeScript is involved.

Every check prints one line that starts with a requirement ID of the image (`PI-01` to `PI-23`, see
"Requirements"), for example
`PI-04 root is locked and has no authorised keys: ok`. The run ends with a summary and a non-zero
exit status when a check failed.

## Requirements

What an image and its build must do. The suites and the comments of the sources name these ids; the
tables of the suites below say how each is checked.

| ID    | Requirement                                                                                                                                                                                                                          |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PI-01 | `rpi/build.sh` is the only entry point. It validates every value of `rpi/local.env` and names the key of a wrong one, and it runs every tool in a container.                                                                         |
| PI-02 | `rpi/versions.env` pins every input of the build except the OpenResus commit. A download with another sha256 stops the build.                                                                                                        |
| PI-03 | The app is built from one commit, `HEAD` or the one that `--ref` names, so uncommitted changes are never shipped. The app and Node.js are installed under `/opt`, owned by root.                                                     |
| PI-04 | Root is locked. `administrator` logs in with the key of `local.env` only and may use `sudo`. The server and the kiosk run as accounts without a login shell. There is no first-boot wizard.                                          |
| PI-05 | SSH accepts only `administrator` with a key. The host keys are made on the first boot.                                                                                                                                               |
| PI-06 | `openresus.service` runs the server as its own user with a restricted unit and keeps the database in `/var/lib/openresus`. Its environment file holds no secret and turns no analytics on.                                           |
| PI-07 | The Wi-Fi access point uses the name, the password, the band, the channel and the country of `local.env`, gives addresses in `10.42.0.0/24` and resolves `openresus.local`. A firewall keeps its clients out of every other network. |
| PI-08 | The kiosk shows the home page full screen on the display without any question or dialog, starts after the server, starts again when it ends and never blanks the screen.                                                             |
| PI-09 | The image has a version, a sha256 file and a manifest, and the release file inside names the version, the commit, the date and the pins.                                                                                             |
| PI-10 | Without a battery-backed clock the time continues from the last saved value.                                                                                                                                                         |
| PI-11 | `rpi/README.md` describes the build, the first boot, the use and the troubleshooting; every script and every variable has a comment.                                                                                                 |
| PI-12 | The optional keys of `local.env` are validated like the required ones.                                                                                                                                                               |
| PI-13 | With the two touch keys the image holds the calibration rule for that device; without them it holds none.                                                                                                                            |
| PI-14 | With the sound keys the image sets the default sound card and its volume; without them it sets nothing.                                                                                                                              |
| PI-15 | With `CUSTOM_DIR` the files of the folder are copied over the image and its hooks run once as root; a failing hook stops the build.                                                                                                  |
| PI-16 | The release file, the manifest and the build log name every customisation and never a secret or the content of a file.                                                                                                               |
| PI-17 | `rpi/README.md` and `local.env.example` describe the customisation.                                                                                                                                                                  |
| PI-18 | Every image holds the helper `openresus-calibrate-touch` and its target page.                                                                                                                                                        |
| PI-19 | The helper uses the only touch device, or stops and lists the devices when there are none or several.                                                                                                                                |
| PI-20 | The helper shows the target page in the kiosk and brings the home page back however it ends.                                                                                                                                         |
| PI-21 | The helper records nine taps, fits the matrix and prints it with its residuals and the two lines for `local.env`.                                                                                                                    |
| PI-22 | `--install` writes the same rule as the build, and refuses a device without USB ids and a fit that is too far off.                                                                                                                   |
| PI-23 | Unit tests and synthetic runs check the calculations of the helper.                                                                                                                                                                  |

## Prerequisites

- A Linux x86-64 host with **Docker**, the permission to run **privileged containers** (the suites
  map the image to loop devices) and `/dev` mounted into a container. Nothing else is installed on
  the host: QEMU, the file system tools and the clients run in a tools container that
  `rpi/test/docker/Dockerfile` builds once from a Debian image pinned by digest
  (`TOOLS_BASE_IMAGE` in `rpi/test/versions.env`). The first run needs network access for it and for
  the kernel below.
- For the static suite and for `run-all.sh`: the **arm64 binfmt registration** of the build host
  (see "Host prerequisites" in `rpi/README.md`). The static suite runs `node`, `sshd`, `visudo`,
  Chromium and the server bundle of the image under qemu-user in a chroot.
- The boot suite emulates a whole machine, so it needs **no KVM** and no binfmt entry. It
  downloads, once, a generic Debian arm64 kernel and a static busybox from `snapshot.debian.org`
  (URL and sha256 in `rpi/test/versions.env`, checked after the download); they are kept in
  `rpi/cache/test/`.
- About 20 GB of free disk space (the decompressed image, the overlay, the build) and 4 GB of free
  memory for the guest. All of it is ignored by git: large files are in `rpi/cache/` and `rpi/out/`,
  logs and screenshots in `rpi/test/out/`.
- No port on the host: the forwarded ports of the boot suite (SSH, HTTP, QMP) are inside the network
  namespace of its container, so a running development server is not disturbed.

## Commands

```
rpi/test/static.sh [--local-env FILE] [--admin-key-pub FILE] IMAGE.img[.xz]
rpi/test/boot.sh   [--local-env FILE] [--admin-key FILE] [--timeout SECONDS] [--cpus N] [--memory MB] [--keep-work] IMAGE.img[.xz]
rpi/test/run-all.sh [--custom] [--timeout SECONDS]
rpi/test/image-listing.sh list IMAGE.img[.xz] LISTING     # and: diff LISTING-A LISTING-B
rpi/test/mutate-image.sh IMAGE.img[.xz] OUTPUT.img -- COMMAND...
rpi/test/lint.sh
rpi/test/build-inputs.sh
```

Arguments of `static.sh` and `boot.sh`:

- `IMAGE` is the `.img.xz` of `rpi/out/` (it is decompressed once into `rpi/cache/test/`) or a raw
  `.img`. The input file is never changed: both suites compare its sha256 before and after and
  report it as `input image sha256 unchanged`.
- `--local-env` is the `local.env` the image was built with. The suites then compare the SSID, the
  password, the band, the channel and the key with the image, and the simulated tablet of the boot
  suite joins with that password. Without it the static suite checks only their shape and the boot
  suite reads the credentials from the keyfile inside the guest.
- `--timeout` of `boot.sh` is the time limit of the whole boot test and the ceiling for any single
  wait in it (SSH after the start, the kiosk and its picture, the hotspot, each return after a
  reboot). When it runs out, the container is stopped and the run fails with
  `did not finish within --timeout`, so a hung guest cannot keep the run going. A healthy run needs
  about 7 minutes under emulation without KVM; the default is 30 minutes, and a value below about 10
  minutes can cut a healthy run short.

The other scripts:

- `run-all.sh` writes a test key and a `local.env` (public test values, a random password) to
  `rpi/test/out/run-all/`, builds the image with `rpi/build.sh` into `rpi/out/test-build/` and runs
  both suites with them. It prints the time of each phase, the summary, whether every ID `PI-01` to
  `PI-23` had a passing check, and whether the working tree is unchanged. `--custom` is the
  customised run (below): it writes the optional keys to `local.env`, builds into
  `rpi/out/test-build-custom/` and logs to `run-all-custom.log`.
- `build-inputs.sh` checks the inputs of the build without an image:
  - `build.sh --check` on valid and invalid `local.env` files, among them every case of the required
    key `WIFI_COUNTRY`: missing, empty, malformed, valid (PI-07);
  - that no file pins a commit and that `build.sh` gives the app build `HEAD`, the checked-out
    commit, or the commit that `--ref` names (PI-03).

  It runs in a container of the app build image (it has git), takes a few seconds and is part of
  `rpi/test/lint.sh`.

- `image-listing.sh` lists the root partition of an image (path, type, mode, owner, size, sha256 or
  link target) and compares two listings without the paths that change between any two builds
  (each pattern has its reason in the script). See "Standard image unchanged" below.
- `mutate-image.sh` makes a deliberately broken copy of an image ("Showing that a suite can fail").

## The static suite (`static.sh`)

Reads the image without booting it. The two partitions are mapped read-only in a privileged
container (`noload`, so no journal is replayed); programs that must run are started under qemu-user
in a throw-away chroot: an overlay of the image with its upper layer in memory.

Proves:

| IDs   | What                                                                                                                                                                                                                                                                                                                                                                      |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PI-01 | `build.sh --check` accepts a valid `local.env` and refuses a wrong value or file, and the SSID and password placeholders of the example, with a message that names the key                                                                                                                                                                                                |
| PI-02 | `build.sh --check` refuses a broken pin; every pin of `versions.env` is in the release file                                                                                                                                                                                                                                                                               |
| PI-03 | `/opt` ownership and modes, the `current` and `node` links, the licence files, `node --version` equals the pin, the bundle starts with a temporary database and answers `/api/health`                                                                                                                                                                                     |
| PI-04 | users, uids, groups, shells, locked root, no root keys, no `pi`, sudoers mode and `visudo -c`, `authorized_keys` modes and owner, the first-boot wizard and cloud-init masked                                                                                                                                                                                             |
| PI-05 | the drop-in, `sshd -T` values, no host keys and an uninitialized machine id, `ssh.service` enabled                                                                                                                                                                                                                                                                        |
| PI-06 | the unit's user, state directory, environment file, capability and hardening settings, the values of `server.env`, `systemd-analyze verify`                                                                                                                                                                                                                               |
| PI-07 | keyfile mode, `mode=ap`, address, shared method, band, channel, SSID and password, the country on the kernel command line, the dnsmasq entry, the hostname, no wired profile, the firewall table and unit                                                                                                                                                                 |
| PI-08 | the kiosk unit, the Chromium flags and policy, no getty on tty1, `consoleblank=0`, Chromium and cage start, `fc-match system-ui` and `sans-serif` give Liberation Sans                                                                                                                                                                                                    |
| PI-09 | the release file against `versions.env`, the manifest and the `.sha256` next to the image                                                                                                                                                                                                                                                                                 |
| PI-10 | the `fake-hwclock` units are enabled and the saved time is the build time                                                                                                                                                                                                                                                                                                 |
| PI-11 | the sections of `rpi/README.md`, header comments of every script, a comment for every variable                                                                                                                                                                                                                                                                            |
| PI-12 | `build.sh --check` accepts every optional key and refuses each wrong value, an empty optional key, a pair with one half missing and a bad custom folder, with a message that names the key                                                                                                                                                                                |
| PI-13 | the touch calibration rule is exactly the rule of the build (root, 0644, one line, `udevadm verify`), or the file does not exist                                                                                                                                                                                                                                          |
| PI-14 | `/etc/asound.conf` in the card id form (and no `defaults.` line), the volume rule and unit with their verifiers, or none of the three files                                                                                                                                                                                                                               |
| PI-15 | custom files: content, owner, mode without group and world write bits, new folders 0755, nothing left in `/tmp`; custom hooks: marker files prove they ran once, as root, in order, in the right phase                                                                                                                                                                    |
| PI-16 | the `CUSTOM_` lines of the release file, the manifest section "Customisations", `build.log` names them, no secret and no custom file content in the release file, the manifest or `build.log`                                                                                                                                                                             |
| PI-17 | the README section, the commented-out optional keys of `local.env.example`, the rows of this file                                                                                                                                                                                                                                                                         |
| PI-18 | the helper `openresus-calibrate-touch` (root, 0755, `#!/usr/bin/python3`), its target page and the rule template are in every image as in the repository; `--help` runs with the image's Python and describes `--device`, `--install`, `--timeout`; the unit tests of the files (standard library only, a page without network, no option that skips the checks of PI-22) |
| PI-19 | unit tests of the device choice with the image's Python: the only candidate, none, several (listed with node, USB ids and name), `--device`, the USB ids from sysfs                                                                                                                                                                                                       |
| PI-20 | without root the helper stops with a message and exit status 2 before it touches the kiosk; unit tests of the kiosk switch and restore (success, error, timeout, SIGINT, SIGTERM, SIGHUP, a failing step, a second signal while restoring)                                                                                                                                |
| PI-21 | unit tests of the events, taps, the fit (a mirrored X axis with the range 184..3932 gives `a` near -1.24 and residuals near 0), the residuals and the printed lines; the two `local.env` lines are accepted by `build.sh --check`                                                                                                                                         |
| PI-22 | unit tests of the install and its refusals (no USB ids, a mistap, a matrix number over 10; nothing under `/etc` without `--install`); the rule written by the helper is byte-identical to the one that `91-touch-calibration.sh` writes for the same values                                                                                                               |
| PI-23 | synthetic runs with the image's Python (mirrored axis, multitouch, absolute pointer with the left button, one mistap refused for `--install`, a timeout, a signal); the README section and the rows of this file                                                                                                                                                          |

The checks of PI-12 to PI-16 and PI-18 to PI-22 hold for both kinds of image (the helper is part of
every image). The expected values come from the `local.env` that is given (and the custom folder it
names, which `static.sh` mounts); without a `local.env` the record in the release file is the
reference, so the files are only checked against it. For a standard image they check that every
customisation file is absent.

Cannot prove:

- anything that needs a running system (services, the network, the kiosk picture): that is the boot
  suite;
- the unit's sandbox (for example `RestrictAddressFamilies`): the bundle runs outside its systemd
  unit here, and the boot suite exercises it;
- everything under "What no suite can prove" below.

### The customised run

`rpi/test/run-all.sh --custom` builds an image from a test `local.env` that sets every optional key
with neutral values (`1234:ABCD` with the matrix `-1 0 1 0 1 0`, the card `USBAUDIO` with the
control `PCM` at -20 dB) and a custom folder that it copies from `rpi/test/fixtures/custom-folder/`.
The folder holds a file, an executable and two hooks that write marker files; the copy gets write
bits for group and world that git cannot keep, and the image must remove them.

It then runs the static and the boot suite with that `local.env`. The check "every requirement ID
has a passing check" covers `PI-01` to `PI-23` in both runs (in the standard run `PI-13` to `PI-16`
pass by checking that nothing is there). Both runs must pass; the second one is the proof that the
customisation works.

### Standard image unchanged

A change of an optional key or of the custom folder must not change the files of a build that uses
neither. Build the image of the
commit before the change and of the branch the same day with the same `local.env`, then compare:

```
rpi/test/image-listing.sh list rpi/out/<before>/openresus-rpi4-<version>.img.xz before.listing
rpi/test/image-listing.sh list rpi/out/<after>/openresus-rpi4-<version>.img.xz after.listing
rpi/test/image-listing.sh diff before.listing after.listing
```

The comparison ignores the paths that differ between any two builds (the build date, the saved
clock, package lists, logs and caches); the result must be empty.

With `--calibration-helper` the script compares an image without the touch calibration helper (the
first listing) with an image that has it (the second):

```
rpi/test/image-listing.sh diff --calibration-helper without-helper.listing with-helper.listing
```

It passes only if the second listing has exactly five more paths, with these types, modes and
owners, and nothing else differs:

| Path                                                                                 | Type | Mode | Owner |
| ------------------------------------------------------------------------------------ | ---- | ---- | ----- |
| `/usr/local/sbin/openresus-calibrate-touch`                                          | file | 755  | 0:0   |
| `/usr/local/share/openresus`                                                         | dir  | 755  | 0:0   |
| `/usr/local/share/openresus/calibrate`                                               | dir  | 755  | 0:0   |
| `/usr/local/share/openresus/calibrate/99-openresus-touch-calibration.rules.template` | file | 644  | 0:0   |
| `/usr/local/share/openresus/calibrate/target.html`                                   | file | 644  | 0:0   |

## The boot suite (`boot.sh`)

Starts the image in `qemu-system-aarch64` (machine `virt`, `-cpu max`, TCG) with a generic Debian
arm64 kernel, because the Raspberry Pi kernel of the image does not start on `virt`.

How it is set up:

1. A disposable **qcow2 overlay** is made on top of the image; the image is only its read-only
   backing file. The overlay gets the **modules** of the pinned Debian kernel
   (`/usr/lib/modules/<version>`) and a **test key** appended to the administrator's
   `authorized_keys`. Nothing else in it is changed.
2. An **initrd** is made from the pinned static busybox and the few modules that mount the root file
   system. It also gives the virtual network port the address `10.0.2.15` (a test scaffold outside
   the image: the image configures no wired port, and the test needs one for its SSH and HTTP
   forwards).
3. QEMU runs with a virtio disk, a virtio network port (user-mode network with host forwards to
   guest ports 22 and 80), `virtio-gpu`, a QMP socket, and the kernel command line of the image
   (`cmdline.txt`: the Wi-Fi country of the image, `consoleblank=0`) plus `net.ifnames=0`,
   `modules-load=mac80211_hwsim` and `mac80211_hwsim.radios=2`. The guest clock starts in 2020, as
   on a Pi without a battery-backed clock.
4. The container has no network (`--network none`), so the guest cannot reach the internet or a time
   server.

Checks, in order (the line says which requirement each belongs to):

| IDs                        | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PI-04, PI-05               | SSH as `administrator` with the test key and with the key of `local.env`, `sudo -n true`; SSH as root, with a password and as `kiosk` refused; `sshd -T`; host keys generated on the first boot; root locked, no `pi`, wizard and cloud-init off                                                                                                                                                                                                                                                                                                                |
| PI-06, PI-03               | `openresus.service` active without restarts, as `openresus`, with the hardening and capability settings, listening on port 80; `/` returns the landing page, `/d/ABC123` returns `index.html` and `/api/health` 200 over the forwarded port; the SQLite file                                                                                                                                                                                                                                                                                                    |
| PI-08                      | the kiosk unit is active, cage and Chromium (`--kiosk`, `http://localhost/`) run as `kiosk` in a logind session on tty1 with no getty; the server saw the browser fetch `/`; a QMP `screendump` is not one colour (`rpi/test/out/kiosk-screenshot.png`)                                                                                                                                                                                                                                                                                                         |
| PI-10                      | `fake-hwclock` brought the clock from 2020 back to at least the build date, and again after a reboot                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| PI-18, PI-20               | the helper and its page are in the booted image; with no taps and `--timeout 60` the kiosk shows the target page (the runtime drop-in exists, Chromium runs on the `file://` URL), then the helper fails with the timeout message (exit status 1), no drop-in remains, `kiosk.service` is active with its original command line and the unit as systemd shows it is unchanged, and the rule file is as before                                                                                                                                                   |
| PI-19, PI-21, PI-22, PI-20 | a complete run with `--install` on the emulated USB tablet, nine taps sent through QMP (the screen first shows the yellow target, `rpi/test/out/calibrate-target-screenshot.png`): the helper chooses the only absolute pointer and prints its node and USB ids (the same ids as sysfs), the matrix is the identity (the tablet spans the whole display), the two `local.env` lines, the rule is written (0644 root, the text of the build) and `udevadm info` lists `LIBINPUT_CALIBRATION_MATRIX` for the device, and the kiosk is back on `http://localhost/` |
| PI-07 (access)             | two `mac80211_hwsim` radios; the country of the image (`WIFI_COUNTRY` of `local.env` when it is given); the hotspot on `wlan0` with `10.42.0.1/24`, mode AP, SSID and channel; the second radio in the network namespace `client`; a join with a wrong password fails; a join with the password of `local.env` works                                                                                                                                                                                                                                            |
| PI-07 (client)             | a DHCP lease in `10.42.0.0/24` with router and DNS `10.42.0.1`; `openresus.local` resolves to `10.42.0.1` through the hotspot's DNS; `http://openresus.local/api/health` is 200 (and the server's log shows the client's address); the web app and SSH on 10.42.0.1                                                                                                                                                                                                                                                                                             |
| PI-07 (firewall)           | `openresus-firewall.service` is active and started before NetworkManager; `nft list ruleset` shows `inet openresus_ap` and NetworkManager's `nm-shared-wlan0`; with the README's `wired-temporary` profile up, a client cannot reach a wired host and the drop counter rises; with the firewall stopped the same request passes (so the check is not vacuous)                                                                                                                                                                                                   |
| PI-06, PI-07, PI-10        | after `reboot` inside the guest: a new boot id, the database file is the same file, the services and the web app are back, the hotspot is up again, `wired-temporary` did not connect by itself, the clock did not go back                                                                                                                                                                                                                                                                                                                                      |

Notes on single checks:

- **The wired host of the firewall check** is a small HTTP server in the test container. The guest
  sees it as `10.0.2.2` through the user-mode network once `wired-temporary` (the commands of "The
  wired port" in `rpi/README.md`) is up, so the packets of the tablet really are forwarded by the
  Pi: client, `wlan0`, forward hook, `eth0`, masquerade, the peer.
- **Client routes.** A client route such as `/d/ABC123` returns `index.html` only for a request that
  accepts HTML (a browser does; the suite sends `Accept: text/html`, as the server's
  static routes ask for).
- **The server log as a second witness.** The guest's server log shows the request of the kiosk
  browser (`/` from 127.0.0.1) and the request of the simulated tablet (its own address).

Emulation notes:

- NetworkManager gives its `nft` helper one second. In the emulated guest that can be too little at
  boot (journal: `firewall: ... communication timed out`), and NetworkManager does not retry, so
  `nm-shared-wlan0` is then missing. The suite prints a `NOTE`, activates the hotspot again (as an
  administrator would: `nmcli connection down/up openresus-ap`) and goes on, so the firewall is
  still tested against NetworkManager's rules. On a real Pi this should not happen; the hardware
  checklist checks it.
- The guest's network port is called `eth0` here (`net.ifnames=0`) because the README's commands
  name `eth0`. See the hardware checklist for the name on a real Pi.

Two checks and their reason:

- `RestrictAddressFamilies` of `openresus.service` must be `AF_INET AF_INET6 AF_UNIX AF_NETLINK`
  (PI-06). The server needs `AF_NETLINK`: without it Node stops at
  start with `uv_interface_addresses ... error 97`, the unit restarts in a loop and the kiosk never
  opens. The boot suite finds this because it runs the unit with its sandbox; the static suite only
  reads the line.
- `/etc/resolv.conf` of the image must name no name server (ADR 0025: offline). The build chroot can
  leave one there, and the hotspot's DNS server would ask it as soon as the wired port has an
  uplink.

Cannot prove: see below.

## What no suite can prove

The suites run an emulated generic machine, not a Raspberry Pi 4. They cannot prove:

- the real **Wi-Fi chip**, its firmware and its **regulatory behaviour** (the channel and the
  country are only checked as configuration; `mac80211_hwsim` has no radio, no range and no
  interference);
- the **Raspberry Pi firmware, bootloader and kernel**: the Pi 4 starts the image from the boot
  partition with its own kernel (6.18 `rpt` here), not the Debian kernel of the boot test; the
  first-boot growth of the file system by the Pi's own mechanism is not run either;
- **HDMI** modes, the real display and its **touch** hardware, hot-plugging, and whether libinput
  applies a configured calibration matrix to a real device;
- **audio** output (HDMI, the jack or a USB card): ALSA and the browser's sound. No sound device is
  emulated, so the udev rule and the unit that set a configured volume are checked as files and with
  their verifiers, never run on a card. The boot suite cannot add a virtual card with a dB volume
  control: the pinned Debian kernel has `snd-aloop`, whose controls have no dB scale, and no
  `snd-dummy`, so the order against the ALSA restore is a hardware check;
- the **GPU**: the kiosk runs with software rendering on `virtio-gpu`, so the graphics stack of the
  Pi (`vc4`) is not exercised;
- **performance** and **temperature** under a real load (several devices, a long session), memory
  use, thermal throttling, SD card wear and speed, and the boot **time** (emulated time is not Pi
  time);
- **power loss**: whether the database and the file system survive a cut of the power.

These are covered by the checklist below.

## Reading a failure

- A failed check prints `ID description: FAIL` and up to 12 indented lines that say what was
  expected and what was found. The summary at the end counts them; the exit status is non-zero.
- `rpi/test/out/` holds the logs and artefacts of the last run:
  - `static.log`, `boot.log`, `static-result.txt`, `boot-result.txt`;
  - `boot-serial.log`, the guest console with the kernel and systemd messages;
  - `boot-cmdline.txt`, the kernel command line that was used;
  - `kiosk-screenshot.png`;
  - for `run-all.sh` also `run-all.log` and `run-all-build.log` (`run-all-custom.log` and
    `run-all-build.log` for `--custom`).
- `boot.sh: no SSH login within ...` means the guest did not come up or did not accept the key: read
  the end of `boot-serial.log` (printed with the message). A stage that times out names what it
  waited for.
- `--keep-work` keeps the overlay and the run files in `rpi/cache/test/run-<pid>/`; they are removed
  otherwise. The decompressed image and the kernel stay in `rpi/cache/test/` (delete the folder to
  start fresh). Leftover loop devices (`losetup -a`) or containers (`docker ps -a`) named
  `openresus-rpi-*` after an interrupted run belong to the suites and may be removed.
- A check that fails because the image is wrong is a finding for the image (`rpi/provision/` and
  `rpi/files/`), not something to fix in the suite.

### Showing that a suite can fail

`rpi/test/mutate-image.sh` copies an image and runs one command in a chroot of the copy, so that a
suite can be run on a deliberately broken image:

```
rpi/test/mutate-image.sh rpi/out/openresus-rpi4-<version>.img.xz rpi/cache/test/broken.img \
  -- usermod --password '$6$salt$abcdefghijklmnopqrstuv' administrator
rpi/test/static.sh rpi/cache/test/broken.img          # PI-04 checks fail
```

For the boot suite, give it a `local.env` whose password is not the one of the image: the simulated
tablet then cannot join, and the join check fails.

## Hardware checklist (real Raspberry Pi 4)

Run this after the suites passed, on a real Pi 4 (2 GB or more) with a display, and
a touch screen if the kiosk is to be used that way. Use an image built with a `local.env` whose key
you hold. Tick each step; "Expected" is the result that counts.

| #   | Step                                                  | Expected                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Flash                                                 | `sha256sum --check` of the `.img.xz` passes; `dd` or an imaging tool writes the card without errors; the card has a boot and a root partition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2   | First boot, time to the home page                     | Power on with HDMI connected: the OpenResus home page is on the display within 1 to 2 minutes (README estimate); write down the time from power to the page and from power to the Wi-Fi network appearing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 3   | First boot, no questions                              | No user wizard, no login prompt, no cloud-init messages, no blank screen for more than the first minute                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 4   | The kiosk home page                                   | Landing page full screen, no browser bars, no dialogs; the text is in a proportional sans font (Liberation Sans), not a monospace face; stays on after 15 minutes without touch (no blanking, no power saving of the display)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 5   | Touch                                                 | Taps press buttons, scrolling and dragging work; the on-screen layout reaches the display edges; if the touch is mirrored or offset, write down the display model                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 6   | Sound                                                 | A device scene with an alarm or a beep (HDMI audio, or the jack after the README's `/etc/asound.conf` step) is audible without a user gesture; the volume can be set with `alsamixer`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 7   | A tablet joins the access point                       | The SSID of `local.env` is visible; the tablet joins with the password; it gets an address `10.42.0.x`; Android's "no internet" question is answered as the README says and the tablet stays connected                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 8   | The name and the address                              | On the tablet `http://openresus.local` and `http://10.42.0.1` both open the home page; `https://` does not open (the Pi has no TLS); with another name for the Pi the page may still open (the server does not check the `Host` header), but creating or joining a session fails, because only the three origins of `PUBLIC_ORIGIN` pass the CORS and Socket.IO origin checks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 9   | Session: Pi screen as device, tablet as control panel | Create a session on the tablet, connect the Pi's browser (it is on `http://localhost/`, open the join page) as the device; the monitor shows on the Pi and reacts to the control panel within a second                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 10  | The reverse                                           | Create the session on the Pi screen, connect the tablet as the device; same result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 11  | SSH with the real key                                 | `ssh administrator@10.42.0.1` with the key of `local.env` works and `sudo -n true` succeeds; root, a password and another user are refused; the host key is new after reflashing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 12  | Services and logs                                     | `systemctl is-system-running` is `running` (or only `rpi-*` units failed: note which); `systemctl status openresus kiosk NetworkManager`; `journalctl -p warning -b` has nothing of the server or the kiosk                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 13  | Wi-Fi regulatory and radio                            | `iw reg get` shows the `WIFI_COUNTRY` of `local.env`; `rfkill list` shows Wi-Fi not blocked; `iw dev wlan0 info` shows type AP on the configured channel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 14  | The firewall table at boot                            | `sudo nft list ruleset` shows `table inet openresus_ap` and `table ip nm-shared-wlan0` after a boot without any manual step (the emulated boot sometimes needs the hotspot restarted: see above)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 15  | The wired port and its name                           | `ip -br link` shows the wired port: write down its name (`end0` or `eth0`); the README's `wired-temporary` commands name `eth0`, adjust them if the name is `end0`; with a cable and the profile up, a tablet on the AP still cannot reach the wired network, and the drop counter (`sudo nft list chain inet openresus_ap forward`) rises                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 16  | Reboot persistence                                    | Create a session, `sudo reboot`: the Pi comes back (1 minute); the database file `/var/lib/openresus/openresus.sqlite` is still there and the session list is the same                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 17  | Power loss and the next boot                          | Pull the power during a session, power on again: the Pi boots without a file system check that stops it, the app and the kiosk come up, the database opens; the clock continues from the last save (`date`), not 1970                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 18  | The range in the room                                 | Walk with the tablet to the far side of the room and to the next room: write down the distance and the signal where the page still loads and where the connection breaks off; place the Pi where it works for the whole room                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 19  | Load and temperature                                  | With 4 to 6 devices connected and a session running for 30 minutes: `vcgencmd measure_temp` stays below 80 C, `vcgencmd get_throttled` is `0x0`, no stutter on the Pi's own screen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 20  | Another flash (update)                                | Flash a new image over the card: it boots to the same state; the old session database is gone (documented)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 21  | Touch calibration after a reboot                      | Image built with `TOUCH_CALIBRATION_DEVICE` and `TOUCH_CALIBRATION_MATRIX`: `cat /etc/udev/rules.d/99-openresus-touch-calibration.rules` shows the rule; after `sudo reboot` the taps land where they should and `udevadm info /dev/input/eventN` lists `LIBINPUT_CALIBRATION_MATRIX` with the configured numbers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 22  | Matrix on an absolute mouse                           | A touch device that reports itself as an absolute mouse (`ID_INPUT_MOUSE=1`) and not as a touch screen: the matrix worked with such a monitor on a Raspberry Pi 4. Tap the four corners and the centre with and without the rule and write down the result (and what the device reports itself as)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 23  | Sound card and volume                                 | Image built with `SOUND_CARD`, `SOUND_MIXER_CONTROL` and `SOUND_MIXER_DB`: `aplay -l` shows the configured card id; the configured card plays the alarms; `amixer -c <id> sget <control>` shows the configured dB on the first boot (no saved ALSA state), after unplugging and plugging the card, and after a manual `alsamixer` change followed by a reboot (the configured dB is back, not the saved value: the volume is set after the ALSA restore)                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 24  | Touch calibration helper                              | `ssh administrator@10.42.0.1`, `sudo openresus-calibrate-touch`: the display shows "Please wait" for about 8 s and then nine targets one at a time with the counter `n / 9` and each tap moves to the next one; the helper prints the matrix, the residuals (a few pixels) and the two `local.env` lines, and the kiosk shows the home page again. Run `sudo openresus-calibrate-touch --install`, then `sudo reboot`: `cat /etc/udev/rules.d/99-openresus-touch-calibration.rules` shows the rule, `udevadm info /dev/input/eventN` lists `LIBINPUT_CALIBRATION_MATRIX`, and taps land on the targets of the home page. Press Ctrl+C in the middle of another run: the kiosk shows the home page again. Write down the display model, the device name and its USB ids, the residuals, and whether the device reports itself as a touch screen or as an absolute mouse (row 22; compare the taps with and without the rule) |

Write down the results (date, image version, hardware, times, free notes) and open an issue for
anything that differs from "Expected".
