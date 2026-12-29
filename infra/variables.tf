variable "docker_host" {
  description = "Docker to use. Later this can be a server, e.g. ssh://user@server."
  type        = string
  default     = "npipe:////./pipe/docker_engine"
}

variable "port" {
  description = "Port on this computer. Only reachable from the computer itself."
  type        = number
  default     = 8205
}

variable "https" {
  description = "Set to true behind HTTPS. Browsers then send the login cookie only over HTTPS."
  type        = bool
  default     = false
}

variable "trusted_proxy" {
  description = "Address of the reverse proxy as the container sees it (often the Docker gateway). Login limits count per visitor only if this is right."
  type        = string
  default     = "127.0.0.1"
}

variable "env_file" {
  description = "Path to the file with the secrets on the Docker machine. Empty: .env in the project."
  type        = string
  default     = ""
}
