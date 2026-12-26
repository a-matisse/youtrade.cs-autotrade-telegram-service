#!/usr/bin/env bash
set -Eeuo pipefail

# ── 01. Параметры ───────────────────────────────────────────────────────────
INSTALLER_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

# Необязательно: вставьте токен между кавычками в серверной копии установщика,
# чтобы не вводить его при каждом запуске. Не коммитьте заполненное поле в Git.
SAVED_GITHUB_TOKEN=""

DEFAULT_ENV_SOURCE="${INSTALLER_DIR}/default.env"
if [[ ! -f "${DEFAULT_ENV_SOURCE}" && -f "${INSTALLER_DIR}/../default.env" ]]; then
  DEFAULT_ENV_SOURCE="${INSTALLER_DIR}/../default.env"
fi
REPO_URL="${REPO_URL:-https://github.com/a-matisse/youtrade.cs-autotrade-telegram-service.git}"
BRANCH="${BRANCH:-main}"
APP_DIR="${APP_DIR:-/opt/youtradecs}"
ENV_SOURCE="${ENV_SOURCE:-${DEFAULT_ENV_SOURCE}}"
GITHUB_TOKEN="${GITHUB_TOKEN:-${SAVED_GITHUB_TOKEN}}"
ASKPASS_FILE=""
trap 'if [[ -n "$ASKPASS_FILE" ]]; then rm -f -- "$ASKPASS_FILE"; fi' EXIT

if [[ "${EUID}" -ne 0 ]]; then
  echo "Запустите установщик от root: sudo ./install-youtrade.sh" >&2
  exit 1
fi
if [[ ! -f /etc/os-release ]] || ! grep -q '^ID=ubuntu$' /etc/os-release; then
  echo "Установщик рассчитан на Ubuntu." >&2
  exit 1
fi
if [[ ! -f "${ENV_SOURCE}" ]]; then
  echo "Не найден ${ENV_SOURCE}. Положите default.env рядом с установщиком или задайте ENV_SOURCE." >&2
  exit 1
fi

# ── 02. Проверка готового сервера ──────────────────────────────────────────
command -v git >/dev/null 2>&1 || { echo "Git не найден." >&2; exit 1; }
command -v curl >/dev/null 2>&1 || { echo "curl не найден." >&2; exit 1; }
command -v rsync >/dev/null 2>&1 || { echo "rsync не найден." >&2; exit 1; }
command -v node >/dev/null 2>&1 || { echo "Node.js не найден." >&2; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "npm не найден." >&2; exit 1; }
command -v nginx >/dev/null 2>&1 || { echo "Nginx не найден." >&2; exit 1; }
command -v certbot >/dev/null 2>&1 || { echo "Certbot не найден." >&2; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "Docker не найден." >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 не найден." >&2; exit 1; }

# ── 03. Получение репозитория ──────────────────────────────────────────────
exec 9>/run/lock/youtradecs-deploy.lock
flock -n 9 || { echo "Установка или удаление уже выполняется." >&2; exit 1; }
APP_DIR="$(realpath -m -- "$APP_DIR")"
ENV_SOURCE="$(realpath -- "$ENV_SOURCE")"
[[ "$APP_DIR" != / && ! -L "$APP_DIR/default.env" ]] || { echo "Проверьте APP_DIR и default.env." >&2; exit 1; }
export APP_DIR ENV_SOURCE
export GIT_TERMINAL_PROMPT=0
if [[ -z "${GITHUB_TOKEN}" ]]; then
  read -rsp "GitHub Personal Access Token: " GITHUB_TOKEN
  echo
fi
if [[ -z "${GITHUB_TOKEN}" ]]; then
  echo "GitHub token не указан." >&2
  exit 1
fi
export GITHUB_TOKEN
ASKPASS_FILE="$(mktemp)"
chmod 0700 "${ASKPASS_FILE}"
cat > "${ASKPASS_FILE}" <<'ASKPASS'
#!/usr/bin/env bash
case "$1" in
  *Username*) printf '%s\n' 'x-access-token' ;;
  *Password*) printf '%s\n' "${GITHUB_TOKEN}" ;;
esac
ASKPASS
export GIT_ASKPASS="${ASKPASS_FILE}"

if [[ -d "${APP_DIR}/.git" ]]; then
  origin="$(git -C "$APP_DIR" remote get-url origin)"
  if [[ "${origin%.git}" != "${REPO_URL%.git}" ]]; then
    echo "origin отличается от ожидаемого REPO_URL. Получение кода отменено." >&2
    exit 1
  fi
  git -C "$APP_DIR" fetch origin "$BRANCH"
  if ! git -C "$APP_DIR" diff --quiet HEAD --; then
    echo "В checkout есть локальные правки. Сохраните их отдельно перед обновлением." >&2
    exit 1
  fi
  git -C "$APP_DIR" checkout --no-overwrite-ignore -B "$BRANCH" FETCH_HEAD
elif [[ -e "${APP_DIR}" ]]; then
  echo "${APP_DIR} существует, но не является Git-репозиторием." >&2
  exit 1
else
  install -d "$(dirname "${APP_DIR}")"
  git clone --branch "${BRANCH}" --single-branch "${REPO_URL}" "${APP_DIR}"
fi

rm -f -- "${ASKPASS_FILE}"
ASKPASS_FILE=""
unset GITHUB_TOKEN GIT_ASKPASS GIT_TERMINAL_PROMPT

# Дальше работает установщик полученной версии.
exec bash "$APP_DIR/scripts/deploy-production.sh" --from-installer
