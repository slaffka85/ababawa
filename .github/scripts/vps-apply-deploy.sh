#!/usr/bin/env bash
# Apply a production deploy on the VPS. Invoked over SSH by deploy-vps.yml.
# Expects to run from /opt/abavava after Compose files have been copied.
set -euo pipefail

cd /opt/abavava

DEPLOY_API="$( [ "${DEPLOY_API:-false}" = true ] && echo true || echo false )"
DEPLOY_WEB="$( [ "${DEPLOY_WEB:-false}" = true ] && echo true || echo false )"
DEPLOY_COTURN="$( [ "${DEPLOY_COTURN:-false}" = true ] && echo true || echo false )"
DEPLOY_INFRA="$( [ "${DEPLOY_INFRA:-false}" = true ] && echo true || echo false )"
FULL="$( [ "${FULL:-false}" = true ] && echo true || echo false )"
API_IMAGE="${API_IMAGE:-}"
WEB_IMAGE="${WEB_IMAGE:-}"

if [ "$FULL" = true ]; then
  DEPLOY_API=true
  DEPLOY_WEB=true
  DEPLOY_COTURN=true
  DEPLOY_INFRA=true
fi

compose() {
  docker compose --env-file .env.production --env-file .deploy.env -f compose.prod.yaml "$@"
}

container_running() {
  local name="$1"
  [ "$(docker inspect --format '{{.State.Running}}' "$name" 2>/dev/null || true)" = true ]
}

upsert_env() {
  local file="$1"
  local key="$2"
  local value="$3"
  local tmp
  tmp="$(mktemp)"
  touch "$file"
  awk -v k="$key" -v v="$value" '
    BEGIN { done = 0 }
    index($0, k "=") == 1 {
      if (!done) { print k "=" v; done = 1 }
      next
    }
    { print }
    END { if (!done) print k "=" v }
  ' "$file" >"$tmp"
  cat "$tmp" >"$file"
  rm -f "$tmp"
}

read_env() {
  local file="$1"
  local key="$2"
  sed -n "s/^${key}=//p" "$file" | tr -d '\r' | tail -n 1
}

ensure_service_running() {
  local service="$1"
  local container="abavava-${service}-1"
  if ! container_running "$container"; then
    echo "Starting $service because it is not running."
    compose up -d --no-deps "$service"
  fi
}

test -r .env.production
umask 077
touch .deploy.env
chmod 600 .deploy.env

existing_api="$(read_env .deploy.env ABV_API_IMAGE)"
existing_web="$(read_env .deploy.env ABV_WEB_IMAGE)"

if [ "$DEPLOY_API" = true ]; then
  if [ -z "$API_IMAGE" ]; then
    echo "API_IMAGE is required when deploying api." >&2
    exit 1
  fi
  upsert_env .deploy.env ABV_API_IMAGE "$API_IMAGE"
elif [ -z "$existing_api" ]; then
  echo "ABV_API_IMAGE is missing in .deploy.env; run a full deploy or include api." >&2
  exit 1
fi

if [ "$DEPLOY_WEB" = true ]; then
  if [ -z "$WEB_IMAGE" ]; then
    echo "WEB_IMAGE is required when deploying web." >&2
    exit 1
  fi
  upsert_env .deploy.env ABV_WEB_IMAGE "$WEB_IMAGE"
elif [ -z "$existing_web" ]; then
  echo "ABV_WEB_IMAGE is missing in .deploy.env; run a full deploy or include web." >&2
  exit 1
fi

domain="$(read_env .env.production ABV_DOMAIN)"
case "$domain" in
  ''|*[!A-Za-z0-9.-]*) echo 'ABV_DOMAIN must be a hostname' >&2; exit 1 ;;
esac

username="$(read_env .deploy.env ABV_TURN_USERNAME)"
credential="$(read_env .deploy.env ABV_TURN_CREDENTIAL)"
if [ -z "$username" ]; then username="abv_$(openssl rand -hex 8)"; fi
if [ -z "$credential" ]; then credential="$(openssl rand -hex 32)"; fi
upsert_env .deploy.env ABV_TURN_URL "turn:${domain}:3478?transport=udp"
upsert_env .deploy.env ABV_TURN_USERNAME "$username"
upsert_env .deploy.env ABV_TURN_CREDENTIAL "$credential"

mail_from="$(read_env .env.production ABV_MAIL_FROM)"
mail_support="$(read_env .env.production ABV_MAIL_SUPPORT_EMAIL)"
if [ -z "$mail_from" ]; then mail_from="no-reply@$domain"; fi
if [ -z "$mail_support" ]; then mail_support="support@$domain"; fi
upsert_env .deploy.env ABV_MAIL_FROM "$mail_from"
upsert_env .deploy.env ABV_MAIL_SUPPORT_EMAIL "$mail_support"

# Compose bind-mounts a host file into the API container. A missing source
# would be created as a directory and break later deploys.
fcm_default_file="/opt/abavava/fcm-service-account.json"
fcm_container_file="/run/abavava/fcm-service-account.json"
fcm_host_file="$(read_env .env.production ABV_FCM_SERVICE_ACCOUNT_FILE)"
if [ -z "$fcm_host_file" ] && [ -f .fcm-host-path ]; then
  fcm_host_file="$(tr -d '\r' <.fcm-host-path | tail -n 1)"
fi
if [ -z "$fcm_host_file" ]; then
  fcm_host_file="$fcm_default_file"
