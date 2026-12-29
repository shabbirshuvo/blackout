# Deployment

Blackout runs as one container. It needs 128 MB of memory (building it needs more), about 1 GB of disk and, on a server, a domain with HTTPS.

## On a server

1. Put `.env` on the server. Other users must not be able to read it.
2. Run Terraform with these settings:

| Setting | Value |
|---|---|
| `docker_host` | `ssh://user@server` |
| `https` | `true`, so that browsers send the login only over HTTPS |
| `env_file` | Path of `.env` on the server |
| `trusted_proxy` | Address of the web server in front, as the container sees it (often the Docker gateway). If it is wrong, all visitors share one login limit |

3. Let a web server such as Caddy or nginx pass everything to `127.0.0.1:8205`. It must keep the headers of the app: the content security policy and the two `Cross-Origin` headers are part of the protection and the speed.
4. Check that the page opens, the sample letter can be cleaned, `/api/health` answers, and the page loads again without a connection.

## Legal pages

The legal notice and the privacy policy take the operator from `SITE_IMPRINT_NAME`, `SITE_IMPRINT_ADDRESS`, `SITE_IMPRINT_EMAIL` and `SITE_HOSTING` in `.env`. The texts are written for a private operator in Germany. Check them before you publish your own copy; they are not legal advice.

## Updates

`terraform apply` builds a new image when the code has changed. Accounts stay in the volume `blackout-data`. To go back, check out the older version and apply again. Make a copy of the data first.

## Backups

- The container writes one copy per day to `/data/backups` and keeps 14.
- Copy to your computer: `bash scripts/data.sh backup`
- Put a copy back: `bash scripts/data.sh restore <file>`
- For a server, put `DOCKER_HOST=ssh://user@server` in front.
