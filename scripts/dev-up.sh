#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_DIR="$ROOT_DIR/.run"
LOG_DIR="$RUN_DIR/logs"
ENV_FILE="$ROOT_DIR/.env"
COMPOSE_FILE="$ROOT_DIR/docker-compose.kafka.yml"
BACKEND_PID_FILE="$RUN_DIR/backend.pid"
FRONTEND_PID_FILE="$RUN_DIR/frontend.pid"
POSTGRES_CONTAINER="${POSTGRES_CONTAINER:-apg-postgres}"
POSTGRES_DB="${POSTGRES_DB:-publicconnect_db}"

mkdir -p "$LOG_DIR"

# Avoid hanging forever when Docker daemon is unavailable.
export DOCKER_CLIENT_TIMEOUT="${DOCKER_CLIENT_TIMEOUT:-15}"
export COMPOSE_HTTP_TIMEOUT="${COMPOSE_HTTP_TIMEOUT:-120}"
DOCKER_CMD_TIMEOUT="${DOCKER_CMD_TIMEOUT:-20}"
DOCKER_COMPOSE_CMD_TIMEOUT="${DOCKER_COMPOSE_CMD_TIMEOUT:-60}"

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing command: $1"
    exit 1
  fi
}

run_with_timeout() {
  local timeout_seconds="$1"
  shift

  "$@" &
  local cmd_pid=$!
  local elapsed=0

  while kill -0 "$cmd_pid" >/dev/null 2>&1; do
    if (( elapsed >= timeout_seconds )); then
      kill "$cmd_pid" >/dev/null 2>&1 || true
      sleep 1
      kill -9 "$cmd_pid" >/dev/null 2>&1 || true
      wait "$cmd_pid" >/dev/null 2>&1 || true
      return 124
    fi
    sleep 1
    elapsed=$((elapsed + 1))
  done

  wait "$cmd_pid"
}

docker_cmd() {
  run_with_timeout "$DOCKER_CMD_TIMEOUT" docker "$@"
}

docker_compose_cmd() {
  run_with_timeout "$DOCKER_COMPOSE_CMD_TIMEOUT" docker compose -f "$COMPOSE_FILE" "$@"
}

check_node_version() {
  local raw major minor patch
  raw="$(node -v 2>/dev/null | sed 's/^v//')"
  IFS='.' read -r major minor patch <<<"$raw"

  if [[ -z "${major:-}" || -z "${minor:-}" ]]; then
    echo "Unable to parse Node version from: $raw"
    exit 1
  fi

  local supported="false"
  if (( major > 22 )); then
    supported="true"
  elif (( major == 22 && minor >= 12 )); then
    supported="true"
  elif (( major == 20 && minor >= 19 )); then
    supported="true"
  fi

  if [[ "$supported" != "true" ]]; then
    echo "Node.js v$raw detected."
    echo "This Angular project needs Node >=20.19 or >=22.12."
    echo "Recommended fix:"
    echo "  nvm install 20.19.0"
    echo "  nvm use 20.19.0"
    exit 1
  fi
}

warn_if_google_placeholders() {
  local cid="${GOOGLE_CLIENT_ID:-}"
  local csecret="${GOOGLE_CLIENT_SECRET:-}"

  if [[ -z "$cid" || -z "$csecret" ]]; then
    echo "WARNING: GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET not set. Google login will fail."
    return
  fi

  if [[ "$cid" == *"your_google"* || "$cid" == *"replace-me"* || "$cid" != *.apps.googleusercontent.com ]]; then
    echo "WARNING: GOOGLE_CLIENT_ID looks invalid ($cid)."
    echo "Google login requires a real Web OAuth client ID ending with .apps.googleusercontent.com."
  fi

  if [[ "$csecret" == *"your_google"* || "$csecret" == *"replace-me"* ]]; then
    echo "WARNING: GOOGLE_CLIENT_SECRET looks like a placeholder. Google login will fail."
  fi
}

pid_running() {
  local pid_file="$1"
  if [[ -f "$pid_file" ]]; then
    local pid
    pid="$(cat "$pid_file" 2>/dev/null || true)"
    if [[ -n "${pid}" ]] && kill -0 "$pid" >/dev/null 2>&1; then
      return 0
    fi
  fi
  return 1
}

wait_for_port() {
  local port="$1"
  local service="$2"
  local log_file="${3:-}"
  local i
  for i in $(seq 1 180); do
    if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
      echo "$service is listening on port $port"
      return 0
    fi
    sleep 1
  done
  echo "Timed out waiting for $service on port $port. Check logs."
  if [[ -n "$log_file" && -f "$log_file" ]]; then
    echo "----- Last 120 lines from $log_file -----"
    tail -n 120 "$log_file" || true
    echo "-----------------------------------------"
  fi
  return 1
}

free_port() {
  local port="$1"
  local pids

  pids="$(lsof -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -z "${pids}" ]]; then
    return
  fi

  echo "Stopping existing process(es) on port $port: $pids"
  kill $pids >/dev/null 2>&1 || true
  sleep 1

  pids="$(lsof -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -n "${pids}" ]]; then
    kill -9 $pids >/dev/null 2>&1 || true
  fi
}

load_env() {
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "Missing $ENV_FILE"
    echo "Run: cp .env.example .env and fill values"
    exit 1
  fi
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
}

docker_daemon_ready() {
  run_with_timeout 4 docker version --format '{{.Server.Version}}' >/dev/null 2>&1
}

