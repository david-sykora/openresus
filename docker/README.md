# OpenResus container image

The container image runs OpenResus from the production build: one process serves the web app,
`/api` and Socket.IO on one port. It runs as the non-root user `node` (uid 1000), keeps its database
in the volume `/data` and reports its health. It is the preferred way to run OpenResus.

The maintainer publishes the image on Docker Hub as `openresus/openresus`, for `linux/amd64` and
`linux/arm64`. You need only Docker to run it; you can also build it yourself ("Building the image").

| Tag               | What it is                                  |
| ----------------- | ------------------------------------------- |
| `latest`          | the latest release                          |
| `<major>.<minor>` | the latest patch of one version, like `1.3` |
| `<version>`       | one release, like `1.3.1`                   |

The licences are in the image: `/app/LICENSE` (GPL-3.0), `/app/THIRD-PARTY-NOTICES.txt` (the packages
of the server), `/app/OFL.txt` (the screen fonts) and `/app/web/THIRD-PARTY-NOTICES.txt` (the packages,
fonts and data of the web app, linked from its About dialog).

OpenResus is a training tool, not a medical device, and must never be used for patient care. See
the [disclaimer](../docs/disclaimer.md).

## Quick start

Find the address of the computer in your network (`hostname -I` on Linux, `ipconfig` on Windows). Here
it is `192.168.1.20`; replace it with yours.

```sh
docker run --detach --name openresus --restart unless-stopped \
  --publish 0.0.0.0:3000:3000 \
  --volume openresus-data:/data \
  --env PUBLIC_ORIGIN=http://192.168.1.20:3000 \
  openresus/openresus:latest
```

Docker pulls the image on the first run. Open `http://192.168.1.20:3000` on the computer and on every
other device in the network; `docker ps` shows `healthy` after a few seconds. The port is published on
every interface of the computer (`0.0.0.0`), so read "Security when you expose it" first.

- `PUBLIC_ORIGIN` must be the address the browsers open, exactly as typed: scheme, host and port, no
  path. Only this origin passes CORS and the Socket.IO origin check. Several addresses are separated
  by commas.
- If you publish the container on another host port (`--publish 0.0.0.0:8080:3000`), use that port in
  the address too.

### Docker Compose

Copy [`compose.example.yaml`](compose.example.yaml) as `compose.yaml` into a folder of its own,
adjust it and run `docker compose up --detach` there. It has a named volume, the port,
`PUBLIC_ORIGIN`, `restart: unless-stopped` and a `stop_grace_period` of 20 s.

### Health check

The health check asks `/api/health` every 30 s (timeout 5 s, start period 10 s, 3 retries) with
Node's own `fetch`, because the slim image has no curl.

### Stopping

The server shuts down cleanly on `SIGTERM` (the image sets `STOPSIGNAL SIGTERM`) and closes open
connections after about 10 s. `docker stop` waits 10 s by default before it kills the container;
with open connections use `docker stop -t 20 openresus`. In Compose, `stop_grace_period: 20s` does
the same.

## Variables

Every server variable can be set with `--env` (or `environment:` in Compose). The image sets the
first five; the others keep the server default. A wrong value stops the server at start with a
message that names the variable.

