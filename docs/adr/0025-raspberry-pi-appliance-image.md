# 0025 Production build, container image and Raspberry Pi appliance image

Status: accepted (2026-12-13)

## Context

OpenResus runs only from the source tree: `pnpm dev:server` runs the server through `tsx`, and
`pnpm dev` serves the web app through Vite, which proxies `/api` and `/socket.io` to the server
(`apps/web/src/dev/dev-proxy.ts`). There is no production build (`docs/ideas.md`, "Platform and
deployment"). Training rooms often have no reliable network, and a laptop with a developer setup
is a poor fit for an instructor.

A Raspberry Pi 4 image can work as an offline appliance:

- its own Wi-Fi access point;
- the session server;
- a kiosk browser on the Pi's own display that opens the home page at boot;
- SSH for one administrator.

The image must be built automatically, versioned simply and tested. A container
image for amd64 and arm64 serves everyone who has a server.

Relevant facts:

- the server uses the built-in `node:sqlite` and has no native modules;
- it reads its SQL migrations from disk relative to its own file;
- the web app uses history routing;
- the default `@fastify/helmet` Content Security Policy contains `upgrade-insecure-requests`,
  which breaks plain-HTTP origins other than `localhost`.

## Decision

1. **Production mode of the app.** The server is bundled into one ESM file for Node 24, with the
   SQL migrations alongside. When the new optional variable `WEB_ROOT` is set, the server serves
   the built web app itself (static files plus a fallback to `index.html` for client routes). One
   process serves the pages, `/api` and Socket.IO, so the security headers stay in helmet
   (SE-05). The CSP omits `upgrade-insecure-requests` unless every public origin is HTTPS. The
   development setup does not change.
2. **Image build.** The image is the official Raspberry Pi OS Lite arm64 (Trixie) image, pinned by
   URL and sha256. Packer with the `packer-builder-arm` plugin customises it with bash
   provisioning scripts in a qemu-user chroot. The build runs in Docker on an x86 host, and its
   only entry point is `rpi/build.sh`. All of it lives in `rpi/`.
3. **Pins and versions.** `rpi/versions.env` pins every input that can be pinned: the base image,
   the Node tarball, the builder container, the OpenResus git ref and the image revision `N`. The
   image version is `<OpenResus version>-r<N>`, and a release is the git tag `rpi/v<version>`.
   Each build writes a manifest (pins, commit, installed packages) and
   `/etc/openresus-image-release`. Packages from the OS repositories are recorded in the manifest,
   not pinned, because those repositories offer no snapshots.
4. **Network.** The Pi is an access point only and fully offline:
   - a NetworkManager hotspot with DHCP at 10.42.0.1/24;
   - Wi-Fi country CZ, 2.4 GHz channel 6 by default;
   - the name `openresus.local` through mDNS and the hotspot's DNS;
   - no uplink and no NAT, and the wired port is not configured.
5. **Users.**
   - Root is locked.
   - `administrator` is the only login, by SSH key only, with sudo without a password.
   - The server runs as `openresus`, and the kiosk (a Wayland kiosk compositor running Chromium)
     as `kiosk`; neither has sudo.
   - The key, the AP name and the AP password are build inputs from an untracked file, never
     committed.
6. **Tests.** The image has three test layers:
   - static checks of the built image in a chroot;
   - a boot test in QEMU (`virt` machine with a generic arm64 kernel over a disposable overlay,
     simulated radios for the access point);
   - a manual checklist on real hardware.

   None of them is part of `pnpm gate`.

7. **Container image.** The same production build also ships as a multi-architecture container
   image (linux/amd64 and linux/arm64) for Docker Hub:
   - `docker/Dockerfile` builds it in multiple stages: the app is built once on the build
     platform, and the final stage only copies files onto a Node 24 slim base pinned by digest;
   - it runs as a non-root user, with the database in a `/data` volume and a health check on
     `/api/health`;
   - `docker/build.sh` builds it with buildx;
   - the repository name is a variable (default `openresus/openresus`);
   - the tags are `<version>`, `<major>.<minor>` and `latest`;
   - it is pushed by hand, with `--push` after `docker login`; CI does not publish.

   The Raspberry Pi image does not use the container: it installs the same build natively, which
   needs less memory and boots faster.

## Consequences

- The app has a production mode, which both the container image and the Raspberry Pi image use. It
  adds one runtime dependency to the server (static file serving) and an explicit esbuild dev
  dependency.
- Publishing the container image is a manual step. Moving it to CI later needs a
  change to the protected workflow files and a registry secret.
- The image is updated by reflashing, which loses the session database. This is acceptable
  because sessions are short-lived training data.
- The Pi 4 has no real-time clock, and without network time the clock continues from the last
  shutdown (`fake-hwclock`). Session timestamps and retention follow that clock.
- Building and booting the image needs Docker with privileged containers and an arm64 binfmt
  registration on the host. The image build and its tests are not in CI.
- Shell scripts and Packer files are outside the TypeScript rules and coverage. They are checked
  by shellcheck, `packer validate` and the image tests instead.
- ADR 0006 (Fastify, Socket.IO and shared Zod schemas) stays in force; this ADR extends it with
  static serving.

## Notes

**Note (1.3.0).** Two details of the decisions above changed;
nothing else did.

- Decision 3: `rpi/versions.env` no longer pins the OpenResus git ref. `rpi/build.sh` builds the
  checked-out commit, or the commit that `--ref` names. The release file and the manifest of the
  image still record the full commit hash and the version.
- Decision 4: the Wi-Fi country is no longer fixed at CZ. It is the required key `WIFI_COUNTRY` of
  `rpi/local.env` with no default, so that nobody ships a wrong regulatory domain by accident. The
  2.4 GHz channel 6 default stays.

The image is not published (README of `rpi/`): whoever needs one builds it.