fi
case "$fcm_host_file" in
  /*) ;;
  *)
    echo "ABV_FCM_SERVICE_ACCOUNT_FILE must be an absolute path on the VPS." >&2
    exit 1
    ;;
esac
fcm_configured=false
if [ "$fcm_host_file" != "$fcm_default_file" ] || [ -f .fcm-host-path ] || [ -n "$(read_env .env.production ABV_FCM_SERVICE_ACCOUNT_FILE)" ]; then
  fcm_configured=true
fi
if [ ! -e "$fcm_host_file" ]; then
  if [ "$fcm_configured" = true ]; then
    echo "FCM service account file $fcm_host_file was not found on the VPS." >&2
    exit 1
  fi
  umask 077
  : >"$fcm_host_file"
  chmod 600 "$fcm_host_file"
fi
if [ -d "$fcm_host_file" ]; then
  echo "$fcm_host_file is a directory; remove it and redeploy." >&2
  exit 1
fi
if [ -s "$fcm_host_file" ] && grep -q '"type"[[:space:]]*:[[:space:]]*"service_account"' "$fcm_host_file"; then
  upsert_env .deploy.env ABV_FCM_HOST_FILE "$fcm_host_file"
  upsert_env .deploy.env ABV_FCM_SERVICE_ACCOUNT_FILE "$fcm_container_file"
  echo "FCM service account is mounted for the API container."
else
  if [ "$fcm_configured" = true ]; then
    echo "FCM service account file $fcm_host_file is not a Firebase service-account JSON." >&2
    exit 1
  fi
  upsert_env .deploy.env ABV_FCM_HOST_FILE "$fcm_default_file"
  upsert_env .deploy.env ABV_FCM_SERVICE_ACCOUNT_FILE ""
  echo "FCM service account is not configured; Android push stays disabled."
fi
fcm_sha="$(sha256sum "$fcm_host_file" | awk '{print $1}')"
old_fcm_sha="$(read_env .deploy.env ABV_FCM_SERVICE_ACCOUNT_SHA)"
upsert_env .deploy.env ABV_FCM_SERVICE_ACCOUNT_SHA "$fcm_sha"
fcm_changed=false
if [ "$fcm_sha" != "$old_fcm_sha" ]; then
  fcm_changed=true
fi
# Drop obsolete key if a previous deploy wrote it.
if grep -q '^ABV_MAIL_APP_URL=' .deploy.env; then
  tmp="$(mktemp)"
  grep -v '^ABV_MAIL_APP_URL=' .deploy.env >"$tmp" || true
  cat "$tmp" >.deploy.env
  rm -f "$tmp"
fi

compose config --quiet

# GHCR login is performed by the workflow into DOCKER_CONFIG when API or web
# images must be pulled. Coturn/Postgres use public images.

if [ "$FULL" = true ] || [ "$DEPLOY_INFRA" = true ]; then
  echo "Applying Compose stack (infra/full). Unchanged services, including Postgres, stay up unless their config changed."
  if [ "$DEPLOY_API" = true ]; then compose pull api; fi
  if [ "$DEPLOY_WEB" = true ]; then compose pull web; fi
  if [ "$DEPLOY_COTURN" = true ] || [ "$FULL" = true ]; then compose pull coturn postgres || true; fi
  compose up -d --remove-orphans
else
  # Partial deploy: never recreate untouched stateful services.
  ensure_service_running postgres

  if [ "$DEPLOY_API" = true ]; then
    echo "Deploying api only."
    compose pull api
    compose up -d --no-deps api
  fi

  if [ "$DEPLOY_WEB" = true ]; then
    echo "Deploying web only."
    ensure_service_running api
    compose pull web
    compose up -d --no-deps web
  fi

  if [ "$DEPLOY_COTURN" = true ]; then
    echo "Deploying coturn only."
    compose pull coturn
    compose up -d --no-deps coturn
  fi

  if [ "$DEPLOY_API" = false ] && [ "$DEPLOY_WEB" = false ] && [ "$DEPLOY_COTURN" = false ]; then
    echo "No application services selected."
  fi
fi

if [ "$DEPLOY_COTURN" = true ] || [ "$FULL" = true ] || [ "$DEPLOY_INFRA" = true ]; then
  for attempt in $(seq 1 10); do
    state="$(docker inspect --format '{{.State.Status}}' abavava-coturn-1 2>/dev/null || true)"
    if [ "$state" = running ] && ss -H -lun 'sport = :3478' | grep -q .; then
      echo 'coturn is running and listening on UDP 3478.'
      break
    fi
    if [ "$attempt" -eq 10 ]; then
      docker inspect --format 'coturn state={{.State.Status}} exit={{.State.ExitCode}}' abavava-coturn-1 >&2 || true
      docker logs --tail=40 abavava-coturn-1 >&2 || true
      exit 1
    fi
    sleep 1
  done
fi

api_ready() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsS "http://127.0.0.1:18082/api/v1/readyz" >/dev/null 2>&1
  elif command -v wget >/dev/null 2>&1; then
    wget -q -O /dev/null "http://127.0.0.1:18082/api/v1/readyz"
  else
    container_running abavava-api-1
  fi
}

if [ "$fcm_changed" = true ] && [ "$DEPLOY_API" = false ] && [ "$FULL" = false ]; then
  echo "Recreating api to load updated FCM credentials."
  compose up -d --no-deps api
  DEPLOY_API=true
fi

if [ "$DEPLOY_API" = true ] || [ "$FULL" = true ]; then
  for attempt in $(seq 1 30); do
    if api_ready; then
      echo 'api readyz succeeded.'
      break
    fi
    if [ "$attempt" -eq 30 ]; then
      echo 'api did not become ready on 127.0.0.1:18082' >&2
      compose logs --tail=40 api >&2 || true
      exit 1
    fi
    sleep 2
  done
fi

compose ps
echo "Partial/full deploy applied: api=$DEPLOY_API web=$DEPLOY_WEB coturn=$DEPLOY_COTURN infra=$DEPLOY_INFRA full=$FULL"
