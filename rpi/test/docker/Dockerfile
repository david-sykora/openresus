# Tools of the image test suites (rpi/test/static.sh and boot.sh): QEMU for the emulated boot, the
# file system and image tools for the static checks, and the clients (ssh, curl, socat) for the boot
# checks. The base is pinned by digest (see TOOLS_BASE_IMAGE in rpi/test/versions.env, which the
# build argument below receives); the Debian packages come from the OS repositories and cannot be
# pinned. ensure_tools_image in rpi/test/lib/test-common.sh builds this file once and tags the result with a hash of it.
ARG TOOLS_BASE_IMAGE
FROM ${TOOLS_BASE_IMAGE}
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
 && apt-get install --yes --no-install-recommends \
      ca-certificates curl socat openssh-client xz-utils gzip cpio kmod \
      util-linux mount fdisk e2fsprogs dosfstools iproute2 procps python3 imagemagick \
      qemu-system-arm qemu-utils \
 && rm -rf /var/lib/apt/lists/*
