# Production Deployment Guide (One-Command Bash Automation)

This repository includes a production-ready, idempotent deployment script ([`scripts/deploy.sh`](scripts/deploy.sh)) that automates pulling the latest repository state, building the Go backend and React/Vite frontend into separate directories, provisioning PostgreSQL and `.env` secrets, configuring systemd + Nginx rate-limiting, verifying live endpoints, and maintaining a **Deployment Status Dashboard**.

---

## Prerequisites

- **Operating System:** Ubuntu 22.04+ or Debian 12+ (recommended; auto-installs missing OS dependencies when run with `sudo`). Other systemd-based Linux distributions are supported if `git`, `curl`, `openssl`, `rsync`, `nginx`, `psql`, Go (`>= 1.21` with `GOTOOLCHAIN=auto` or `1.27+`), and Node.js (`>= 20`) are installed.
- **Privileges:** Root or `sudo` access (not needed when running `--dry-run`).
- **Network Access:** Outbound HTTPS access to GitHub, Go module proxy / `go.dev`, npm registry, and Debian/NodeSource repositories.
- **Ports:** Inbound TCP `80` (and `443` when `--enable-ssl` is used). The Deployment Status Dashboard binds locally to `127.0.0.1:8088` by default.

---

## One-Command Deployment

### Standard Single-Command Deploy (Local PostgreSQL + HTTP)
```bash
sudo bash scripts/deploy.sh
```

### Production Domain + HTTPS (Let's Encrypt via Certbot)
```bash
sudo bash scripts/deploy.sh \
  --domain portal.example.gov.in \
  --enable-ssl \
  --ssl-email ops@example.gov.in
```

### External Managed PostgreSQL DSN
```bash
sudo DATABASE_URL="postgres://appuser:strongpass@db.example.com:5432/handloom_portal?sslmode=require" \
     DOMAIN="portal.example.gov.in" \
     bash scripts/deploy.sh
```

### Safe Dry-Run Simulation (No System Mutation)
```bash
bash scripts/deploy.sh --dry-run --skip-pull --app-root /tmp/handloom-dryrun
```

---

## Configuration Options & Environment Variables

Configuration values can be supplied in three ways (highest precedence first):
1. CLI flags (`--domain`, `--branch`, `--app-root`, etc.)
2. Environment variables (`DOMAIN=...`, `DATABASE_URL=...`, etc.)
3. Env config file (`--config /path/to/file`, or automatically loaded from `/opt/handloom/deploy.env` or `scripts/deploy.env`). See [`scripts/deploy.env.example`](scripts/deploy.env.example).

| Variable | CLI Flag | Default | Description |
|---|---|---|---|
| `REPO_URL` | `--repo-url` | Origin remote / GitHub URL | Git repository to clone/pull |
| `BRANCH` | `--branch` | `main` | Git branch to deploy |
| `APP_ROOT` | `--app-root` | `/opt/handloom` | Base root holding separated subdirectories |
| `DOMAIN` | `--domain` | `_` | Nginx `server_name` (`_` = catch-all IP/host) |
| `ALLOWED_ORIGINS` | — | Auto from `DOMAIN` | Comma-separated backend CORS allowlist |
| `BACKEND_PORT` | `--backend-port` | `8080` | Internal Go server listen port |
| `VITE_API_BASE_URL` | `--api-base` | `/api/v1` | API base URL embedded into frontend bundle |
| `DATABASE_URL` | `--database-url` | Auto-provisioned local DSN | PostgreSQL connection string |
| `UPLOAD_DIR` | — | `./uploads` | Upload location. On Render, set this to the absolute mount path of a persistent disk (for example `/var/data/uploads`). |
| `SKYNET_UPLOAD_URL` | — | `https://skynet.codexp.in/api/v1/upload?project=mhhdcl-handloon` | Remote upload endpoint used when `SKYNET_UPLOAD_TOKEN` is set. |
| `SKYNET_UPLOAD_TOKEN` | — | — | Enables durable remote document storage and retrieval on Render. |
| `DB_HOST` / `DB_PORT` | — | `127.0.0.1` / `5432` | Local PostgreSQL host/port when auto-provisioning |
| `DB_NAME` / `DB_USER` | — | `handloom_portal` / `handloom_app` | Local DB & role created idempotently |
| `ENABLE_SSL` | `--enable-ssl` | `false` | Enables Certbot TLS setup & `ENFORCE_HTTPS=true` |
| `SSL_EMAIL` | `--ssl-email` | — | Let's Encrypt registration email (with `--enable-ssl`) |
| `STATUS_BIND` | `--status-bind` | `127.0.0.1` | Bind IP for Deployment Status Dashboard |
| `STATUS_PORT` | `--status-port` | `8088` | Port for Deployment Status Dashboard |
| `SKIP_PULL` | `--skip-pull` | `false` | Deploy local checkout without `git pull` |
| `SKIP_TESTS` | `--skip-tests` | `false` | Skip `go test ./...` (`go vet` still runs) |

