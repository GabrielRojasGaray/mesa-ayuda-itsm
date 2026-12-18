#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
LOAD_SECRET=$(openssl rand -hex 24)
LOAD_JWT=$(openssl rand -hex 48)
export LOAD_SECRET LOAD_JWT
project="itsm-load-$(openssl rand -hex 6)"
dc=(docker compose -p "$project" -f compose.yaml)
report="${HOME}/$project.log"
cleanup() {
  "${dc[@]}" down --volumes || echo "Revisar recursos de $project" >&2
}
trap cleanup EXIT
echo "Informe: $report"
{
  date -u
  git rev-parse HEAD
  docker compose version
  "${dc[@]}" up -d --build --wait --wait-timeout 180 api
  status=0
  "${dc[@]}" run --rm --no-deps k6 || status=$?
  counts=$("${dc[@]}" exec -T db sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -N -B -u fixture mesa_ayuda -e "SELECT COUNT(*), COUNT(DISTINCT requester_id) FROM tickets"')
  echo "Tickets y solicitantes: $counts"
  [[ "$counts" == $'1000\t50' ]] || exit 1
  exit "$status"
} 2>&1 | tee "$report"
