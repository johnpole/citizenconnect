#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_DIR="$ROOT_DIR/.run"
COMPOSE_FILE="$ROOT_DIR/docker-compose.kafka.yml"
BACKEND_PID_FILE="$RUN_DIR/backend.pid"
FRONTEND_PID_FILE="$RUN_DIR/frontend.pid"
POSTGRES_CONTAINER="${POSTGRES_CONTAINER:-apg-postgres}"

export DOCKER_CLIENT_TIMEOUT="${DOCKER_CLIENT_TIMEOUT:-15}"
export COMPOSE_HTTP_TIMEOUT="${COMPOSE_HTTP_TIMEOUT:-120}"
DOCKER_CMD_TIMEOUT="${DOCKER_CMD_TIMEOUT:-20}"
DOCKER_COMPOSE_CMD_TIMEOUT="${DOCKER_COMPOSE_CMD_TIMEOUT:-60}"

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

stop_pid_file() {
  local pid_file="$1"
  local name="$2"

  if [[ ! -f "$pid_file" ]]; then
    return
  fi

  local pid
  pid="$(cat "$pid_file" 2>/dev/null || true)"
  if [[ -n "${pid}" ]] && kill -0 "$pid" >/dev/null 2>&1; then
    kill "$pid" >/dev/null 2>&1 || true
    sleep 1
    if kill -0 "$pid" >/dev/null 2>&1; then
      kill -9 "$pid" >/dev/null 2>&1 || true
    fi
    echo "Stopped $name (pid $pid)"
  fi

  rm -f "$pid_file"
}

free_port() {
  local port="$1"
  local pids

  pids="$(lsof -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -z "${pids}" ]]; then
    return
  fi

  kill $pids >/dev/null 2>&1 || true
  sleep 1

  pids="$(lsof -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -n "${pids}" ]]; then
    kill -9 $pids >/dev/null 2>&1 || true
  fi
}

main() {
  stop_pid_file "$BACKEND_PID_FILE" "backend"
  stop_pid_file "$FRONTEND_PID_FILE" "frontend"
  free_port 8080
  free_port 4200

  if docker_cmd version --format '{{.Server.Version}}' >/dev/null 2>&1; then
    docker_compose_cmd down >/dev/null 2>&1 || true
    docker_cmd stop "$POSTGRES_CONTAINER" >/dev/null 2>&1 || true
  else
    echo "Docker daemon is not responding; skipped docker teardown."
  fi

  echo "Stopped frontend, backend, Kafka/Zookeeper/Kafdrop/Mongo, and Postgres."
}

main "$@"