| Variable                       | Default in the image     | Meaning                                                                                                          |
| ------------------------------ | ------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `HOST`                         | `0.0.0.0`                | Interface the server listens on. In the container it must stay `0.0.0.0` so the published port works.            |
| `PORT`                         | `3000`                   | Port inside the container. Change the published port with `--publish`, not this.                                 |
| `WEB_ROOT`                     | `/app/web`               | Folder of the built web app.                                                                                     |
| `OPENRESUS_DB_PATH`            | `/data/openresus.sqlite` | SQLite database file; its folder is the volume.                                                                  |
| `PUBLIC_ORIGIN`                | `http://localhost:3000`  | Origin or comma-separated origins the browsers open (CORS and Socket.IO). Set it for access from other machines. |
| `LOG_LEVEL`                    | `info`                   | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`.                                                  |
| `SESSION_RETENTION_DAYS`       | `30`                     | Days ended sessions keep their logs and reports.                                                                 |
| `MAX_SESSIONS_PER_IP_PER_HOUR` | `20`                     | Sessions one client address may create per hour.                                                                 |
| `MAX_DEVICES_PER_SESSION`      | `8`                      | Devices connected to one session at the same time.                                                               |
| `MAX_INSTRUCTORS_PER_SESSION`  | `4`                      | Instructor connections to one session at the same time.                                                          |
| `TRUST_PROXY`                  | `false`                  | Number of reverse proxies in front of the container whose `X-Forwarded-For` is trusted. Set it only behind one.  |
| `ANALYTICS_SCRIPT_URL`         | not set                  | Optional. The tracker script of your own Umami instance; with the next one it switches analytics on.             |
| `ANALYTICS_WEBSITE_ID`         | not set                  | Optional. The website id (a UUID) of that instance; needed together with the script address.                     |
| `ANALYTICS_RECORDER_URL`       | not set                  | Optional. The session recorder script on the same origin; adds replay, on by default with an opt-out in About.   |

- The full rules of each variable are in [`.env.example`](../.env.example) and
  [`apps/server/README.md`](../apps/server/README.md).
- The image sets no `ANALYTICS_` variable, so it measures nothing until you pass them; what they do
  is in [`docs/deployment.md`](../docs/deployment.md) ("Optional analytics").
- The container serves plain HTTP. For HTTPS, put a reverse proxy in front of it and set
  `PUBLIC_ORIGIN` to the `https:` address (and `TRUST_PROXY=1`).

## Security when you expose it

OpenResus is made for a trusted network: a training room, a school or hospital training network, or
one computer. It has no accounts: whoever can reach the address can create trainings, whoever knows
a six-character training code can join one with a device, and whoever has the control link
(`/control/<id>#t=<token>`) controls that training. Read "Security when you expose it" in
[`SECURITY.md`](../SECURITY.md#security-when-you-expose-it) before you let other machines reach the
container. For the container in particular:

- **It speaks plain HTTP**, so the instructor's token travels unencrypted and anyone who can watch
  the network traffic can read it. The protection on a training network is the network itself (for
  example a Wi-Fi network with a password).
- **Do not expose it to the internet** without a reverse proxy that you run, that terminates TLS and
  that controls who may connect. [`docs/deployment.md`](../docs/deployment.md) shows how.
- **A published port is reachable from the network.** `--publish 0.0.0.0:3000:3000` listens on every
  interface of the host, and Docker's own firewall rules can bypass a host firewall such as `ufw`.
  To keep the app on this computer, publish on the loopback address:
  `--publish 127.0.0.1:3000:3000`.
- Do not enter real patient data. The record of a training stays in the volume for
  `SESSION_RETENTION_DAYS` days after it ends.

How to report a vulnerability is in [`SECURITY.md`](../SECURITY.md) too.

## Data and backup

The database is the file `/data/openresus.sqlite` (with `-wal` and `-shm` files while the server
runs). The image declares `/data` as a volume owned by uid 1000, so a named volume works at once. A
bind mount (`--volume /srv/openresus:/data`) must be a folder that uid 1000 may write:
`sudo chown 1000:1000 /srv/openresus`.

Sessions are short-lived training data; the server deletes ended sessions after
`SESSION_RETENTION_DAYS`. To back up the volume, stop the container first, so the database is
complete, then archive it:

```sh
docker stop -t 20 openresus
docker run --rm --user root --entrypoint tar \
  --volume openresus-data:/data:ro --volume "$PWD:/backup" \
  openresus/openresus:latest czf /backup/openresus-data.tgz -C /data .
docker start openresus
```

To restore, stop the container, empty the volume and extract the archive into it (as root), then
fix the owner with `chown -R 1000:1000 /data` in the same container.

## Upgrade

The database stays in the volume, and the server applies pending migrations when it starts. A
database that a newer version has written is refused by an older one, so back up first (above) and
keep the backup if you may want to go back. Then pull the new version and start it with the same
volume:

```sh
docker pull openresus/openresus:latest
docker stop -t 20 openresus
docker rm openresus
docker run ...   # the same command as before, with the same volume
```

With Compose: `docker compose pull && docker compose up --detach` (Compose recreates the container
when the image changed). To stay on one version, use a tag such as `openresus/openresus:1.3` instead
of `latest`.

## Building the image

You need this only for a changed copy or to check the build; to run OpenResus, use the published
image. The build runs in Docker, downloads the Node base image and the npm packages (so it needs the
network) and takes a few minutes.

By default a local build has the same name as the published image and replaces it in your own Docker
engine until the next `docker pull`. Set `IMAGE_REPO` to another name (`IMAGE_REPO=my/openresus`) to
keep the two apart.

### Prerequisites

On the machine that builds:

- **Docker with the buildx plugin** (`docker buildx version` must work), and permission to run it.
- **git and a clone of the repository.** The script reads the commit with `git`, so an archive of the
  files without `.git` does not work.
- **Node.js on the host**, any current version: the script only reads the version from `package.json`
  with `node -p`. The build itself uses the Node of the base image.
- **bash**, and `curl` if you run the test script `docker/test.sh`.

`docker/build.sh` checks these first and names the one that is missing.

### Commands

Run the scripts from anywhere; the build context is the repository root.

```sh
docker/build.sh --load          # image for this machine, tagged openresus/openresus:<version>, :<major>.<minor> and :latest
docker/build.sh --build         # both platforms, keeps nothing (checks that the build works)
docker/test.sh                  # builds, starts and checks the image (see below)
```

`docker/build.sh` without arguments prints the usage and builds nothing. A build prints which
commit it builds.

| Option or variable  | Meaning                                                         |
| ------------------- | --------------------------------------------------------------- |
| `--platform <list>` | selects the platforms                                           |
| `--load`            | loads a single-platform build into the local engine             |
| `--push`            | pushes to the registry of `IMAGE_REPO` ("Publishing the image") |
| `IMAGE_REPO`        | the repository name (default `openresus/openresus`)             |

The build gives the image three tags, from the `version` of `package.json`: `<version>`,
`<major>.<minor>` and `latest`. The version is also the label `org.opencontainers.image.version`,
and the commit that was built is the label `org.opencontainers.image.revision`.

`.dockerignore` keeps `node_modules`, build output, `.git`, local working folders, `.env*`
(except `.env.example`), `.brandguard`, local data and `*.sqlite*` out of the build context, at any
depth (`.dockerignore` patterns without `**/` match only at the root). The whole folder `rpi/` stays
out too: it holds the Wi-Fi password and the custom files of a Raspberry Pi build. `docker/test.sh`
checks the context with a probe build.

If you built the container image with an earlier `.dockerignore` on a machine that also builds the
Raspberry Pi image, `rpi/local.env` may be in the build cache: clear it with
`docker builder prune --all` (and on a remote builder, `docker buildx prune --all --builder <name>`).

### Both platforms

- A build for both platforms needs a builder that can do multi-platform builds: Docker with the
  containerd image store, or one created with
  `docker buildx create --name openresus-multiarch --driver docker-container`, used through
  `BUILDX_BUILDER=openresus-multiarch`. `--load` for one platform needs none.
- Building needs no emulation: the app is built once on the build platform (never emulated), and
  the final stage only copies files onto the base image of the target platform, so no step runs
  inside the arm64 image.
- Running the arm64 image on an amd64 machine does need emulation. Register it once with
  `docker run --privileged --rm tonistiigi/binfmt --install arm64` (pin the image by digest in your
  own setup). `docker/test.sh` checks the arm64 image only when it can run it, and prints that it
  skipped it otherwise.

### What `docker/test.sh` checks

The script publishes the container port on `127.0.0.1` at a free host port chosen by the system, so
it never collides with a development server on port 3000 or 5173. For each platform it checks:

- the labels, user, volume, port, defaults and health check of the image;
- that no `.env`, database, `.git` or local working folder is inside;
- that the container becomes `healthy`;
- `/`, `/d/ABC123` and `/api/health`;
- that the server runs as uid 1000;
- that the database file appears in the volume and a session survives a stop and start;
- the clean exit on `SIGTERM`;
- the image size.

Every check prints a line that starts with its requirement ID, and the script exits non-zero on a
failure. It removes its containers, volumes and images (`KEEP_TEST_IMAGES=1` keeps the images).

### Requirements

The comments of the sources and the lines of `docker/test.sh` name these ids:

| ID    | Requirement                                                                                                                                                                                |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| DK-01 | The image holds only the server bundle, the migrations, the web build and the licence files. The build runs on the build platform without emulation; the base images are pinned by digest. |
| DK-02 | Nothing local, secret or generated goes into the build context or the image.                                                                                                               |
| DK-03 | The container runs as the user `node` (uid 1000) with the documented defaults and `/data` as its volume, and stops cleanly on `SIGTERM`.                                                   |
| DK-04 | The health check asks `/api/health` with the `fetch` of Node.js.                                                                                                                           |
| DK-05 | The image carries the labels with its title, version, commit, source and licence.                                                                                                          |
| DK-06 | `docker/build.sh` builds one or both platforms and pushes only a clean, tagged commit.                                                                                                     |
| DK-09 | `docker/test.sh` starts the image of each platform and checks the pages, the health route and that the data survives a restart.                                                            |

### Updating the base image

`docker/Dockerfile` pins one multi-platform Node 24 image by digest in the argument `NODE_IMAGE`
(`node:24-slim@sha256:...`); the build stage and the final stage use it. Update it for security
updates of the base image and for a new Node 24 release:

```sh
docker buildx imagetools inspect node:24-slim    # copy the line "Digest: sha256:..."
```

Put that digest into `NODE_IMAGE`, run `docker/test.sh`, and commit the change with the new date in
the comment above it. pnpm comes from the `packageManager` field of `package.json`.

### Checking the scripts

```sh
docker run --rm --volume "$PWD:/mnt:ro" --workdir /mnt \
  koalaman/shellcheck@sha256:bb596a0d169b85ddd81d8b6d3a2ff6d5baf5fca10b97f575ebc647c3dff62b3d \
  docker/build.sh docker/test.sh
```

## Publishing the image

Only the maintainer pushes `openresus/openresus`, by hand, for a release; CI does not publish. You
can push your own build the same way to a registry that you own, with a name that you own
(`IMAGE_REPO=<your-registry>/<name>`). `docker login` first, then:

1. Check out the commit you build. The working tree must be clean and the version in the root
   `package.json` the one you want to release.
2. Tag it: `git tag v<version>`. The script refuses to push a commit without that tag, so that a
   pushed image can be traced to a commit.
3. Run `docker/build.sh --push`, for your own registry with `IMAGE_REPO=<your-registry>/<name>` in
   front. It builds `linux/amd64` and `linux/arm64` and pushes the manifest list with the tags
   `<version>`, `<major>.<minor>` and `latest`. It refuses to push when the working tree is not
   clean, when `HEAD` has no tag `v<version>`, and when `--platform` names anything but the two
   default platforms (a single-platform push would replace the manifest list).
4. Check the result: `docker buildx imagetools inspect openresus/openresus:<version>` (or your own
   name) must list both platforms, and `docker run` of the pulled image must become `healthy`.

The label `org.opencontainers.image.source` is the address of this project's repository; set
`IMAGE_SOURCE` to your own source address if you build a modified copy.
