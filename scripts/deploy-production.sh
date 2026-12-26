#!/usr/bin/env bash
set -Eeuo pipefail

# Повторный запуск из checkout использует тот же загрузчик, что и первая установка.
if [[ "${1:-}" != --from-installer ]]; then
  exec bash "$(dirname -- "$0")/../install-youtrade.sh" "$@"
fi
: "${APP_DIR:?Запустите install-youtrade.sh}" "${ENV_SOURCE:?Не задан путь к default.env}"
flock -n 9 || { echo "Не получена блокировка установки." >&2; exit 1; }

WEB_ROOT="${WEB_ROOT:-/var/www/youtradecs-landing}"
DOCS_ROOT="${DOCS_ROOT:-/var/www/youtradecs-docs}"
OLD_WEB_ROOT="${OLD_WEB_ROOT:-/var/www/html/dist}"
NGINX_CONFIG="${NGINX_CONFIG:-/etc/nginx/sites-available/default}"
NGINX_ENABLED="${NGINX_ENABLED:-/etc/nginx/sites-enabled/default}"
export IMAGE_NAME="${IMAGE_NAME:-youtrade.cs-autotrade-telegram-service}"
SERVICE=youtrade-autotrade-telegram-service
# Проект Compose может включать соседние сервисы, отсутствующие в этом файле.
export COMPOSE_REMOVE_ORPHANS=0
COMPOSE=(docker compose -f "$APP_DIR/docker-compose.yaml")
PRUNE_MODE="${PRUNE_MODE:-project}"
export START_TIMEOUT="${START_TIMEOUT:-120}"
ENV_FILE="$APP_DIR/default.env"
IMAGE_LABEL="io.youtradecs.telegram.checkout=$APP_DIR"

case "$PRUNE_MODE" in
  project|system|none) ;;
  *) echo "PRUNE_MODE должен быть project, system или none." >&2; exit 1 ;;
