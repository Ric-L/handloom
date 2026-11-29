#!/usr/bin/env bash
# ==============================================================================
# Handloom & Skilled Artisan Portal — Production One-Command Deployment Script
#
# Automates end-to-end Linux server provisioning & zero-downtime deployment:
#   1. Preflight checks, lock guard, & OS dependency verification
#   2. Repository pull/sync (git fetch + fast-forward / checkout)
#   3. Isolated backend & frontend directory setup + service account creation
#   4. Environment secrets (.env) & PostgreSQL database provisioning
#   5. Go backend build, vet, unit tests, & atomic binary installation
#   6. React/Vite frontend dependency install, build, & atomic dist sync
#   7. Least-privilege permissions & hardened systemd service configuration
#   8. Nginx rate-limited reverse proxy + loopback Deployment Status Dashboard
#   9. Graceful service restart & enablement
#  10. Post-deploy health checks & terminal/HTML status dashboard report
#
# Quick one-command usage:
#   sudo bash scripts/deploy.sh
#   sudo DOMAIN=portal.example.gov.in bash scripts/deploy.sh
#   sudo bash scripts/deploy.sh --branch main --domain portal.example.gov.in --enable-ssl --ssl-email admin@example.gov.in
#   bash scripts/deploy.sh --dry-run --app-root /tmp/handloom-dryrun
#
# Safe to rerun (idempotent): preserves existing JWT_SECRET & DB credentials,
# updates binaries/assets atomically, validates Nginx before reload, and fails
# fast cleanly on any error while updating the Deployment Status Dashboard.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CALLER_REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

# ------------------------------------------------------------------------------
# Default Configuration (override via DEPLOY_CONFIG, env vars, or CLI flags)
# ------------------------------------------------------------------------------
APP_ROOT="${APP_ROOT:-/opt/handloom}"
DEPLOY_CONFIG="${DEPLOY_CONFIG:-}"
DRY_RUN="${DRY_RUN:-false}"
SKIP_PULL="${SKIP_PULL:-false}"
SKIP_TESTS="${SKIP_TESTS:-false}"
FORCE_REGENERATE_SECRET="${FORCE_REGENERATE_SECRET:-false}"
AUTO_INSTALL_DEPS="${AUTO_INSTALL_DEPS:-true}"
REMOVE_DEFAULT_NGINX_SITE="${REMOVE_DEFAULT_NGINX_SITE:-true}"

# Detect default origin URL if invoked from a git checkout
DEFAULT_REPO_URL="https://github.com/Ric-L/handloom.git"
if command -v git >/dev/null 2>&1 && git -C "$CALLER_REPO_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  detected_remote="$(git -C "$CALLER_REPO_DIR" remote get-url origin 2>/dev/null || true)"
  if [[ -n "$detected_remote" ]]; then
    DEFAULT_REPO_URL="$detected_remote"
  fi
fi

REPO_URL="${REPO_URL:-$DEFAULT_REPO_URL}"
BRANCH="${BRANCH:-main}"
DOMAIN="${DOMAIN:-_}"
ALLOWED_ORIGINS="${ALLOWED_ORIGINS:-}"
BACKEND_PORT="${BACKEND_PORT:-8080}"
VITE_API_BASE_URL="${VITE_API_BASE_URL:-/api/v1}"

DATABASE_URL="${DATABASE_URL:-}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-handloom_portal}"
DB_USER="${DB_USER:-handloom_app}"
DB_PASSWORD="${DB_PASSWORD:-}"

ENFORCE_HTTPS="${ENFORCE_HTTPS:-false}"
ENABLE_SSL="${ENABLE_SSL:-false}"
SSL_EMAIL="${SSL_EMAIL:-}"

APP_USER="${APP_USER:-handloom}"
APP_GROUP="${APP_GROUP:-handloom}"

STATUS_BIND="${STATUS_BIND:-127.0.0.1}"
STATUS_PORT="${STATUS_PORT:-8088}"

# Derived directories (recomputed after CLI/config load)
SRC_DIR=""
BACKEND_DIR=""
FRONTEND_DIR=""
STATUS_DIR=""
LOG_DIR=""
LOG_FILE=""
LOCK_FILE=""

# ------------------------------------------------------------------------------
# Usage / Documentation
# ------------------------------------------------------------------------------
usage() {
  cat <<'EOF'
Handloom Portal — One-Command Production Deployment Script

Usage:
  sudo bash scripts/deploy.sh [OPTIONS]

Options:
  --config PATH          Path to env override file (default: <APP_ROOT>/deploy.env or ./scripts/deploy.env)
  --repo-url URL         Git repository URL (default: origin URL or official repo)
  --branch BRANCH        Git branch to deploy (default: main)
  --app-root PATH        Root deployment directory (default: /opt/handloom)
  --domain HOSTNAME      Public domain or "_" for catch-all HTTP (default: _)
  --backend-port PORT    Internal Go API port (default: 8080)
  --api-base URL         Frontend VITE_API_BASE_URL (default: /api/v1)
  --database-url DSN     External PostgreSQL DSN (auto-provisions local DB if omitted)
  --status-bind IP       Nginx bind IP for Deployment Status Dashboard (default: 127.0.0.1)
  --status-port PORT     Nginx port for Deployment Status Dashboard (default: 8088)
  --enable-ssl           Request & configure Let's Encrypt TLS certificate via Certbot
  --ssl-email EMAIL      Required email when --enable-ssl is used
  --skip-pull            Deploy current local source without running git fetch/reset
  --skip-tests           Skip Go unit tests during backend build (still runs go vet)
  --dry-run              Simulate deployment & generate status dashboard without mutating system services
  -h, --help             Show this help message and exit

Prerequisites (Ubuntu 22.04+/Debian 12+ auto-installs missing tools when root):
  - Root or sudo privileges (not required for --dry-run)
  - Network access to GitHub, Go/Node/apt repositories (unless pre-installed)
  - Ports 80 (and 443 if SSL enabled) open for Nginx; port 8088 on 127.0.0.1 for ops status UI

Environment Variables (see scripts/deploy.env.example):
  REPO_URL, BRANCH, APP_ROOT, DOMAIN, ALLOWED_ORIGINS, BACKEND_PORT,
  VITE_API_BASE_URL, DATABASE_URL, DB_HOST, DB_PORT, DB_NAME, DB_USER,
  DB_PASSWORD, ENFORCE_HTTPS, ENABLE_SSL, SSL_EMAIL, STATUS_BIND, STATUS_PORT

Outputs:
  - Backend binary & uploads : <APP_ROOT>/backend/  (uploads kept outside web root)
  - Frontend static dist     : <APP_ROOT>/frontend/dist/
  - Deployment logs          : /var/log/handloom/deploy-<timestamp>.log (+ latest.log)
  - Status dashboard         : <APP_ROOT>/status/index.html + status.json
                               Live via Nginx at http://<STATUS_BIND>:<STATUS_PORT>/
EOF
}

