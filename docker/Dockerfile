# OpenResus container image for linux/amd64 and linux/arm64 (ADR 0025, decision 7).
#
# Build it with docker/build.sh from the repository root (the build context). The app is built
# once on the build platform, so building for another platform needs no emulation; the final
# stage only copies files onto the base image of the target platform.
#
# Updating the pin: see "Updating the base image" in docker/README.md.

# Node 24 on Debian slim, one multi-platform index pinned by digest (tag 24-slim, Node 24.24.0, 2026-12-17).
ARG NODE_IMAGE=node:24-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

# ---------------------------------------------------------------------------------------------
# Build stage: runs on the build platform, never emulated (DK-01).
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build

# HUSKY=0: the `prepare` script must not touch git hooks in a build without a repository.
ENV CI=true \
    HUSKY=0 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0

WORKDIR /repo

# pnpm comes from the `packageManager` field of package.json, through corepack.
RUN corepack enable

COPY . .

RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# Web app to apps/web/dist, server bundle to dist/server/bin/main.mjs, migrations to dist/migrations.
# Both builds write the licence files: LICENSE, THIRD-PARTY-NOTICES.txt and OFL.txt to dist/,
# LICENSE.txt and THIRD-PARTY-NOTICES.txt to apps/web/dist. They fail when a licence text is missing.
RUN pnpm build && pnpm build:server

# An empty folder that the final stage turns into the owned /data (no RUN step there, DK-03).
RUN mkdir /empty-data

# ---------------------------------------------------------------------------------------------
# Final stage: no --platform here, so buildx picks the base image of each target platform
# ($TARGETPLATFORM); only COPY steps run for it (DK-01).
FROM ${NODE_IMAGE} AS runtime

ARG IMAGE_VERSION=unknown
ARG IMAGE_REVISION=unknown
ARG IMAGE_SOURCE=unknown
ARG IMAGE_CREATED=unknown

# The bundle looks for `../../migrations` relative to its own file, so the build output keeps its
# layout: /app/server/bin/main.mjs and /app/migrations, with the licence files in /app. The web app
# goes to /app/web.
WORKDIR /app
COPY --from=build /repo/dist/ /app/
COPY --from=build /repo/apps/web/dist/ /app/web/

# The database folder belongs to the runtime user; a named volume copies this owner on first use.
COPY --from=build --chown=node:node /empty-data/ /data/

ENV HOST=0.0.0.0 \
    PORT=3000 \
    WEB_ROOT=/app/web \
    OPENRESUS_DB_PATH=/data/openresus.sqlite \
    PUBLIC_ORIGIN=http://localhost:3000

USER node
VOLUME /data
EXPOSE 3000
STOPSIGNAL SIGTERM

# The slim image has no curl: Node's own fetch asks the health route (DK-04).
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT??3000)+'/api/health',{signal:AbortSignal.timeout(4000)}).then((r)=>process.exit(r.ok?0:1),()=>process.exit(1))"]

LABEL org.opencontainers.image.title="OpenResus" \
      org.opencontainers.image.description="Open-source simulator of medical devices for resuscitation training. A training tool, not a medical device." \
      org.opencontainers.image.version="${IMAGE_VERSION}" \
      org.opencontainers.image.revision="${IMAGE_REVISION}" \
      org.opencontainers.image.source="${IMAGE_SOURCE}" \
      org.opencontainers.image.licenses="GPL-3.0-only" \
      org.opencontainers.image.created="${IMAGE_CREATED}"

CMD ["node", "server/bin/main.mjs"]