esac
[[ "$START_TIMEOUT" =~ ^[1-9][0-9]*$ ]] || { echo "Проверьте START_TIMEOUT." >&2; exit 1; }
[[ -f "$OLD_WEB_ROOT/index.html" ]] || { echo "Старый frontend не найден." >&2; exit 1; }
for root in "$WEB_ROOT" "$DOCS_ROOT"; do
  [[ "$root" = /* && "$root" != / && "$(realpath -m -- "$root")" == "$root" ]] ||
    { echo "Проверьте абсолютные пути публикации." >&2; exit 1; }
done
[[ "$WEB_ROOT/" != "$DOCS_ROOT/"* && "$DOCS_ROOT/" != "$WEB_ROOT/"* ]] || exit 1
docker info >/dev/null
up_help="$(docker compose up --help)"
[[ "$up_help" == *--wait-timeout* ]] || { echo "Обновите Docker Compose для поддержки --wait-timeout." >&2; exit 1; }
cd "$APP_DIR"
echo "Устанавливается версия $(git rev-parse HEAD)"

# Резервные копии хранятся только до успешного старта Telegram.
BACKUP="$(mktemp -d)"
WEB_STAGE=""
DOCS_STAGE=""
NGINX_CHANGED=0
BOOTSTRAP=0
ENV_CHANGED=0
BOT_CHANGED=0
COMMITTED=0
PREVIOUS_IMAGE=""
WAS_RUNNING=false
SERVED_FILE="$BACKUP/served"
DOCS_BOOTSTRAP_CONFIG="/etc/nginx/sites-available/youtradecs-docs-bootstrap"
DOCS_BOOTSTRAP_ENABLED="/etc/nginx/sites-enabled/youtradecs-docs-bootstrap"

diagnose_bot() {
  local id
  id="$("${COMPOSE[@]}" ps --all --quiet "$SERVICE")" || return 1
  [[ -n "$id" && "$id" != *$'\n'* ]] || return 1
  # Не печатаем переменные окружения, сообщения приложения и произвольный вывод проб.
  docker inspect -f 'Telegram status={{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}} restarts={{.RestartCount}}
{{with .State.Health}}health={{.Status}} checks={{range .Log}}{{if eq .Output "no-listener\n"}}no-listener{{else if eq .Output "invalid-port\n"}}invalid-port{{else if eq .Output "missing-tcp\n"}}missing-tcp{{else if eq .Output "Health check exceeded timeout (5s)"}}timeout{{else}}code={{.ExitCode}}{{end}} {{end}}{{end}}' "$id" || return 1
  timeout 5s docker logs --tail 250 "$id" 2>&1 | awk '
    /PortInUseException|Address already in use/ { port=1 }
    /Could not resolve placeholder|ConfigurationPropertiesBindException/ { config=1 }
    /OutOfMemoryError/ { memory=1 }
    /ConnectException|UnknownHostException|SocketTimeoutException/ { network=1 }
    /Application run failed|APPLICATION FAILED TO START/ { failed=1 }
    END {
      if (port) print "Telegram: порт занят"
      if (config) print "Telegram: ошибка конфигурации Spring"
      if (memory) print "Telegram: не хватает памяти JVM"
      if (network) print "Telegram: ошибка соединения"
      if (failed) print "Telegram: Spring не запустился"
    }'
}

start_bot() {
  local rc
  "${COMPOSE[@]}" up -d --no-deps --no-build --pull never --force-recreate \
    --wait --wait-timeout "$START_TIMEOUT" "$SERVICE" || {
      rc=$?
      diagnose_bot >&2 || echo "Диагностика Telegram неполна." >&2
      return "$rc"
    }
}

restore_site() {
  local root="$1" stage="$2"
  [[ -n "$stage" && -f "$stage/publishing" ]] || return 0
  # Проверяем сами каталоги. Сигнал может прийти сразу после любого mv.
  if [[ ! -e "$stage/new" && -e "$root" ]]; then
    mv -T -- "$root" "$stage/failed" || return 1
  fi
  if [[ -e "$stage/previous" ]]; then
    [[ ! -e "$root" ]] && mv -T -- "$stage/previous" "$root" || return 1
  fi
}

publish_site() {
  local root="$1" stage="$2"
  touch "$stage/publishing"
  if [[ -e "$root" ]]; then mv -T -- "$root" "$stage/previous"; fi
  mv -T -- "$stage/new" "$root"
}

rollback() {
  local failed=0 bot_failed=0
  echo "Установка прервана. Восстанавливаю предыдущую версию." >&2
  if (( BOOTSTRAP )); then
    rm -f -- "$DOCS_BOOTSTRAP_ENABLED" "$DOCS_BOOTSTRAP_CONFIG" || failed=1
  fi
  if (( NGINX_CHANGED )); then
    rm -f -- "$NGINX_CONFIG" "$NGINX_ENABLED" || failed=1
    if [[ -f "$BACKUP/nginx" ]]; then cp -a -- "$BACKUP/nginx" "$NGINX_CONFIG" || failed=1; fi
    if [[ -e "$BACKUP/enabled" || -L "$BACKUP/enabled" ]]; then
      cp -a -- "$BACKUP/enabled" "$NGINX_ENABLED" || failed=1
    fi
  fi
  restore_site "$WEB_ROOT" "$WEB_STAGE" || failed=1
  restore_site "$DOCS_ROOT" "$DOCS_STAGE" || failed=1
  if (( NGINX_CHANGED || BOOTSTRAP )); then
    nginx -t && systemctl reload nginx || failed=1
  fi
  if (( BOT_CHANGED )); then
    "${COMPOSE[@]}" rm --stop --force "$SERVICE" || bot_failed=1
    if [[ -n "$PREVIOUS_IMAGE" ]]; then
      docker image tag "$PREVIOUS_IMAGE" "$IMAGE_NAME" || bot_failed=1
    fi
  fi
  if (( ENV_CHANGED )); then
    if [[ -f "$BACKUP/default.env" ]]; then
      if ! install -m 0600 "$BACKUP/default.env" "$ENV_FILE"; then
        echo "Восстановите default.env из $BACKUP вручную. Автозапуск отменён." >&2
        bot_failed=1
      fi
    else
      rm -f -- "$ENV_FILE" || bot_failed=1
    fi
  fi
  if (( BOT_CHANGED && ! bot_failed )) && [[ -n "$PREVIOUS_IMAGE" ]]; then
    if [[ "$WAS_RUNNING" == true ]]; then
      start_bot || bot_failed=1
    else
      if "${COMPOSE[@]}" create --no-build --pull never "$SERVICE"; then
        echo "До установки Telegram был остановлен. Предыдущий контейнер создан без запуска." >&2
      else
        bot_failed=1
      fi
    fi
  fi
  return $(( failed || bot_failed ))
}

cleanup() {
  local rc=$?
  trap - EXIT
  set +e
  if (( ! COMMITTED )); then
    if ! rollback; then
      echo "Откат неполный. Проверьте $BACKUP $WEB_STAGE $DOCS_STAGE" >&2
      exit 1
    fi
  fi
  rm -rf -- "$BACKUP"
  if [[ -n "$WEB_STAGE" ]]; then rm -rf -- "$WEB_STAGE"; fi
  if [[ -n "$DOCS_STAGE" ]]; then rm -rf -- "$DOCS_STAGE"; fi
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

# Сначала подготовить все три сборки, не останавливая действующий контейнер.
if [[ "$ENV_SOURCE" -ef "$ENV_FILE" ]]; then
  chmod 0600 "$ENV_FILE"
else
  if [[ -f "$ENV_FILE" ]]; then install -m 0600 "$ENV_FILE" "$BACKUP/default.env"; fi
  ENV_CHANGED=1
  install -m 0600 "$ENV_SOURCE" "$ENV_FILE"
fi
"${COMPOSE[@]}" config --quiet
previous_id="$("${COMPOSE[@]}" ps --all --quiet "$SERVICE")"
if [[ -n "$previous_id" ]]; then
  [[ "$previous_id" != *$'\n'* ]] || { echo "Найдено несколько экземпляров Telegram." >&2; exit 1; }
  owner="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$previous_id")"
  service="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}}' "$previous_id")"
  if [[ "$owner" != "$APP_DIR" || "$service" != "$SERVICE" ]]; then
    echo "Контейнер принадлежит другому каталогу или сервису. Проверьте проект Compose." >&2
    exit 1
  fi
  WAS_RUNNING="$(docker inspect -f '{{.State.Running}}' "$previous_id")"
  PREVIOUS_IMAGE="$(docker inspect -f '{{.Image}}' "$previous_id")"
  if (( ENV_CHANGED )) && [[ ! -s "$BACKUP/default.env" ]]; then
    echo "Нет прежнего default.env для отката Telegram. Восстановите его перед установкой." >&2
    exit 1
  fi
fi
if image_id="$(docker image inspect -f '{{.Id}}' "$IMAGE_NAME" 2>/dev/null)"; then
  image_owner="$(docker image inspect -f '{{index .Config.Labels "io.youtradecs.telegram.checkout"}}' "$IMAGE_NAME")"
  if [[ "$image_id" != "$PREVIOUS_IMAGE" && "$image_owner" != "$APP_DIR" ]]; then
    echo "Тег образа занят другим проектом. Проверьте IMAGE_NAME." >&2
    exit 1
  fi
fi
docker build --label "$IMAGE_LABEL" --iidfile "$BACKUP/image" .

cd "$APP_DIR/webapp"
npm ci
VITE_API_BASE_URL=https://youtradecs.xyz \
VITE_TELEGRAM_BOT_USERNAME=youtradecs_bot \
VITE_MARKET_FEE_PERCENT="${VITE_MARKET_FEE_PERCENT:-5}" \
npm run build
cd "$APP_DIR/user-docs"
npm ci
npm run build
cd "$APP_DIR"

stage_site() {
  local parent
  parent="$(dirname -- "$1")"
  mkdir -p -- "$parent"
  mktemp -d "$parent/.youtradecs-release.XXXXXX"
}

WEB_STAGE="$(stage_site "$WEB_ROOT")"
DOCS_STAGE="$(stage_site "$DOCS_ROOT")"
rsync --archive --chmod=D755,F644 "$APP_DIR/webapp/dist/" "$WEB_STAGE/new/"
rsync --archive --chmod=D755,F644 "$APP_DIR/user-docs/.vitepress/dist/" "$DOCS_STAGE/new/"
[[ -f "$WEB_STAGE/new/index.html" && -f "$WEB_STAGE/new/terms.html" && -f "$DOCS_STAGE/new/index.html" ]] ||
  { echo "Сборка сайта неполна." >&2; exit 1; }

publish_site "$WEB_ROOT" "$WEB_STAGE"
publish_site "$DOCS_ROOT" "$DOCS_STAGE"

# Сохранить и файл, и способ включения прежнего виртуального хоста.
if [[ -f "$NGINX_CONFIG" ]]; then cp -a -- "$NGINX_CONFIG" "$BACKUP/nginx"; fi
if [[ -e "$NGINX_ENABLED" || -L "$NGINX_ENABLED" ]]; then cp -a -- "$NGINX_ENABLED" "$BACKUP/enabled"; fi
if [[ ! -f /etc/letsencrypt/live/docs.youtradecs.xyz/fullchain.pem ]]; then
  BOOTSTRAP=1
  cat > "${DOCS_BOOTSTRAP_CONFIG}" <<EOF
server {
    listen 80;
    server_name docs.youtradecs.xyz;
    root ${DOCS_ROOT};
    location ^~ /.well-known/acme-challenge/ { try_files \$uri =404; }
    location / { return 404; }
}
EOF
  ln -sfn "${DOCS_BOOTSTRAP_CONFIG}" "${DOCS_BOOTSTRAP_ENABLED}"
  if ! nginx -t; then
    rm -f -- "${DOCS_BOOTSTRAP_ENABLED}" "${DOCS_BOOTSTRAP_CONFIG}"
    echo "Не удалось включить временную конфигурацию для сертификата документации." >&2
    exit 1
  fi
  systemctl reload nginx
  if ! certbot certonly --webroot --webroot-path "${DOCS_ROOT}" \
    --domain docs.youtradecs.xyz --non-interactive --agree-tos --register-unsafely-without-email; then
    rm -f -- "${DOCS_BOOTSTRAP_ENABLED}" "${DOCS_BOOTSTRAP_CONFIG}"
    nginx -t && systemctl reload nginx
    echo "Сертификат docs.youtradecs.xyz не получен. Проверьте DNS-запись A и доступность порта 80." >&2
    exit 1
  fi
  rm -f -- "${DOCS_BOOTSTRAP_ENABLED}" "${DOCS_BOOTSTRAP_CONFIG}"
fi

NGINX_CHANGED=1
install -m 0644 "${APP_DIR}/docs/nginx-youtradecs.xyz.conf" "${NGINX_CONFIG}"
ln -sfn "${NGINX_CONFIG}" "${NGINX_ENABLED}"
if ! nginx -t; then
  echo "Новая конфигурация nginx отклонена." >&2
  exit 1
fi
systemctl reload nginx

# ── 06. Проверка публикации и закрытых маршрутов ───────────────────────────
EXPECTED_SHA="$(sha256sum "${WEB_ROOT}/index.html" | awk '{print $1}')"
SERVED_SHA=""
for attempt in {1..15}; do
  if curl --connect-timeout 5 --max-time 20 --noproxy '*' --fail --silent --show-error --insecure --resolve 'youtradecs.xyz:443:127.0.0.1' \
    --header 'Cache-Control: no-cache' --output "${SERVED_FILE}" 'https://youtradecs.xyz/'; then
    SERVED_SHA="$(sha256sum "${SERVED_FILE}" | awk '{print $1}')"
    [[ "${SERVED_SHA}" != "${EXPECTED_SHA}" ]] || break
  fi
  sleep 1
done
if [[ "${SERVED_SHA}" != "${EXPECTED_SHA}" ]]; then
  echo "Nginx отдаёт неверный index.html для нового сайта." >&2
  echo "Ожидался SHA-256 ${EXPECTED_SHA}, получен ${SERVED_SHA:-нет ответа}." >&2
  exit 1
fi

EXPECTED_TERMS_SHA="$(sha256sum "${WEB_ROOT}/terms.html" | awk '{print $1}')"
if ! curl --connect-timeout 5 --max-time 20 --noproxy '*' --fail --silent --show-error --insecure --resolve 'youtradecs.xyz:443:127.0.0.1' \
  --output "${SERVED_FILE}" 'https://youtradecs.xyz/terms' \
  || [[ "$(sha256sum "${SERVED_FILE}" | awk '{print $1}')" != "${EXPECTED_TERMS_SHA}" ]]; then
  echo "Nginx не отдаёт отдельную страницу /terms." >&2
  exit 1
fi

EXPECTED_DOCS_SHA="$(sha256sum "${DOCS_ROOT}/index.html" | awk '{print $1}')"
SERVED_DOCS_SHA=""
for attempt in {1..15}; do
  if curl --connect-timeout 5 --max-time 20 --noproxy '*' --fail --silent --show-error --insecure --resolve 'docs.youtradecs.xyz:443:127.0.0.1' \
    --header 'Cache-Control: no-cache' --output "${SERVED_FILE}" 'https://docs.youtradecs.xyz/'; then
    SERVED_DOCS_SHA="$(sha256sum "${SERVED_FILE}" | awk '{print $1}')"
    [[ "${SERVED_DOCS_SHA}" != "${EXPECTED_DOCS_SHA}" ]] || break
  fi
  sleep 1
done
if [[ "${SERVED_DOCS_SHA}" != "${EXPECTED_DOCS_SHA}" ]]; then
  echo "Nginx отдаёт неверный index.html документации." >&2
  echo "Ожидался SHA-256 ${EXPECTED_DOCS_SHA}, получен ${SERVED_DOCS_SHA:-нет ответа}." >&2
  exit 1
fi

for host in youtradecs.xyz docs.youtradecs.xyz; do
  site_root="${WEB_ROOT}"
  [[ "${host}" != 'docs.youtradecs.xyz' ]] || site_root="${DOCS_ROOT}"
  for path in robots.txt sitemap.xml; do
    expected_sha="$(sha256sum "${site_root}/${path}" | awk '{print $1}')"
    if ! curl --connect-timeout 5 --max-time 20 --noproxy '*' --fail --silent --show-error --insecure --resolve "${host}:443:127.0.0.1" \
      --output "${SERVED_FILE}" "https://${host}/${path}" \
      || [[ "$(sha256sum "${SERVED_FILE}" | awk '{print $1}')" != "${expected_sha}" ]]; then
      echo "Nginx не отдаёт ${host}/${path} из опубликованной сборки." >&2
      exit 1
    fi
  done
done

for endpoint in overview overview/deals overview/operations overview/documents steam/currency; do
  if ! curl --connect-timeout 5 --max-time 20 --noproxy '*' --fail --silent --show-error --insecure --resolve 'youtradecs.xyz:443:127.0.0.1' \
    --output /dev/null "https://youtradecs.xyz/api/web/v1/${endpoint}"; then
    echo "Публичный API недоступен: ${endpoint}" >&2
    exit 1
  fi
done

PUBLIC_OLD_STATUS="$(curl --connect-timeout 5 --max-time 20 --noproxy '*' --silent --output /dev/null --write-out '%{http_code}' --insecure \
  --resolve 'youtradecs.xyz:443:127.0.0.1' 'https://youtradecs.xyz/old/')"
EXTRA_API_STATUS="$(curl --connect-timeout 5 --max-time 20 --noproxy '*' --silent --output /dev/null --write-out '%{http_code}' --insecure \
  --resolve 'youtradecs.xyz:443:127.0.0.1' 'https://youtradecs.xyz/api/private-probe')"
LOCAL_OLD_STATUS="$(curl --connect-timeout 5 --max-time 20 --noproxy '*' --silent --output /dev/null --write-out '%{http_code}' \
  --header 'Host: localhost' 'http://127.0.0.1/old/')"
LOCAL_PREFLIGHT_STATUS="$(curl --connect-timeout 5 --max-time 20 --noproxy '*' --silent --output /dev/null --write-out '%{http_code}' \
  --request OPTIONS --header 'Host: localhost' --header 'Origin: http://localhost:8080' \
  --header 'Access-Control-Request-Method: POST' --header 'Access-Control-Request-Headers: content-type' \
  'http://127.0.0.1/api/web/v1/user/sign-up')"
if [[ "${PUBLIC_OLD_STATUS}" != 404 || "${EXTRA_API_STATUS}" != 404 || "${LOCAL_OLD_STATUS}" != 200 || "${LOCAL_PREFLIGHT_STATUS}" != 204 ]]; then
  echo "Проверка доступа не пройдена: public old=${PUBLIC_OLD_STATUS}, extra api=${EXTRA_API_STATUS}, local old=${LOCAL_OLD_STATUS}, local preflight=${LOCAL_PREFLIGHT_STATUS}." >&2
  exit 1
fi

# Переключение после проверки обоих сайтов. На одном host-порту параллельный запуск невозможен.
docker image tag "$(cat "$BACKUP/image")" "$IMAGE_NAME"
BOT_CHANGED=1
start_bot
COMMITTED=1

# Чистить только после успешного старта. Общая очистка сервера требует явного выбора.
case "$PRUNE_MODE" in
  project) docker image prune -f --filter "label=$IMAGE_LABEL" || echo "Не удалось очистить старые образы." >&2 ;;
  system) docker system prune -f || echo "Не удалось выполнить общую очистку Docker." >&2 ;;
esac

echo "Сайт https://youtradecs.xyz/ и обучение https://docs.youtradecs.xyz/ опубликованы."
echo "Telegram работает в фоне. Логи доступны через docker compose logs --tail=100 в $APP_DIR."
