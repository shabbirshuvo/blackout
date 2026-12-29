terraform {
  required_version = ">= 1.10"
  required_providers {
    docker = {
      source  = "kreuzwerker/docker"
      version = "~> 4.7"
    }
  }
}

provider "docker" {
  host = var.docker_host
}

locals {
  root = abspath("${path.module}/..")
  # Everything that ends up in the image. A change here builds a new image.
  sources = sort(concat(
    ["Dockerfile", ".dockerignore", "backend/pyproject.toml", "backend/uv.lock",
    "frontend/package.json", "frontend/package-lock.json", "frontend/index.html", "frontend/vite.config.ts", "frontend/tsconfig.json"],
    [for f in fileset(local.root, "backend/{src,migrations}/**") : f if !strcontains(f, "__pycache__")],
    [for f in fileset(local.root, "frontend/{src,public,build,scripts}/**") : f if !startswith(f, "frontend/public/models/")],
    tolist(fileset(local.root, "shared/**")),
    tolist(fileset(local.root, "lab/{model,ocr}/**")),
  ))
  version = substr(sha1(join("", [for f in local.sources : "${f}${filesha1("${local.root}/${f}")}"])), 0, 12)
}

resource "docker_image" "app" {
  name         = "blackout:${local.version}"
  keep_locally = false
  build {
    context = local.root
  }
}

resource "docker_volume" "data" {
  name = "blackout-data"
  lifecycle {
    # Holds all accounts and the daily copies.
    prevent_destroy = true
  }
}

resource "docker_container" "app" {
  name    = "blackout"
  image   = docker_image.app.image_id
  restart = "unless-stopped"
  memory  = 128
  # The same number as memory means: no swap.
  memory_swap = 128

  env = [
    "SECURE_COOKIES=${var.https}",
    # Without the right address here, all visitors behind a proxy share one login limit.
    "FORWARDED_ALLOW_IPS=${var.trusted_proxy}",
  ]

  ports {
    internal = 8200
    external = var.port
    ip       = "127.0.0.1"
  }

  mounts {
    type   = "volume"
    source = docker_volume.data.name
    target = "/data"
  }

  # Mounted as a file, so no secret gets into the Terraform state.
  mounts {
    type      = "bind"
    source    = coalesce(var.env_file, "${local.root}/.env")
    target    = "/run/blackout.env"
    read_only = true
  }

  read_only     = true
  tmpfs         = { "/tmp" = "rw,noexec,nosuid,size=16m" }
  security_opts = ["no-new-privileges:true"]
  capabilities {
    drop = ["ALL"]
  }

  log_driver = "json-file"
  log_opts   = { "max-size" = "5m", "max-file" = "3" }

  wait         = true
  wait_timeout = 90
}