---

## Directory Layout Created on Target Server

Backend runtime secrets/uploads and frontend static files live in strictly separate directories:

```text
/opt/handloom/
├── src/                        # Git checkout used for building releases
├── backend/                    # Isolated backend runtime (owned by handloom:handloom, mode 0750)
│   ├── bin/handloom-server     # Compiled static Go binary (mode 0750)
│   ├── .env                    # Production backend secrets (mode 0600, preserved on reruns)
│   ├── uploads/                # Uploaded KYC documents (outside Nginx web root)
│   └── logs/audit/             # Date-partitioned tamper-resistant audit logs
├── frontend/                   # Isolated frontend web assets
│   ├── .env                    # Frontend build configuration
│   └── dist/                   # Vite production bundle served by Nginx (mode 0755/0644)
└── status/                     # Deployment Status Dashboard data & UI
    ├── index.html              # Self-contained status dashboard (HTTP + offline fallback)
    └── status.json             # Machine-readable step timeline & logs

/var/log/handloom/
├── deploy-YYYYMMDD-HHMMSS.log  # Full redacted log for every deployment run
└── latest.log                  # Symlink to the latest deployment log
```

---

## Deployment Status Dashboard

At every pipeline step transition (`preflight` -> `verify_deploy`), `scripts/deploy.sh` writes both:
- **`<APP_ROOT>/status/status.json`** — Run ID, overall status (`RUNNING` / `SUCCESS` / `FAILED`), git commit, elapsed time, per-step status (`PENDING` / `RUNNING` / `SUCCESS` / `FAILED` / `SKIPPED`), duration, and sanitized recent logs.
- **`<APP_ROOT>/status/index.html`** — Live auto-refreshing status web UI (also embeds the JSON snapshot directly so opening `file:///opt/handloom/status/index.html` works even if Nginx failed to start).

### Viewing the Dashboard
- **Terminal:** Printed automatically on completion or failure, showing every step's status, duration, and diagnostics.
- **On the Server Browser / Loopback HTTP:** Open `http://127.0.0.1:8088/`
- **From Your Workstation via SSH Tunnel:**
  ```bash
  ssh -N -L 8088:127.0.0.1:8088 user@your-server-ip
  # Then open http://localhost:8088 in your browser
  ```

### Uploaded Document Storage on Render

Render's default service filesystem is ephemeral. To keep candidate documents across deploys, configure one of these storage options:

- Set `SKYNET_UPLOAD_TOKEN` (and optionally `SKYNET_UPLOAD_URL`) to use the configured remote document store.
- Attach a Render persistent disk mounted at `/var/data`, then set `UPLOAD_DIR=/var/data/uploads`.

The backend rejects uploads with `UPLOAD_STORAGE_UNAVAILABLE` when it detects Render's default relative upload directory and no remote storage token. This prevents returning a successful upload URL for a file that will disappear on the next deploy. Existing files already lost from ephemeral storage must be restored from a backup or re-uploaded.

---

## Idempotency, Error Handling & Verification

- **Fail-Fast Traps:** Uses `set -Eeuo pipefail` plus `ERR` and `EXIT` traps. Any command failure marks the active step `FAILED`, logs the exact line and redacted command, updates `status.json` / `index.html`, and exits non-zero instead of silently continuing.
- **Secret Preservation:** Reruns reuse your existing `JWT_SECRET` and `DATABASE_URL` inside `<APP_ROOT>/backend/.env` (`0600`) so active sessions remain valid.
- **Concurrency Protection:** Uses an exclusive `flock` lock (`/var/lock/handloom-deploy.lock`) so parallel invocations cannot corrupt in-progress builds.
- **Post-Deploy Checks:** Verifies active `systemd` units (`handloom-backend`, `nginx`), direct Go health endpoint (`GET /healthz`), Nginx-proxied PostgreSQL API (`GET /api/v1/categories`), frontend SPA HTML (`GET /`), and status endpoint (`GET /status.json`).