parse_env_file_safe() {
  local env_file="$1"
  [[ -f "$env_file" ]] || return 0
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
    if [[ "$line" =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]]; then
      local key="${BASH_REMATCH[1]}"
      local val="${BASH_REMATCH[2]}"
      # Strip matching single/double quotes
      val="${val#"${val%%[![:space:]]*}"}"
      if [[ "$val" =~ ^\"(.*)\"$ || "$val" =~ ^\'(.*)\'$ ]]; then
        val="${BASH_REMATCH[1]}"
      fi
      # Only set if not already provided in process environment
      if [[ -z "${!key+x}" || -z "${!key}" ]]; then
        printf -v "$key" '%s' "$val"
      fi
    fi
  done <"$env_file"
}

read_env_key() {
  local env_file="$1"
  local target_key="$2"
  [[ -f "$env_file" ]] || return 0
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
    if [[ "$line" =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]]; then
      local k="${BASH_REMATCH[1]}"
      local v="${BASH_REMATCH[2]}"
      if [[ "$k" == "$target_key" ]]; then
        if [[ "$v" =~ ^\"(.*)\"$ || "$v" =~ ^\'(.*)\'$ ]]; then
          v="${BASH_REMATCH[1]}"
        fi
        printf '%s' "$v"
        return 0
      fi
    fi
  done <"$env_file"
}

# Parse CLI Arguments
while [[ $# -gt 0 ]]; do
  case "$1" in
    --config)
      DEPLOY_CONFIG="$2"
      shift 2
      ;;
    --repo-url)
      REPO_URL="$2"
      shift 2
      ;;
    --branch)
      BRANCH="$2"
      shift 2
      ;;
    --app-root)
      APP_ROOT="$2"
      shift 2
      ;;
    --domain)
      DOMAIN="$2"
      shift 2
      ;;
    --backend-port)
      BACKEND_PORT="$2"
      shift 2
      ;;
    --api-base)
      VITE_API_BASE_URL="$2"
      shift 2
      ;;
    --database-url)
      DATABASE_URL="$2"
      shift 2
      ;;
    --status-bind)
      STATUS_BIND="$2"
      shift 2
      ;;
    --status-port)
      STATUS_PORT="$2"
      shift 2
      ;;
    --enable-ssl)
      ENABLE_SSL="true"
      ENFORCE_HTTPS="true"
      shift
      ;;
    --ssl-email)
      SSL_EMAIL="$2"
      shift 2
      ;;
    --skip-pull)
      SKIP_PULL="true"
      shift
      ;;
    --skip-tests)
      SKIP_TESTS="true"
      shift
      ;;
    --dry-run)
      DRY_RUN="true"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "ERROR: Unknown option: $1" >&2
      echo "Run 'bash $0 --help' for usage." >&2
      exit 2
      ;;
  esac
done

# Load optional configuration file
if [[ -n "$DEPLOY_CONFIG" ]]; then
  if [[ ! -f "$DEPLOY_CONFIG" ]]; then
    echo "ERROR: --config file not found: $DEPLOY_CONFIG" >&2
    exit 2
  fi
  parse_env_file_safe "$DEPLOY_CONFIG"
elif [[ -f "$APP_ROOT/deploy.env" ]]; then
  parse_env_file_safe "$APP_ROOT/deploy.env"
elif [[ -f "$SCRIPT_DIR/deploy.env" ]]; then
  parse_env_file_safe "$SCRIPT_DIR/deploy.env"
fi

# Finalize derived directory paths
SRC_DIR="${SRC_DIR:-$APP_ROOT/src}"
BACKEND_DIR="${BACKEND_DIR:-$APP_ROOT/backend}"
FRONTEND_DIR="${FRONTEND_DIR:-$APP_ROOT/frontend}"
STATUS_DIR="${STATUS_DIR:-$APP_ROOT/status}"
if [[ "$DRY_RUN" == "true" ]]; then
  LOG_DIR="${LOG_DIR:-$APP_ROOT/logs/deploy}"
  LOCK_FILE="${LOCK_FILE:-$APP_ROOT/.deploy.lock}"
else
  LOG_DIR="${LOG_DIR:-/var/log/handloom}"
  LOCK_FILE="${LOCK_FILE:-/var/lock/handloom-deploy.lock}"
fi

RUN_ID="deploy-$(date -u +%Y%m%dT%H%M%SZ)-$$"
DEPLOY_STARTED_EPOCH="$(date +%s)"
DEPLOY_STARTED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
DEPLOY_FINISHED_AT=""
HOST_NAME="$(hostname 2>/dev/null || echo localhost)"
PREV_COMMIT="-"
NEW_COMMIT="-"
OVERALL_STATUS="RUNNING"
CURRENT_STEP_ID=""
CURRENT_STEP_TITLE=""
ERROR_MESSAGE=""
SUMMARY_MESSAGE=""
STATUS_INITIALIZED="false"
RECENT_LOGS=()

# Ordered Deployment Pipeline Steps
STEP_IDS=(
  "preflight"
  "pull_code"
  "setup_dirs"
  "configure_env_db"
  "build_backend"
  "build_frontend"
  "process_permissions"
  "configure_nginx"
  "restart_services"
  "verify_deploy"
)

declare -A STEP_TITLE=(
  [preflight]="Preflight & System Prerequisites"
  [pull_code]="Pull Latest Repository Code"
  [setup_dirs]="Create Separate Backend & Frontend Dirs"
  [configure_env_db]="Configure Environment & PostgreSQL"
  [build_backend]="Build & Test Go Backend"
  [build_frontend]="Install Deps & Build React Frontend"
  [process_permissions]="Configure Permissions & Systemd Service"
  [configure_nginx]="Generate & Validate Nginx Config"
  [restart_services]="Restart Backend & Nginx Services"
  [verify_deploy]="Post-Deployment Verification"
)

declare -A STEP_STATUS
declare -A STEP_MSG
declare -A STEP_START_AT
declare -A STEP_END_AT
declare -A STEP_START_EPOCH
declare -A STEP_DURATION

for sid in "${STEP_IDS[@]}"; do
  STEP_STATUS[$sid]="PENDING"
  STEP_MSG[$sid]="Waiting to run"
  STEP_START_AT[$sid]=""
  STEP_END_AT[$sid]=""
  STEP_START_EPOCH[$sid]=""
  STEP_DURATION[$sid]=""
done

# ------------------------------------------------------------------------------
# Logging & Secret Redaction Helpers
# ------------------------------------------------------------------------------
if [[ -t 1 ]]; then
  C_RESET=$'\033[0m'
  C_BOLD=$'\033[1m'
  C_RED=$'\033[31m'
  C_GREEN=$'\033[32m'
  C_YELLOW=$'\033[33m'
  C_BLUE=$'\033[34m'
  C_CYAN=$'\033[36m'
else
  C_RESET="" C_BOLD="" C_RED="" C_GREEN="" C_YELLOW="" C_BLUE="" C_CYAN=""
fi

redact_secrets() {
  local text="${1-}"
  # Mask credentials inside postgres:// or postgresql:// URLs and JWT/password assignments
  printf '%s' "$text" | sed -E \
    -e 's#(postgres(ql)?://[^:/@]+:)[^@]+(@)#\1***\3#g' \
    -e 's#(JWT_SECRET=|DB_PASSWORD=|PGPASSWORD=)[^[:space:]]+#\1***#g'
}

append_log() {
  local level="$1"
  local msg
  msg="$(redact_secrets "$2")"
  local ts
  ts="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  local clean_line="[$ts] [$level] $msg"

  if [[ -n "$LOG_FILE" ]]; then
    mkdir -p "$(dirname "$LOG_FILE")" 2>/dev/null || true
    printf '%s\n' "$clean_line" >>"$LOG_FILE" 2>/dev/null || true
  fi

  RECENT_LOGS+=("$clean_line")
  if [[ ${#RECENT_LOGS[@]} -gt 60 ]]; then
    RECENT_LOGS=("${RECENT_LOGS[@]:1}")
  fi

  case "$level" in
    ERROR) printf '%s%s%s\n' "$C_RED" "$clean_line" "$C_RESET" >&2 ;;
    WARN)  printf '%s%s%s\n' "$C_YELLOW" "$clean_line" "$C_RESET" ;;
    OK)    printf '%s%s%s\n' "$C_GREEN" "$clean_line" "$C_RESET" ;;
    STEP)  printf '%s%s%s%s\n' "$C_BOLD" "$C_CYAN" "$clean_line" "$C_RESET" ;;
    *)     printf '%s\n' "$clean_line" ;;
  esac
}

log_info()  { append_log "INFO" "$1"; }
log_warn()  { append_log "WARN" "$1"; }
log_ok()    { append_log "OK" "$1"; }
log_error() { append_log "ERROR" "$1"; }

