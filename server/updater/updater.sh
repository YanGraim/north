#!/usr/bin/env bash
# North Server updater (ADR 0025). Runs next to the API with:
#   /var/run/docker.sock  the host's Docker
#   /opt/north            the compose project (same path as on the host)
#   /updates              shared with the API: request.json in, status.json out
#   /backups              database dumps taken before each update
# It installs only ghcr.io/<repo>-server:<X.Y.Z>, never anything the request names.
set -uo pipefail

UPDATES=${NORTH_UPDATES_DIR:-/updates}
PROJECT=${NORTH_PROJECT_DIR:-/opt/north}
BACKUPS=${NORTH_BACKUPS_DIR:-/backups}
IMAGE=${NORTH_SERVER_IMAGE:-ghcr.io/yangraim/north-server}
API=${NORTH_API_CONTAINER:-north-api}
DB=${NORTH_DB_CONTAINER:-north-db}
ENV_FILE="$PROJECT/.env"

STATE=idle STEP= TARGET= MESSAGE= AT=

now() { date -u +%Y-%m-%dT%H:%M:%SZ; }

write_status() {
  jq -n --arg state "$STATE" --arg step "$STEP" --arg target "$TARGET" \
    --arg message "$MESSAGE" --arg at "$AT" --arg heartbeat "$(now)" \
    'def n: if . == "" then null else . end;
     {state:$state, step:($step|n), target:($target|n), message:($message|n), at:($at|n),
      heartbeat:$heartbeat}' \
    > "$UPDATES/.status.tmp" && mv "$UPDATES/.status.tmp" "$UPDATES/status.json"
}

step() { STEP=$1; MESSAGE=$2; echo "[$(now)] $STEP: $MESSAGE"; write_status; }

env_get() { grep -E "^$1=" "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2-; }

env_set() {
  # rewrite in place (keeps the file's inode, which compose may have bind-mounted)
  local rest
  rest=$(grep -vE "^$1=" "$ENV_FILE" 2>/dev/null)
  { [ -n "$rest" ] && printf '%s\n' "$rest"; printf '%s=%s\n' "$1" "$2"; } > "$ENV_FILE.north-tmp"
  cat "$ENV_FILE.north-tmp" > "$ENV_FILE" && rm -f "$ENV_FILE.north-tmp"
}

compose_api() { docker compose --project-directory "$PROJECT" up -d --no-deps api; }

healthy() {
  for _ in $(seq 1 "${NORTH_HEALTH_TRIES:-45}"); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$API" 2>/dev/null)" = healthy ] && return 0
    sleep "${NORTH_HEALTH_WAIT:-4}"
  done
  return 1
}

fail() {
  STATE=failed AT=$(now)
  step "${STEP:-check}" "$1"
}

update() {
  local version=$1 backup prev_image prev_version
  STATE=running TARGET=$version AT=$(now)
  prev_image=$(env_get NORTH_IMAGE); prev_image=${prev_image:-north-server}
  prev_version=$(env_get NORTH_VERSION); prev_version=${prev_version:-latest}

  step backup "Backup do banco"
  mkdir -p "$BACKUPS"
  backup="$BACKUPS/north-antes-$version-$(date -u +%Y%m%d%H%M%S).sql.gz"
  if ! docker exec "$DB" pg_dump -U north north | gzip > "$backup" || [ ! -s "$backup" ]; then
    rm -f "$backup"; fail "Backup do banco falhou; nada foi alterado"; return
  fi
  # keep the last 5 dumps
  ls -1t "$BACKUPS"/north-antes-*.sql.gz 2>/dev/null | tail -n +6 | while read -r old; do rm -f "$old"; done

  step download "Baixando $IMAGE:$version"
  local ok=0
  for attempt in $(seq 1 "${NORTH_PULL_TRIES:-20}"); do
    if docker pull -q "$IMAGE:$version" >/dev/null; then ok=1; break; fi
    MESSAGE="Baixando $IMAGE:$version (tentativa $((attempt + 1)))"; write_status
    sleep "${NORTH_PULL_WAIT:-15}"
  done
  [ $ok = 1 ] || { fail "Não foi possível baixar a imagem; o servidor continua em $prev_version"; return; }

  step restart "Reiniciando a API"
  env_set NORTH_IMAGE "$IMAGE"
  env_set NORTH_VERSION "$version"
  if compose_api && { step check "Conferindo a saúde da API"; healthy; }; then
    STATE=done AT=$(now)
    step check "Atualizado para $version"
    return
  fi

  step rollback "A API nova não ficou saudável; voltando para $prev_version"
  docker compose --project-directory "$PROJECT" stop api >/dev/null 2>&1
  # migrations may have run: put the database back as it was
  docker exec "$DB" psql -U north -d postgres -q \
    -c "DROP DATABASE north WITH (FORCE)" -c "CREATE DATABASE north OWNER north" \
    && gunzip -c "$backup" | docker exec -i "$DB" psql -q -U north north >/dev/null
  env_set NORTH_IMAGE "$prev_image"
  env_set NORTH_VERSION "$prev_version"
  compose_api
  if healthy; then
    fail "A versão $version não subiu; voltou para $prev_version com o banco de antes"
  else
    fail "A versão $version não subiu e a anterior também não; veja docker logs $API"
  fi
}

mkdir -p "$UPDATES"
# the API (user node, uid 1000) drops requests here
chown 1000:1000 "$UPDATES" 2>/dev/null; chmod 775 "$UPDATES" 2>/dev/null
[ -f "$UPDATES/status.json" ] && {
  STATE=$(jq -r '.state // "idle"' "$UPDATES/status.json")
  STEP=$(jq -r '.step // ""' "$UPDATES/status.json")
  TARGET=$(jq -r '.target // ""' "$UPDATES/status.json")
  MESSAGE=$(jq -r '.message // ""' "$UPDATES/status.json")
  AT=$(jq -r '.at // ""' "$UPDATES/status.json")
  # interrupted mid-update (updater restarted): report it, don't resume blindly
  [ "$STATE" = running ] && { STATE=failed; MESSAGE="Atualização interrompida; confira o servidor"; }
}
write_status
echo "[$(now)] north-updater watching $UPDATES"

while true; do
  if [ -f "$UPDATES/request.json" ]; then
    version=$(jq -r '.version // ""' "$UPDATES/request.json" 2>/dev/null)
    rm -f "$UPDATES/request.json"
    if [[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
      update "$version"
    else
      echo "[$(now)] ignored request with version '$version'"
    fi
  fi
  write_status
  [ "${NORTH_UPDATER_ONCE:-}" = 1 ] && exit 0
  sleep 5
done
