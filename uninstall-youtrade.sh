#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="$(realpath -m -- "${APP_DIR:-/opt/youtradecs}")"
SERVICE=youtrade-autotrade-telegram-service
IMAGE_NAME="${IMAGE_NAME:-youtrade.cs-autotrade-telegram-service}"
APPLY=0
REMOVE_IMAGE=0
for option in "$@"; do
  case "$option" in
    --yes) APPLY=1 ;;
    --remove-image) REMOVE_IMAGE=1 ;;
    *) echo "Использование: sudo bash uninstall-youtrade.sh [--yes] [--remove-image]" >&2; exit 2 ;;
  esac
done
[[ "$EUID" == 0 && "$APP_DIR" != / ]] || { echo "Проверьте права root и APP_DIR." >&2; exit 1; }
exec 9>/run/lock/youtradecs-deploy.lock
flock -n 9 || { echo "Установка или удаление уже выполняется." >&2; exit 1; }

# Метки Compose позволяют удалить контейнер даже после утраты default.env.
ids="$(docker ps --all --quiet --no-trunc \
  --filter "label=com.docker.compose.project.working_dir=$APP_DIR" \
  --filter "label=com.docker.compose.service=$SERVICE")"
for id in $ids; do
  owner="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$id")"
  service="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}}' "$id")"
  [[ "$owner" == "$APP_DIR" && "$service" == "$SERVICE" ]] || exit 1
done

echo "Telegram в $APP_DIR. Контейнеры: ${ids:-нет}."
if (( REMOVE_IMAGE )); then echo "Удалить локальный образ $IMAGE_NAME при наличии метки проекта."; fi
if (( ! APPLY )); then
  echo "Предпросмотр. Для выполнения добавьте --yes."
  exit 0
fi
for id in $ids; do
  docker stop "$id"
  docker rm "$id"
done
if (( REMOVE_IMAGE )); then
  owner="$(docker image inspect -f '{{index .Config.Labels "io.youtradecs.telegram.checkout"}}' "$IMAGE_NAME" 2>/dev/null || true)"
  if [[ "$owner" == "$APP_DIR" ]]; then
    docker image rm "$IMAGE_NAME"
  else
    echo "Образ отсутствует или принадлежность проекту не подтверждена. Пропускаю."
  fi
fi
echo "Удаление завершено. Файлы, сайты, nginx и тома сохранены."