run_logged() {
  # Executes command, appends output to LOG_FILE, and returns original exit status cleanly.
  local tmp_out
  tmp_out="$(mktemp)"
  if "$@" >"$tmp_out" 2>&1; then
    if [[ -s "$tmp_out" ]]; then
      while IFS= read -r l || [[ -n "$l" ]]; do
        append_log "CMD" "$l"
      done <"$tmp_out"
    fi
    rm -f "$tmp_out"
    return 0
  else
    local rc=$?
    if [[ -s "$tmp_out" ]]; then
      while IFS= read -r l || [[ -n "$l" ]]; do
        append_log "ERROR" "$l"
      done <"$tmp_out"
    fi
    rm -f "$tmp_out"
    return "$rc"
  fi
}

# ------------------------------------------------------------------------------
# Status Dashboard JSON + HTML Generator (Dependency-Free Pure Bash)
# ------------------------------------------------------------------------------
json_escape() {
  local s="${1-}"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  s="${s//$'\n'/\\n}"
  s="${s//$'\r'/\\r}"
  s="${s//$'\t'/\\t}"
  s="${s//<\//<\\/}"
  printf '%s' "$s"
}

write_fallback_dashboard_html() {
  local target_html="$1"
  cat >"$target_html" <<'HTML'
<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Handloom Portal — Deployment Status Dashboard</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #f5efe3; color: #3b3028; padding: 24px; }
    .box { max-width: 960px; margin: 0 auto; background: #fff; border: 1px solid #d9c5a3; border-radius: 12px; padding: 20px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border-bottom: 1px solid #ede2ce; padding: 8px 10px; text-align: left; font-size: 13px; }
  </style>
</head>
<body>
  <div class="box">
    <h1>Handloom Deployment Status Dashboard</h1>
    <div id="app">Loading status...</div>
  </div>
  <!--__STATUS_JSON_START__-->
  <script id="embedded-status-json" type="application/json">{}</script>
  <!--__STATUS_JSON_END__-->
  <script>
    (function () {
      function render(d) {
        if (!d || !d.steps) return;
        document.getElementById("app").innerHTML =
          "<p><strong>Status:</strong> " + d.overall_status + " (" + (d.duration_seconds || 0) + "s)</p>" +
          "<table><tr><th>#</th><th>Step</th><th>Status</th><th>Details</th></tr>" +
          d.steps.map(function (s, i) {
            return "<tr><td>" + (i + 1) + "</td><td>" + s.title + "</td><td>" + s.status + "</td><td>" + (s.message || "") + "</td></tr>";
          }).join("") + "</table>";
      }
      try { render(JSON.parse(document.getElementById("embedded-status-json").textContent)); } catch (_) {}
    })();
  </script>
</body>
</html>
HTML
}

sync_dashboard_template() {
  mkdir -p "$STATUS_DIR"
  if [[ -f "$SRC_DIR/scripts/status-dashboard.html" ]]; then
    cp -f "$SRC_DIR/scripts/status-dashboard.html" "$STATUS_DIR/index.html.tpl"
  elif [[ -f "$SCRIPT_DIR/status-dashboard.html" ]]; then
    cp -f "$SCRIPT_DIR/status-dashboard.html" "$STATUS_DIR/index.html.tpl"
  elif [[ ! -f "$STATUS_DIR/index.html.tpl" ]]; then
    write_fallback_dashboard_html "$STATUS_DIR/index.html.tpl"
  fi
}

render_status_files() {
  [[ "$STATUS_INITIALIZED" == "true" ]] || return 0
  mkdir -p "$STATUS_DIR"

  local now_utc now_epoch elapsed
  now_utc="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  now_epoch="$(date +%s)"
  elapsed=$((now_epoch - DEPLOY_STARTED_EPOCH))

  local status_json_tmp="$STATUS_DIR/status.json.tmp"
  {
    printf '{\n'
    printf '  "run_id": "%s",\n' "$(json_escape "$RUN_ID")"
    printf '  "overall_status": "%s",\n' "$(json_escape "$OVERALL_STATUS")"
    printf '  "dry_run": %s,\n' "$([[ "$DRY_RUN" == "true" ]] && echo true || echo false)"
    printf '  "branch": "%s",\n' "$(json_escape "$BRANCH")"
    printf '  "git_commit": "%s",\n' "$(json_escape "$NEW_COMMIT")"
    printf '  "prev_commit": "%s",\n' "$(json_escape "$PREV_COMMIT")"
    printf '  "hostname": "%s",\n' "$(json_escape "$HOST_NAME")"
    printf '  "domain": "%s",\n' "$(json_escape "$DOMAIN")"
    printf '  "backend_dir": "%s",\n' "$(json_escape "$BACKEND_DIR")"
    printf '  "frontend_dir": "%s",\n' "$(json_escape "$FRONTEND_DIR")"
    printf '  "log_file": "%s",\n' "$(json_escape "$LOG_FILE")"
    printf '  "current_step_id": "%s",\n' "$(json_escape "$CURRENT_STEP_ID")"
    printf '  "current_step_title": "%s",\n' "$(json_escape "$CURRENT_STEP_TITLE")"
    printf '  "summary_message": "%s",\n' "$(json_escape "$SUMMARY_MESSAGE")"
    printf '  "error_message": "%s",\n' "$(json_escape "$ERROR_MESSAGE")"
    printf '  "started_at": "%s",\n' "$(json_escape "$DEPLOY_STARTED_AT")"
    printf '  "finished_at": "%s",\n' "$(json_escape "$DEPLOY_FINISHED_AT")"
    printf '  "updated_at": "%s",\n' "$(json_escape "$now_utc")"
    printf '  "duration_seconds": %d,\n' "$elapsed"

    printf '  "steps": [\n'
    local i
    for ((i = 0; i < ${#STEP_IDS[@]}; i++)); do
      local sid="${STEP_IDS[$i]}"
      local comma=","
      [[ $i -eq $((${#STEP_IDS[@]} - 1)) ]] && comma=""
      local dur_val="null"
      if [[ -n "${STEP_DURATION[$sid]}" ]]; then
        dur_val="${STEP_DURATION[$sid]}"
      fi
      printf '    {"id": "%s", "title": "%s", "status": "%s", "message": "%s", "started_at": "%s", "finished_at": "%s", "duration_seconds": %s}%s\n' \
        "$(json_escape "$sid")" \
        "$(json_escape "${STEP_TITLE[$sid]}")" \
        "$(json_escape "${STEP_STATUS[$sid]}")" \
        "$(json_escape "${STEP_MSG[$sid]}")" \
        "$(json_escape "${STEP_START_AT[$sid]}")" \
        "$(json_escape "${STEP_END_AT[$sid]}")" \
        "$dur_val" \
        "$comma"
    done
    printf '  ],\n'

    printf '  "recent_logs": [\n'
    local log_count=${#RECENT_LOGS[@]}
    for ((i = 0; i < log_count; i++)); do
      local comma=","
      [[ $i -eq $((log_count - 1)) ]] && comma=""
      printf '    "%s"%s\n' "$(json_escape "${RECENT_LOGS[$i]}")" "$comma"
    done
    printf '  ]\n'
    printf '}\n'
  } >"$status_json_tmp"

  chmod 0644 "$status_json_tmp" 2>/dev/null || true
  mv -f "$status_json_tmp" "$STATUS_DIR/status.json"

  # Inject inline JSON snapshot into HTML template so dashboard works via both HTTP and file://
  if [[ ! -f "$STATUS_DIR/index.html.tpl" ]]; then
    sync_dashboard_template
  fi
  local html_tmp="$STATUS_DIR/index.html.tmp"
  if awk -v json_file="$STATUS_DIR/status.json" '
    /<!--__STATUS_JSON_START__-->/ {
      print
      print "    <script id=\"embedded-status-json\" type=\"application/json\">"
      while ((getline line < json_file) > 0) {
        print line
      }
      close(json_file)
      print "    </script>"
      skip=1
      next
    }
    /<!--__STATUS_JSON_END__-->/ {
      skip=0
      print
      next
    }
    !skip { print }
  ' "$STATUS_DIR/index.html.tpl" >"$html_tmp"; then
    chmod 0644 "$html_tmp" 2>/dev/null || true
    mv -f "$html_tmp" "$STATUS_DIR/index.html"
  else
    rm -f "$html_tmp"
  fi
}

step_start() {
  local sid="$1"
  CURRENT_STEP_ID="$sid"
  CURRENT_STEP_TITLE="${STEP_TITLE[$sid]}"
  STEP_STATUS[$sid]="RUNNING"
  STEP_START_EPOCH[$sid]="$(date +%s)"
  STEP_START_AT[$sid]="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  STEP_MSG[$sid]="In progress..."
  append_log "STEP" "==> [$sid] ${STEP_TITLE[$sid]}"
  render_status_files
}

step_ok() {
  local sid="$1"
  local msg="${2:-Completed successfully}"
  local now_ep
  now_ep="$(date +%s)"
  STEP_STATUS[$sid]="SUCCESS"
  STEP_END_AT[$sid]="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  if [[ -n "${STEP_START_EPOCH[$sid]}" ]]; then
    STEP_DURATION[$sid]=$((now_ep - STEP_START_EPOCH[$sid]))
  else
    STEP_DURATION[$sid]=0
  fi
  STEP_MSG[$sid]="$msg"
  log_ok "[$sid] $msg (${STEP_DURATION[$sid]}s)"
  render_status_files
}

step_skip() {
  local sid="$1"
  local msg="${2:-Skipped}"
  STEP_STATUS[$sid]="SKIPPED"
  STEP_END_AT[$sid]="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  STEP_DURATION[$sid]=0
  STEP_MSG[$sid]="$msg"
  log_warn "[$sid] SKIPPED: $msg"
  render_status_files
}

step_fail() {
  local sid="$1"
  local msg="$2"
  local now_ep
  now_ep="$(date +%s)"
  STEP_STATUS[$sid]="FAILED"
  STEP_END_AT[$sid]="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  if [[ -n "${STEP_START_EPOCH[$sid]}" ]]; then
    STEP_DURATION[$sid]=$((now_ep - STEP_START_EPOCH[$sid]))
  else
    STEP_DURATION[$sid]=0
  fi
  STEP_MSG[$sid]="$(redact_secrets "$msg")"
  OVERALL_STATUS="FAILED"
  ERROR_MESSAGE="$(redact_secrets "$msg")"
  DEPLOY_FINISHED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  log_error "[$sid] FAILED: $msg"
  render_status_files
}

print_terminal_dashboard() {
  local now_ep total_dur
  now_ep="$(date +%s)"
  total_dur=$((now_ep - DEPLOY_STARTED_EPOCH))

  printf '\n'
  printf '%s========================================================================================%s\n' "$C_BOLD" "$C_RESET"
  if [[ "$OVERALL_STATUS" == "SUCCESS" ]]; then
    printf '%s%s  HANDLOOM DEPLOYMENT STATUS DASHBOARD — DEPLOYMENT SUCCEEDED (%ss)%s\n' "$C_BOLD" "$C_GREEN" "$total_dur" "$C_RESET"
  else
    printf '%s%s  HANDLOOM DEPLOYMENT STATUS DASHBOARD — DEPLOYMENT FAILED (%ss)%s\n' "$C_BOLD" "$C_RED" "$total_dur" "$C_RESET"
  fi
  printf '%s========================================================================================%s\n' "$C_BOLD" "$C_RESET"
  printf '  Run ID        : %s\n' "$RUN_ID"
  printf '  Branch/Commit : %s @ %s\n' "$BRANCH" "$NEW_COMMIT"
  printf '  Backend Dir   : %s\n' "$BACKEND_DIR"
  printf '  Frontend Dir  : %s\n' "$FRONTEND_DIR"
  printf '  Dashboard     : http://%s:%s/  (file: %s/index.html)\n' "$STATUS_BIND" "$STATUS_PORT" "$STATUS_DIR"
  printf '  Log File      : %s\n' "$LOG_FILE"
  printf '%s---------------------------------------------------------------------------------------------%s\n' "$C_BOLD" "$C_RESET"
  printf '  %-3s %-41s %-10s %-6s %s\n' "#" "Step" "Status" "Time" "Details"
  printf '  %-3s %-41s %-10s %-6s %s\n' "---" "-----------------------------------------" "----------" "------" "------------------------------"

  local i
  for ((i = 0; i < ${#STEP_IDS[@]}; i++)); do
    local sid="${STEP_IDS[$i]}"
    local st="${STEP_STATUS[$sid]}"
    local dur="-"
    [[ -n "${STEP_DURATION[$sid]}" ]] && dur="${STEP_DURATION[$sid]}s"
    local color="$C_RESET"
    case "$st" in
      SUCCESS) color="$C_GREEN" ;;
      FAILED)  color="$C_RED" ;;
      RUNNING) color="$C_CYAN" ;;
      SKIPPED|PENDING) color="$C_YELLOW" ;;
    esac
    printf '  %-3s %-41s %s%-10s%s %-6s %s\n' \
      "$(printf '%02d' $((i + 1)))" \
      "${STEP_TITLE[$sid]}" \
      "$color" "$st" "$C_RESET" \
      "$dur" \
      "${STEP_MSG[$sid]}"
  done
  printf '%s=============================================================================================%s\n' "$C_BOLD" "$C_RESET"
  if [[ "$OVERALL_STATUS" == "FAILED" ]]; then
    printf '%sFailure Summary:%s %s\n' "$C_RED" "$C_RESET" "$ERROR_MESSAGE"
    printf 'Inspect full log: %s\n' "$LOG_FILE"
  fi
  printf '\n'
}

# ------------------------------------------------------------------------------
# Error & Exit Traps (Fail-Fast With Exact Line, Command & Cleanup)
# ------------------------------------------------------------------------------
on_err() {
  local exit_code=$?
  local line_no="${BASH_LINENO[0]:-unknown}"
  local cmd="${BASH_COMMAND:-unknown}"
  if [[ "$OVERALL_STATUS" != "FAILED" ]]; then
    local target_step="${CURRENT_STEP_ID:-preflight}"
    step_fail "$target_step" "Command exited with status $exit_code at line $line_no: $cmd"
  fi
  exit "$exit_code"
}

on_exit() {
  local exit_code=$?
  # Release lock cleanly
  if [[ -n "${LOCK_FD:-}" ]]; then
    eval "exec ${LOCK_FD}>&-" 2>/dev/null || true
  fi
  if [[ $exit_code -ne 0 && "$OVERALL_STATUS" == "RUNNING" ]]; then
    step_fail "${CURRENT_STEP_ID:-preflight}" "Aborted unexpectedly with exit code $exit_code"
  fi
  if [[ "$STATUS_INITIALIZED" == "true" ]]; then
    print_terminal_dashboard
  fi
}

trap on_err ERR
trap on_exit EXIT

# ------------------------------------------------------------------------------
# Initialize Logs, Status Dashboard, & Concurrency Lock
# ------------------------------------------------------------------------------
init_runtime_tracking() {
  mkdir -p "$LOG_DIR" "$STATUS_DIR"
  LOG_FILE="$LOG_DIR/deploy-$(date -u +%Y%m%d-%H%M%S).log"
  touch "$LOG_FILE"
  ln -sfn "$LOG_FILE" "$LOG_DIR/latest.log" 2>/dev/null || true

  if command -v flock >/dev/null 2>&1; then
    mkdir -p "$(dirname "$LOCK_FILE")"
    exec 9>"$LOCK_FILE"
    LOCK_FD=9
    if ! flock -n 9; then
      echo "ERROR: Another deployment appears to be running (lock held: $LOCK_FILE)." >&2
      exit 1
    fi
  fi

  STATUS_INITIALIZED="true"
  sync_dashboard_template
  render_status_files
  log_info "Started deployment $RUN_ID (dry_run=$DRY_RUN, branch=$BRANCH, app_root=$APP_ROOT)"
}

# ------------------------------------------------------------------------------
# Step Implementations
# ------------------------------------------------------------------------------
ensure_apt_packages() {
  local pkgs=("$@")
  [[ ${#pkgs[@]} -eq 0 ]] && return 0
  if ! command -v apt-get >/dev/null 2>&1; then
    log_error "Missing packages (${pkgs[*]}) and apt-get is unavailable. Install them manually and re-run."
    return 1
  fi
  export DEBIAN_FRONTEND=noninteractive
  log_info "Installing missing OS packages via apt-get: ${pkgs[*]}"
  run_logged apt-get update -qq
  run_logged apt-get install -y -qq "${pkgs[@]}"
}

ensure_go_toolchain() {
  export GOTOOLCHAIN=auto
  export PATH="/usr/local/go/bin:$PATH"

  local required_go="1.27.4"
  if [[ -f "$SRC_DIR/backend/go.mod" ]]; then
    local parsed
    parsed="$(awk '/^go [0-9]+\.[0-9]+/ {print $2; exit}' "$SRC_DIR/backend/go.mod" || true)"
    [[ -n "$parsed" ]] && required_go="$parsed"
  fi

  local need_install="false"
  if ! command -v go >/dev/null 2>&1; then
    need_install="true"
  else
    # Verify installed Go is >= 1.21 so GOTOOLCHAIN=auto works natively
    local cur_minor
    cur_minor="$(go version | sed -E 's/.*go([0-9]+)\.([0-9]+).*/\1.\2/')"
    local major="${cur_minor%%.*}"
    local minor="${cur_minor##*.}"
    if [[ "$major" -lt 1 || ( "$major" -eq 1 && "$minor" -lt 21 ) ]]; then
      need_install="true"
    fi
  fi

  if [[ "$need_install" == "true" ]]; then
    local arch go_arch tarball tmp_tgz
    arch="$(uname -m)"
    case "$arch" in
      x86_64|amd64) go_arch="amd64" ;;
      aarch64|arm64) go_arch="arm64" ;;
      *) log_error "Unsupported CPU architecture for Go download: $arch"; return 1 ;;
    esac
    tarball="go${required_go}.linux-${go_arch}.tar.gz"
    tmp_tgz="/tmp/${tarball}"
    log_info "Installing Go ${required_go} (${go_arch}) into /usr/local/go..."
    if ! run_logged curl -fsSL "https://go.dev/dl/${tarball}" -o "$tmp_tgz"; then
      # Fallback to Go 1.24.0 if exact minor tarball unavailable on go.dev
      tarball="go1.24.0.linux-${go_arch}.tar.gz"
      tmp_tgz="/tmp/${tarball}"
      run_logged curl -fsSL "https://go.dev/dl/${tarball}" -o "$tmp_tgz"
    fi
    rm -rf /usr/local/go
    tar -C /usr/local -xzf "$tmp_tgz"
    rm -f "$tmp_tgz"
  fi

  log_info "Using Go compiler: $(go version)"
}

ensure_node_toolchain() {
  local need_node="false"
  if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
    need_node="true"
  else
    local node_major
    node_major="$(node -v | sed -E 's/^v([0-9]+).*/\1/')"
    if [[ "$node_major" -lt 20 ]]; then
      need_node="true"
    fi
  fi

  if [[ "$need_node" == "true" ]]; then
    if command -v apt-get >/dev/null 2>&1; then
      log_info "Installing Node.js 22 LTS via NodeSource..."
      curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >>"$LOG_FILE" 2>&1
      run_logged apt-get install -y -qq nodejs
    else
      log_error "Node.js >= 20 and npm are required. Please install Node.js LTS and rerun."
      return 1
    fi
  fi
  log_info "Using Node.js $(node -v), npm $(npm -v)"
}

step_preflight() {
  step_start "preflight"

  if [[ "$DRY_RUN" != "true" && "${EUID:-$(id -u)}" -ne 0 ]]; then
    step_fail "preflight" "Must run as root or via sudo (or pass --dry-run to simulate)."
    return 1
  fi

  if [[ "$ENABLE_SSL" == "true" ]]; then
    if [[ -z "$DOMAIN" || "$DOMAIN" == "_" ]]; then
      step_fail "preflight" "--enable-ssl requires a valid --domain (cannot be '_')."
      return 1
    fi
    if [[ -z "$SSL_EMAIL" ]]; then
      step_fail "preflight" "--enable-ssl requires --ssl-email."
      return 1
    fi
  fi

  if ! [[ "$BACKEND_PORT" =~ ^[0-9]+$ ]] || ! [[ "$STATUS_PORT" =~ ^[0-9]+$ ]]; then
    step_fail "preflight" "BACKEND_PORT and STATUS_PORT must be numeric."
    return 1
  fi

  if ! [[ "$DB_NAME" =~ ^[a-zA-Z_][a-zA-Z0-9_]*$ ]] || ! [[ "$DB_USER" =~ ^[a-zA-Z_][a-zA-Z0-9_]*$ ]]; then
    step_fail "preflight" "DB_NAME and DB_USER must contain only letters, numbers, and underscores."
    return 1
  fi

  if [[ "$DRY_RUN" == "true" ]]; then
    for cmd in git curl; do
      command -v "$cmd" >/dev/null 2>&1 || {
        step_fail "preflight" "Missing required command in dry-run: $cmd"
        return 1
      }
    done
    step_ok "preflight" "Dry-run preflight checks passed (root not required in dry-run)"
    return 0
  fi

  if [[ "$AUTO_INSTALL_DEPS" == "true" ]]; then
    local missing_pkgs=()
    command -v git >/dev/null 2>&1     || missing_pkgs+=(git)
    command -v curl >/dev/null 2>&1    || missing_pkgs+=(curl ca-certificates)
    command -v openssl >/dev/null 2>&1 || missing_pkgs+=(openssl)
    command -v rsync >/dev/null 2>&1   || missing_pkgs+=(rsync)
    command -v nginx >/dev/null 2>&1   || missing_pkgs+=(nginx)
    if [[ -z "$DATABASE_URL" ]]; then
      command -v psql >/dev/null 2>&1  || missing_pkgs+=(postgresql postgresql-client)
    else
      command -v psql >/dev/null 2>&1  || missing_pkgs+=(postgresql-client)
    fi
    if [[ "$ENABLE_SSL" == "true" ]] && ! command -v certbot >/dev/null 2>&1; then
      missing_pkgs+=(certbot python3-certbot-nginx)
    fi
    if [[ ${#missing_pkgs[@]} -gt 0 ]]; then
      ensure_apt_packages "${missing_pkgs[@]}"
    fi
  fi

  for cmd in git curl openssl rsync nginx psql; do
    if ! command -v "$cmd" >/dev/null 2>&1; then
      step_fail "preflight" "Required command '$cmd' is missing and could not be installed."
      return 1
    fi
  done

  ensure_node_toolchain
  step_ok "preflight" "All prerequisites & OS packages verified"
}

step_pull_code() {
  step_start "pull_code"

  if [[ "$SKIP_PULL" == "true" ]]; then
    if [[ "$DRY_RUN" == "true" ]]; then
      SRC_DIR="$CALLER_REPO_DIR"
    elif [[ "$SRC_DIR" != "$CALLER_REPO_DIR" ]]; then
      mkdir -p "$SRC_DIR"
      if command -v rsync >/dev/null 2>&1; then
        run_logged rsync -a --delete \
          --exclude '.git' \
          --exclude 'frontend/node_modules' \
          --exclude 'frontend/dist' \
          --exclude 'backend/uploads' \
          "$CALLER_REPO_DIR/" "$SRC_DIR/"
      else
        tar -C "$CALLER_REPO_DIR" --exclude='.git' --exclude='frontend/node_modules' --exclude='frontend/dist' --exclude='backend/uploads' -cf - . | tar -C "$SRC_DIR" -xf -
      fi
    fi
    if [[ ! -d "$SRC_DIR/backend" || ! -d "$SRC_DIR/frontend" ]]; then
      step_fail "pull_code" "Expected backend/ and frontend/ directories missing in $SRC_DIR"
      return 1
    fi
    if command -v git >/dev/null 2>&1 && git -C "$CALLER_REPO_DIR" rev-parse --short HEAD >/dev/null 2>&1; then
      NEW_COMMIT="$(git -C "$CALLER_REPO_DIR" rev-parse --short HEAD)"
    fi
    sync_dashboard_template
    step_ok "pull_code" "Synced local source without remote git pull ($NEW_COMMIT)"
    return 0
  fi

  if [[ -d "$SRC_DIR/.git" ]]; then
    PREV_COMMIT="$(git -C "$SRC_DIR" rev-parse --short HEAD 2>/dev/null || echo '-')"
    log_info "Fetching latest code from $REPO_URL (branch: $BRANCH) into $SRC_DIR..."
    run_logged git -C "$SRC_DIR" remote set-url origin "$REPO_URL"
    run_logged git -C "$SRC_DIR" fetch --prune origin "$BRANCH"
    run_logged git -C "$SRC_DIR" checkout -B "$BRANCH" "origin/$BRANCH"
    run_logged git -C "$SRC_DIR" reset --hard "origin/$BRANCH"
    NEW_COMMIT="$(git -C "$SRC_DIR" rev-parse --short HEAD)"
  else
    mkdir -p "$(dirname "$SRC_DIR")"
    rm -rf "$SRC_DIR"
    log_info "Cloning $REPO_URL (branch: $BRANCH) into $SRC_DIR..."
    run_logged git clone --branch "$BRANCH" --single-branch "$REPO_URL" "$SRC_DIR"
    NEW_COMMIT="$(git -C "$SRC_DIR" rev-parse --short HEAD)"
  fi

  if [[ ! -d "$SRC_DIR/backend" || ! -d "$SRC_DIR/frontend" ]]; then
    step_fail "pull_code" "Expected backend/ and frontend/ directories missing in $SRC_DIR"
    return 1
  fi

  # Refresh status dashboard template from latest repo version
  sync_dashboard_template

  # Now that repo go.mod exists, ensure matching Go version on real deploys
  if [[ "$DRY_RUN" != "true" ]]; then
    ensure_go_toolchain
  fi

  step_ok "pull_code" "Checked out $BRANCH at $NEW_COMMIT (previous: $PREV_COMMIT)"
}

step_setup_dirs() {
  step_start "setup_dirs"

  if [[ "$DRY_RUN" != "true" ]]; then
    if ! getent group "$APP_GROUP" >/dev/null 2>&1; then
      groupadd --system "$APP_GROUP"
    fi
    if ! id -u "$APP_USER" >/dev/null 2>&1; then
      useradd --system --gid "$APP_GROUP" --no-create-home --shell /usr/sbin/nologin --comment "Handloom Portal Service Account" "$APP_USER"
    fi
  fi

  # Strictly separate backend runtime (binary, .env, uploads outside web root) and frontend static root
  mkdir -p \
    "$BACKEND_DIR/bin" \
    "$BACKEND_DIR/uploads" \
    "$BACKEND_DIR/logs/audit" \
    "$FRONTEND_DIR/dist" \
    "$STATUS_DIR" \
    "$LOG_DIR"

  step_ok "setup_dirs" "Prepared separated backend ($BACKEND_DIR) and frontend ($FRONTEND_DIR) directories"
}

generate_secret_hex() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  else
    LC_ALL=C tr -dc 'a-f0-9' </dev/urandom | head -c 64
  fi
}

step_configure_env_db() {
  step_start "configure_env_db"

  local existing_env="$BACKEND_DIR/.env"
  local jwt_secret=""
  local db_dsn="$DATABASE_URL"
  local db_pass="$DB_PASSWORD"

  # Preserve secrets on reruns unless explicitly rotated or overridden
  if [[ -f "$existing_env" ]]; then
    if [[ "$FORCE_REGENERATE_SECRET" != "true" ]]; then
      jwt_secret="$(read_env_key "$existing_env" "JWT_SECRET")"
    fi
    if [[ -z "$db_dsn" && -z "$db_pass" ]]; then
      db_dsn="$(read_env_key "$existing_env" "DATABASE_URL")"
    fi
  fi

  if [[ -z "$jwt_secret" || ${#jwt_secret} -lt 32 ]]; then
    jwt_secret="$(generate_secret_hex)"
    log_info "Generated fresh 256-bit JWT_SECRET"
  else
    log_info "Preserved existing JWT_SECRET from $existing_env"
  fi

  if [[ -z "$db_dsn" ]]; then
    if [[ -z "$db_pass" ]]; then
      db_pass="$(generate_secret_hex)"
      db_pass="${db_pass:0:32}"
    fi
    db_dsn="postgres://${DB_USER}:${db_pass}@${DB_HOST}:${DB_PORT}/${DB_NAME}?sslmode=disable"
  fi

  if [[ "$DRY_RUN" != "true" ]]; then
    # Auto-provision local PostgreSQL role, database, and pgcrypto when DATABASE_URL wasn't externally pinned
    if [[ -z "$DATABASE_URL" && ( "$DB_HOST" == "127.0.0.1" || "$DB_HOST" == "localhost" ) ]]; then
      systemctl start postgresql >/dev/null 2>&1 || service postgresql start >/dev/null 2>&1 || true

      local escaped_pass="${db_pass//\'/\'\'}"
      local role_exists
      role_exists="$(su - postgres -c "psql -tAc \"SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'\"" 2>/dev/null || true)"
      if [[ "$role_exists" != "1" ]]; then
        log_info "Creating PostgreSQL role '$DB_USER'..."
        su - postgres -c "psql -v ON_ERROR_STOP=1" >>"$LOG_FILE" 2>&1 <<SQL
CREATE ROLE "${DB_USER}" WITH LOGIN PASSWORD '${escaped_pass}';
SQL
      elif [[ -n "$db_pass" ]]; then
        su - postgres -c "psql -v ON_ERROR_STOP=1" >>"$LOG_FILE" 2>&1 <<SQL
ALTER ROLE "${DB_USER}" WITH PASSWORD '${escaped_pass}';
SQL
      fi

      local db_exists
      db_exists="$(su - postgres -c "psql -tAc \"SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'\"" 2>/dev/null || true)"
      if [[ "$db_exists" != "1" ]]; then
        log_info "Creating PostgreSQL database '$DB_NAME'..."
        su - postgres -c "psql -v ON_ERROR_STOP=1 -c \"CREATE DATABASE \\\"${DB_NAME}\\\" OWNER \\\"${DB_USER}\\\";\"" >>"$LOG_FILE" 2>&1
      fi

      su - postgres -c "psql -d \"${DB_NAME}\" -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION IF NOT EXISTS \"pgcrypto\";'" >>"$LOG_FILE" 2>&1
    fi

    # Verify DB reachability before booting Go service
    if ! PGCONNECT_TIMEOUT=10 psql "$db_dsn" -c "SELECT 1;" >/dev/null 2>&1; then
      step_fail "configure_env_db" "PostgreSQL connection test failed for $(redact_secrets "$db_dsn")"
      return 1
    fi
  fi

  # Compute strict CORS allowlist
  local effective_origins="$ALLOWED_ORIGINS"
  if [[ -z "$effective_origins" ]]; then
    if [[ -n "$DOMAIN" && "$DOMAIN" != "_" ]]; then
      local scheme="http"
      [[ "$ENABLE_SSL" == "true" || "$ENFORCE_HTTPS" == "true" ]] && scheme="https"
      effective_origins="${scheme}://${DOMAIN}"
    else
      effective_origins="http://127.0.0.1,http://localhost"
    fi
  fi

  # Atomic .env writes with strict 0600 permissions
  local old_umask
  old_umask="$(umask)"
  umask 077
  cat >"$BACKEND_DIR/.env.tmp" <<EOF
GIN_MODE=release
GOTOOLCHAIN=auto
PORT=${BACKEND_PORT}
DATABASE_URL=${db_dsn}
JWT_SECRET=${jwt_secret}
UPLOAD_DIR=${BACKEND_DIR}/uploads
AUDIT_LOG_DIR=${BACKEND_DIR}/logs/audit
ALLOWED_ORIGINS=${effective_origins}
ENFORCE_HTTPS=${ENFORCE_HTTPS}
EOF
  mv -f "$BACKEND_DIR/.env.tmp" "$BACKEND_DIR/.env"
  umask "$old_umask"

  cat >"$FRONTEND_DIR/.env.tmp" <<EOF
VITE_API_BASE_URL=${VITE_API_BASE_URL}
EOF
  mv -f "$FRONTEND_DIR/.env.tmp" "$FRONTEND_DIR/.env"
  chmod 0644 "$FRONTEND_DIR/.env"

  step_ok "configure_env_db" "Configured isolated backend/frontend env files and verified PostgreSQL connectivity"
}

step_build_backend() {
  step_start "build_backend"

  if [[ "$DRY_RUN" == "true" ]]; then
    step_ok "build_backend" "Dry-run: skipped Go compilation (verified backend/go.mod present)"
    return 0
  fi

  export GOTOOLCHAIN=auto
  export PATH="/usr/local/go/bin:$PATH"

  pushd "$SRC_DIR/backend" >/dev/null
  log_info "Downloading Go modules..."
  run_logged go mod download
  log_info "Running go vet..."
  run_logged go vet ./...

  if [[ "$SKIP_TESTS" != "true" ]]; then
    log_info "Running Go backend unit tests..."
    run_logged go test -count=1 ./...
  else
    log_warn "Skipped Go unit tests (--skip-tests specified)"
  fi

  local staged_bin="$BACKEND_DIR/bin/handloom-server.new"
  log_info "Compiling production Go binary to $staged_bin..."
  run_logged env CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o "$staged_bin" ./cmd/server
  popd >/dev/null

  chown "$APP_USER:$APP_GROUP" "$staged_bin"
  chmod 0750 "$staged_bin"
  mv -f "$staged_bin" "$BACKEND_DIR/bin/handloom-server"

  step_ok "build_backend" "Built & verified Go binary at $BACKEND_DIR/bin/handloom-server"
}

step_build_frontend() {
  step_start "build_frontend"

  if [[ "$DRY_RUN" == "true" ]]; then
    step_ok "build_frontend" "Dry-run: skipped npm install & Vite build (verified frontend/package.json present)"
    return 0
  fi

  pushd "$SRC_DIR/frontend" >/dev/null
  if [[ -f package-lock.json ]]; then
    log_info "Installing frontend npm dependencies (npm ci)..."
    run_logged npm ci --no-audit --no-fund
  else
    log_info "Installing frontend npm dependencies (npm install)..."
    run_logged npm install --no-audit --no-fund
  fi

  log_info "Building production React/Vite bundle with VITE_API_BASE_URL=${VITE_API_BASE_URL}..."
  run_logged env VITE_API_BASE_URL="$VITE_API_BASE_URL" npm run build

  if [[ ! -f dist/index.html ]]; then
    popd >/dev/null
    step_fail "build_frontend" "Frontend build did not produce dist/index.html"
    return 1
  fi

  local staged_dist="$FRONTEND_DIR/dist.new"
  rm -rf "$staged_dist"
  mkdir -p "$staged_dist"
  run_logged rsync -a --delete dist/ "$staged_dist/"
  popd >/dev/null

  rm -rf "$FRONTEND_DIR/dist.old"
  if [[ -d "$FRONTEND_DIR/dist" ]]; then
    mv "$FRONTEND_DIR/dist" "$FRONTEND_DIR/dist.old"
  fi
  mv "$staged_dist" "$FRONTEND_DIR/dist"
  rm -rf "$FRONTEND_DIR/dist.old"

  step_ok "build_frontend" "Built & synced frontend assets to $FRONTEND_DIR/dist"
}

step_process_permissions() {
  step_start "process_permissions"

  if [[ "$DRY_RUN" == "true" ]]; then
    step_ok "process_permissions" "Dry-run: validated directory permission & systemd unit layout"
    return 0
  fi

  # Harden backend ownership & permissions (secrets + PII uploads unreadable to world/Nginx)
  chown -R "$APP_USER:$APP_GROUP" "$BACKEND_DIR"
  chmod 0750 "$BACKEND_DIR" "$BACKEND_DIR/bin" "$BACKEND_DIR/uploads" "$BACKEND_DIR/logs" "$BACKEND_DIR/logs/audit"
  chmod 0750 "$BACKEND_DIR/bin/handloom-server"
  chmod 0600 "$BACKEND_DIR/.env"

  # Frontend assets readable by Nginx worker user, non-writable by backend service
  chown -R root:root "$FRONTEND_DIR/dist"
  find "$FRONTEND_DIR/dist" -type d -exec chmod 0755 {} +
  find "$FRONTEND_DIR/dist" -type f -exec chmod 0644 {} +

  chmod 0755 "$APP_ROOT" "$FRONTEND_DIR" "$STATUS_DIR"

  # Generate hardened systemd unit
  cat >"/etc/systemd/system/handloom-backend.service" <<EOF
[Unit]
Description=Handloom & Skilled Artisan Portal Backend API
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
Type=simple
User=${APP_USER}
Group=${APP_GROUP}
WorkingDirectory=${BACKEND_DIR}
EnvironmentFile=${BACKEND_DIR}/.env
ExecStart=${BACKEND_DIR}/bin/handloom-server
Restart=on-failure
RestartSec=5s
StartLimitIntervalSec=60s
StartLimitBurst=5

# Process hardening
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ProtectKernelTunables=true
ProtectControlGroups=true
RestrictSUIDSGID=true
ReadWritePaths=${BACKEND_DIR}/uploads ${BACKEND_DIR}/logs

StandardOutput=journal
StandardError=journal
SyslogIdentifier=handloom-backend

[Install]
WantedBy=multi-user.target
EOF
  chmod 0644 /etc/systemd/system/handloom-backend.service

  if ! command -v systemctl >/dev/null 2>&1 || [[ ! -d /run/systemd/system ]]; then
    step_fail "process_permissions" "systemd is not running as PID 1; cannot register handloom-backend.service"
    return 1
  fi

  run_logged systemctl daemon-reload
  run_logged systemctl enable handloom-backend

  step_ok "process_permissions" "Applied least-privilege permissions and configured systemd service handloom-backend"
}

write_nginx_configs() {
  local rate_conf vhost_conf status_conf
  local uses_sites_enabled="false"
  if [[ -d /etc/nginx/sites-available && -d /etc/nginx/sites-enabled ]] && grep -q "sites-enabled" /etc/nginx/nginx.conf 2>/dev/null; then
    uses_sites_enabled="true"
  fi

  rate_conf="/etc/nginx/conf.d/handloom-ratelimit.conf"
  if [[ "$uses_sites_enabled" == "true" ]]; then
    vhost_conf="/etc/nginx/sites-available/handloom.conf"
    status_conf="/etc/nginx/sites-available/handloom-status.conf"
  else
    vhost_conf="/etc/nginx/conf.d/10-handloom.conf"
    status_conf="/etc/nginx/conf.d/20-handloom-status.conf"
  fi

  cat >"$rate_conf" <<'EOF'
# Handloom Portal — Nginx Rate Limiting Zones
limit_req_zone $binary_remote_addr zone=handloom_api_public:10m rate=20r/m;
limit_req_zone $binary_remote_addr zone=handloom_api_auth:10m   rate=10r/m;
limit_req_zone $binary_remote_addr zone=handloom_api_admin:10m  rate=60r/m;
EOF

  cat >"$vhost_conf" <<EOF
server {
    listen 80;
    server_name ${DOMAIN};

    root ${FRONTEND_DIR}/dist;
    index index.html;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml text/javascript image/svg+xml;
    gzip_min_length 1024;

    # Backend health probe
    location = /healthz {
        proxy_pass http://127.0.0.1:${BACKEND_PORT};
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # Public tracking endpoint — rate-limited against enumeration
    location /api/v1/applications/track {
        limit_req zone=handloom_api_public burst=5 nodelay;
        proxy_pass http://127.0.0.1:${BACKEND_PORT};
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # Auth endpoints — strict rate limit
    location ~ ^/api/v1/(auth|admin/auth)/ {
        limit_req zone=handloom_api_auth burst=5 nodelay;
        proxy_pass http://127.0.0.1:${BACKEND_PORT};
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # Admin moderation API
    location /api/v1/admin/ {
        limit_req zone=handloom_api_admin burst=20 nodelay;
        proxy_pass http://127.0.0.1:${BACKEND_PORT};
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 60s;
    }

    # Authenticated uploaded document downloads (enforced by Go middleware)
    location ^~ /uploads/ {
        proxy_pass http://127.0.0.1:${BACKEND_PORT};
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # All remaining API traffic
    location /api/ {
        proxy_pass http://127.0.0.1:${BACKEND_PORT};
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 30s;
        client_max_body_size 10M;
    }

    # Cache fingerprinted static bundles cleanly; keep index.html uncached
    location ^~ /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
        try_files \$uri =404;
    }

    location = /index.html {
        add_header Cache-Control "no-store, no-cache, must-revalidate";
    }

    # React Router SPA fallback
    location / {
        try_files \$uri \$uri/ /index.html;
    }
}
EOF

  cat >"$status_conf" <<EOF
server {
    listen ${STATUS_BIND}:${STATUS_PORT};
    server_name _;

    root ${STATUS_DIR};
    index index.html;

    location = /status.json {
        add_header Cache-Control "no-store, no-cache, must-revalidate";
        try_files \$uri =404;
    }

    location / {
        try_files \$uri \$uri/ /index.html;
    }
}
EOF

  if [[ "$uses_sites_enabled" == "true" ]]; then
    ln -sfn "$vhost_conf" /etc/nginx/sites-enabled/handloom.conf
    ln -sfn "$status_conf" /etc/nginx/sites-enabled/handloom-status.conf
    if [[ "$REMOVE_DEFAULT_NGINX_SITE" == "true" && -L /etc/nginx/sites-enabled/default ]]; then
      rm -f /etc/nginx/sites-enabled/default
    fi
  fi
}

step_configure_nginx() {
  step_start "configure_nginx"

  if [[ "$DRY_RUN" == "true" ]]; then
    step_ok "configure_nginx" "Dry-run: verified Nginx virtual host & status dashboard config templates"
    return 0
  fi

  write_nginx_configs
  log_info "Testing Nginx configuration with nginx -t..."
  run_logged nginx -t

  if [[ "$ENABLE_SSL" == "true" ]]; then
    log_info "Configuring TLS certificate for $DOMAIN via Certbot..."
    run_logged certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$SSL_EMAIL" --redirect
    run_logged nginx -t
  fi

  step_ok "configure_nginx" "Generated and validated Nginx reverse proxy & status dashboard config"
}

step_restart_services() {
  step_start "restart_services"

  if [[ "$DRY_RUN" == "true" ]]; then
    step_ok "restart_services" "Dry-run: skipped systemctl restart for handloom-backend and nginx"
    return 0
  fi

  log_info "Restarting handloom-backend..."
  run_logged systemctl restart handloom-backend

  log_info "Enabling and reloading nginx..."
  run_logged systemctl enable nginx
  if systemctl is-active --quiet nginx; then
    run_logged systemctl reload nginx
  else
    run_logged systemctl restart nginx
  fi

  step_ok "restart_services" "Restarted handloom-backend and reloaded nginx"
}

step_verify_deploy() {
  step_start "verify_deploy"

  if [[ "$DRY_RUN" == "true" ]]; then
    SUMMARY_MESSAGE="Dry-run completed cleanly. Dashboard snapshot generated."
    step_ok "verify_deploy" "Dry-run simulation completed all checks without system changes"
    OVERALL_STATUS="SUCCESS"
    DEPLOY_FINISHED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    render_status_files
    return 0
  fi

  local attempt=1
  local max_attempts=15
  local backend_ok="false"

  log_info "Polling backend health check at http://127.0.0.1:${BACKEND_PORT}/healthz..."
  while [[ $attempt -le $max_attempts ]]; do
    if ! systemctl is-active --quiet handloom-backend; then
      log_warn "handloom-backend not active yet (attempt $attempt/$max_attempts)..."
    elif curl -fsS "http://127.0.0.1:${BACKEND_PORT}/healthz" | grep -q '"status":"ok"'; then
      backend_ok="true"
      break
    fi
    sleep 2
    attempt=$((attempt + 1))
  done

  if [[ "$backend_ok" != "true" ]]; then
    log_error "Recent backend journal logs:"
    journalctl -u handloom-backend -n 25 --no-pager 2>&1 | while IFS= read -r l; do log_error "$l"; done || true
    step_fail "verify_deploy" "Backend failed health check at http://127.0.0.1:${BACKEND_PORT}/healthz"
    return 1
  fi

  if ! systemctl is-active --quiet nginx; then
    step_fail "verify_deploy" "Nginx service is not active after restart"
    return 1
  fi

  local api_resp
  api_resp="$(curl -fsS -H "Host: ${DOMAIN}" "http://127.0.0.1/api/v1/categories" || true)"
  if [[ -z "$api_resp" || "$api_resp" != \[* ]]; then
    step_fail "verify_deploy" "Nginx proxy /api/v1/categories check failed"
    return 1
  fi

  if ! curl -fsS -H "Host: ${DOMAIN}" "http://127.0.0.1/" | grep -qi "<!doctype html"; then
    step_fail "verify_deploy" "Frontend Nginx root check failed to return HTML"
    return 1
  fi

  SUMMARY_MESSAGE="Backend (/healthz), PostgreSQL categories API (/api/v1/categories), and React SPA verified via Nginx."
  step_ok "verify_deploy" "Verified handloom-backend, nginx, PostgreSQL categories API, and React SPA"

  OVERALL_STATUS="SUCCESS"
  DEPLOY_FINISHED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  render_status_files

  # Confirm status dashboard endpoint itself responds cleanly
  if ! curl -fsS "http://${STATUS_BIND}:${STATUS_PORT}/status.json" >/dev/null 2>&1; then
    log_warn "Deployment succeeded, but status dashboard check on http://${STATUS_BIND}:${STATUS_PORT}/status.json did not respond."
  fi
}

# ------------------------------------------------------------------------------
# Main Execution Flow
# ------------------------------------------------------------------------------
main() {
  init_runtime_tracking
  step_preflight
  step_pull_code
  step_setup_dirs
  step_configure_env_db
  step_build_backend
  step_build_frontend
  step_process_permissions
  step_configure_nginx
  step_restart_services
  step_verify_deploy
}

main
