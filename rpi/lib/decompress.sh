#!/usr/bin/env bash
# Runs inside the app build container (not on the host): decompresses an .img.xz file to a raw image,
# using all cores. Arguments: compressed-file output-file
set -euo pipefail

xz --decompress --stdout --threads=0 "$1" >"$2"
