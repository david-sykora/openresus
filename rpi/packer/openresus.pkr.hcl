# Packer template of the OpenResus Raspberry Pi 4 image (ADR 0025, ADR 0027, PI-01 to PI-16).
#
# It is run by rpi/build.sh inside the packer-builder-arm container, never by hand. The `arm`
# builder (plugin packer-builder-arm, part of that container image) copies the base image, grows its
# root partition, mounts both partitions and runs the provisioning scripts in a chroot with arm64
# programs emulated by qemu-user (binfmt_misc). Paths starting with /work and /rpi are inside the
# container: /rpi is the rpi/ directory (read-only), /work holds the downloaded base image, the
# app build and the outputs of this build.

packer {
  required_version = ">= 1.10.0"
}

variable "image_version" {
  type        = string
  description = "Version of the image: <OpenResus version>-r<N> (PI-09)."
}

variable "git_commit" {
  type        = string
  description = "Commit of OpenResus that the image contains."
}

variable "build_date" {
  type        = string
  description = "UTC time of the build, written to /etc/openresus-image-release."
}

variable "base_image_sha256" {
  type        = string
  description = "sha256 of the decompressed base image /work/base.img (checked by Packer when it copies the file)."
}

variable "image_size" {
  type        = string
  description = "Size of the image file, for example 4G (rpi/lib/grow-image.sh made it that size)."
}

variable "node_version" {
  type        = string
  description = "Node version (the tarball is /work/node.tar.xz); installed to /opt/node/<node_version>."
}

variable "ap_band" {
  type        = string
  description = "Wi-Fi band of the access point: bg or a."
}

variable "ap_channel" {
  type        = string
  description = "Wi-Fi channel of the access point."
}

variable "wifi_country" {
  type        = string
  description = "Two-letter code (capital letters) of the country whose Wi-Fi rules apply (the regulatory domain)."
}

# The optional customisations of rpi/local.env (ADR 0027, PI-12 to PI-15). They hold no secret and
# are empty when the option is off; the scripts 91-touch-calibration.sh and 92-sound-output.sh do
# nothing for an empty value. build.sh passes a variable only when the option is on.
variable "touch_calibration_device" {
  type        = string
  default     = ""
  description = "USB vendor:product id (lower case) of the touch device to calibrate, or empty."
}

variable "touch_calibration_matrix" {
  type        = string
  default     = ""
  description = "The six numbers of the libinput calibration matrix, or empty."
}

variable "sound_card" {
  type        = string
  default     = ""
  description = "ALSA card id of the default sound output, or empty."
}

variable "sound_mixer_control" {
  type        = string
  default     = ""
  description = "Mixer control whose volume is set every time the sound card appears, or empty."
}

variable "sound_mixer_db" {
  type        = string
  default     = ""
  description = "Volume of the mixer control in dB, or empty."
}

# The three variables below hold secrets from rpi/local.env, base64 encoded so that no character
# needs quoting. build.sh gives them to Packer through PKR_VAR_* in an environment file of the
# container (never as arguments of `docker run`), and the shell provisioner below passes them to
# the scripts in a file (use_env_var_file), not on a command line that `ps` would show.
variable "admin_ssh_key_b64" {
  type      = string
  sensitive = true
}

variable "ap_ssid_b64" {
  type      = string
  sensitive = true
}

variable "ap_password_b64" {
  type      = string
  sensitive = true
}

source "arm" "openresus" {
  # The base image was downloaded, hash-checked and decompressed by build.sh.
  file_urls             = ["/work/base.img"]
  file_checksum         = var.base_image_sha256
  file_checksum_type    = "sha256"
  file_target_extension = "img"

  # "reuse": the base image was already grown by rpi/lib/grow-image.sh (the file system tools of the
  # builder image are too old for it); the builder only copies it and mounts the partitions.
  image_build_method = "reuse"
  image_path         = "/work/openresus.img"
  image_size         = var.image_size
  image_type         = "dos"

  # The layout of the Raspberry Pi OS image: firmware partition (FAT) and root partition (ext4).
  image_partitions {
    name         = "boot"
    type         = "c"
    start_sector = "16384"
    filesystem   = "vfat"
    size         = "512M"
    mountpoint   = "/boot/firmware"
  }
  image_partitions {
    name         = "root"
    type         = "83"
    start_sector = "1064960"
    filesystem   = "ext4"
    size         = "0"
    mountpoint   = "/"
  }

  image_chroot_env             = ["PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"]
  qemu_binary_source_path      = "/usr/bin/qemu-aarch64-static"
  qemu_binary_destination_path = "/usr/bin/qemu-aarch64-static"
}

build {
  sources = ["source.arm.openresus"]

  # Files that the provisioning scripts install: the configuration files of rpi/files, the app
  # bundle from the pinned commit, the Node tarball and the pins of this build.
  provisioner "file" {
    source      = "/rpi/files/"
    destination = "/tmp/openresus-files"
  }
  provisioner "file" {
    source      = "/work/app/"
    destination = "/tmp/openresus-app"
  }
  provisioner "file" {
    source      = "/work/node.tar.xz"
    destination = "/tmp/openresus-node.tar.xz"
  }
  provisioner "file" {
    source      = "/work/pins.txt"
    destination = "/tmp/openresus-pins.txt"
  }
  # The staged customisations (PI-15, PI-16): the record lines, the file lists, and copies of the
  # custom files and hooks. build.sh always stages it (empty when nothing is customised);
  # 95-release.sh removes it.
  provisioner "file" {
    source      = "/work/custom/"
    destination = "/tmp/openresus-custom"
  }

  # One concern per script, run in the numeric order of the file names (rpi/provision/NN-*.sh). The
  # custom hooks (PI-15) run inside 94-custom-hooks.sh, after the built-in scripts up to 90-kiosk.sh
  # and before 95-release.sh.
  provisioner "shell" {
    use_env_var_file = true
    scripts          = [for name in sort(fileset("/rpi/provision", "*.sh")) : "/rpi/provision/${name}"]
    environment_vars = [
      "OPENRESUS_IMAGE_VERSION=${var.image_version}",
      "OPENRESUS_GIT_COMMIT=${var.git_commit}",
      "OPENRESUS_BUILD_DATE=${var.build_date}",
      "OPENRESUS_NODE_VERSION=${var.node_version}",
      "OPENRESUS_AP_BAND=${var.ap_band}",
      "OPENRESUS_AP_CHANNEL=${var.ap_channel}",
      "OPENRESUS_WIFI_COUNTRY=${var.wifi_country}",
      "OPENRESUS_TOUCH_DEVICE=${var.touch_calibration_device}",
      "OPENRESUS_TOUCH_MATRIX=${var.touch_calibration_matrix}",
      "OPENRESUS_SOUND_CARD=${var.sound_card}",
      "OPENRESUS_SOUND_CONTROL=${var.sound_mixer_control}",
      "OPENRESUS_SOUND_DB=${var.sound_mixer_db}",
      "OPENRESUS_ADMIN_SSH_KEY_B64=${var.admin_ssh_key_b64}",
      "OPENRESUS_AP_SSID_B64=${var.ap_ssid_b64}",
      "OPENRESUS_AP_PASSWORD_B64=${var.ap_password_b64}",
    ]
  }

  # The package list of the image goes to the manifest (written by the last provisioning script).
  provisioner "file" {
    direction   = "download"
    source      = "/tmp/openresus-packages.txt"
    destination = "/work/packages.txt"
  }

  # The list was only needed for the download; keep the image free of it.
  provisioner "shell" {
    inline = ["rm -f /tmp/openresus-packages.txt"]
  }
}