ensure_docker_ready() {
  if docker_daemon_ready; then
    return
  fi

  if [[ "$(uname -s)" == "Darwin" ]]; then
    echo "Docker daemon is not responding. Attempting to start Docker Desktop..."
    open -a Docker >/dev/null 2>&1 || true
    local i
    for i in $(seq 1 12); do
      if docker_daemon_ready; then
        echo "Docker daemon is ready."
        return
      fi
      sleep 2
    done
  fi

  echo "Docker daemon is not responding."
  echo "Please restart Docker Desktop and then re-run:"
  echo "  ./scripts/dev-up.sh"
  exit 1
}

wait_for_postgres_ready() {
  local db_user="$1"
  local attempts=40
  local i

  for i in $(seq 1 "$attempts"); do
    if docker_cmd exec -i "$POSTGRES_CONTAINER" pg_isready -U "$db_user" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done

  return 1
}

recreate_postgres_container() {
  local db_user="$1"
  local db_pass="$2"

  echo "Recreating postgres container '$POSTGRES_CONTAINER' due to unhealthy/corrupt state..."
  docker_cmd rm -f -v "$POSTGRES_CONTAINER" >/dev/null 2>&1 || true

  docker_cmd run --name "$POSTGRES_CONTAINER" \
    -e POSTGRES_USER="$db_user" \
    -e POSTGRES_PASSWORD="$db_pass" \
    -e POSTGRES_DB="$POSTGRES_DB" \
    -p 5432:5432 -d postgres:16 >/dev/null
}

start_postgres() {
  local db_user="${DB_USERNAME:-postgres}"
  local db_pass="${DB_PASSWORD:-}"

  if [[ -z "$db_pass" ]]; then
    echo "DB_PASSWORD is empty in .env"
    exit 1
  fi

  if docker_cmd container inspect "$POSTGRES_CONTAINER" >/dev/null 2>&1; then
    docker_cmd start "$POSTGRES_CONTAINER" >/dev/null || true

    local container_pass
    container_pass="$(docker_cmd inspect "$POSTGRES_CONTAINER" --format '{{range .Config.Env}}{{println .}}{{end}}' | awk -F= '/^POSTGRES_PASSWORD=/{print substr($0,19)}' | head -n 1)"
    if [[ -n "$container_pass" && "$container_pass" != "${DB_PASSWORD:-}" ]]; then
      echo "Detected postgres container password differs from .env, using container password for this run."
      DB_PASSWORD="$container_pass"
      db_pass="$container_pass"
      export DB_PASSWORD
    fi
  else
    echo "Creating postgres container '$POSTGRES_CONTAINER'..."
    recreate_postgres_container "$db_user" "$db_pass"
  fi

  if ! wait_for_postgres_ready "$db_user"; then
    docker_cmd logs --tail 120 "$POSTGRES_CONTAINER" 2>/dev/null || true
    recreate_postgres_container "$db_user" "$db_pass"
    if ! wait_for_postgres_ready "$db_user"; then
      echo "Postgres container failed to become ready."
      docker_cmd logs --tail 120 "$POSTGRES_CONTAINER" 2>/dev/null || true
      exit 1
    fi
  fi

  local check_query="SELECT 1 FROM pg_database WHERE datname='${POSTGRES_DB}'"
  if ! docker_cmd exec -i "$POSTGRES_CONTAINER" psql -U "$db_user" -tc "$check_query" | grep -q 1; then
    echo "Creating database '$POSTGRES_DB'..."
    docker_cmd exec -i "$POSTGRES_CONTAINER" psql -U "$db_user" -c "CREATE DATABASE ${POSTGRES_DB};" >/dev/null
  fi
}

start_infra() {
  docker_compose_cmd up -d >/dev/null
}

start_backend() {
  if pid_running "$BACKEND_PID_FILE"; then
    echo "Backend already running (pid $(cat "$BACKEND_PID_FILE"))"
    return
  fi

  if lsof -nP -iTCP:8080 -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Port 8080 is already in use. Stop existing backend first."
    exit 1
  fi

  nohup env PATH="$PATH" bash -c "cd '$ROOT_DIR/backend' && mvn spring-boot:run" \
    >"$LOG_DIR/backend.log" 2>&1 &
  echo $! >"$BACKEND_PID_FILE"
  echo "Backend starting... logs: $LOG_DIR/backend.log"
}

start_frontend() {
  if pid_running "$FRONTEND_PID_FILE"; then
    echo "Frontend already running (pid $(cat "$FRONTEND_PID_FILE"))"
    return
  fi

  if lsof -nP -iTCP:4200 -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Port 4200 is already in use. Stop existing frontend first."
    exit 1
  fi

  nohup env PATH="$PATH" bash -c "cd '$ROOT_DIR/frontend' && echo \"Using Node \$(node -v)\" && if [[ ! -d node_modules ]]; then npm install; fi && npm start" \
    >"$LOG_DIR/frontend.log" 2>&1 &
  echo $! >"$FRONTEND_PID_FILE"
  echo "Frontend starting... logs: $LOG_DIR/frontend.log"
}

main() {
  require_cmd docker
  require_cmd node
  require_cmd mvn
  require_cmd npm
  require_cmd lsof

  check_node_version
  load_env
  ensure_docker_ready
  warn_if_google_placeholders
  start_postgres
  start_infra
  free_port 8080
  free_port 4200
  start_backend
  start_frontend

  wait_for_port 8080 "Backend" "$LOG_DIR/backend.log"
  wait_for_port 4200 "Frontend" "$LOG_DIR/frontend.log"

  echo
  echo "Demo stack is up."
  echo "Client login:  http://localhost:4200/client/login"
  echo "Worker login:  http://localhost:4200/worker/login"
  echo "Swagger:       http://localhost:8080/swagger-ui.html"
  echo "Kafdrop:       http://localhost:9000"
  echo "Mongo Express: http://localhost:8082"
}

main "$@"
