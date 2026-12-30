#!/usr/bin/env bash
set -euo pipefail

healthy() {
  for _ in $(seq 1 20); do
    curl -fs -o /dev/null "http://127.0.0.1:${PORT:-5000}/api/seasons" && return 0
    sleep 1
  done
  return 1
}

restart() {
  local units="$HOME/.config/systemd/user"
  install -Dm644 -t "$units" deploy/*.service
  if compgen -G "deploy/*.timer" >/dev/null; then install -Dm644 -t "$units" deploy/*.timer; fi
  systemctl --user daemon-reload
  systemctl --user enable --quiet win16
  systemctl --user restart win16
}

main() {
  cd "$(dirname "$(readlink -f "$0")")/.."
  export PATH="$HOME/.bun/bin:$PATH"
  export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"

  exec 9>/tmp/win16-deploy.lock
  flock 9

  local sha="" previous=""
  if [[ "${SSH_ORIGINAL_COMMAND:-}" =~ ^deploy\ ([0-9a-f]{40})$ ]]; then
    sha="${BASH_REMATCH[1]}"
  fi
  if [ -f dist/deployed-sha ]; then previous="$(cat dist/deployed-sha)"; fi

  echo "==> Updating source"
  git fetch --quiet origin main
  if [ -n "$sha" ]; then
    git merge-base --is-ancestor "$sha" origin/main || { echo "    $sha is not on main" >&2; return 1; }
    git reset --hard --quiet "$sha"
  else
    git reset --hard --quiet origin/main
  fi
  echo "    $(git log -1 --format='%h %s')"

  rm -rf dist/public-next
  mkdir -p dist/public-next
  if [ -n "$sha" ]; then
    echo "==> Installing runtime dependencies"
    bun install --frozen-lockfile --production --silent
    echo "==> Unpacking client build from CI"
    tar -xzf - -C dist/public-next
  else
    echo "==> Installing dependencies"
    bun install --frozen-lockfile --silent
    echo "==> Building client"
    bunx vite build --logLevel warn --outDir "$PWD/dist/public-next"
    bun scripts/compress.ts dist/public-next >/dev/null
  fi
  [ -f dist/public-next/index.html ] || { echo "    Client build is missing index.html" >&2; return 1; }

  if [ -d dist/public/assets ]; then
    cp -rp --update=none dist/public/assets/. dist/public-next/assets/
    find dist/public-next/assets -type f -mtime +14 -delete
  fi
  rm -rf dist/public-prev
  if [ -d dist/public ]; then mv dist/public dist/public-prev; fi
  mv dist/public-next dist/public

  echo "==> Restarting"
  restart
  echo "==> Health check"
  if healthy; then
    git rev-parse HEAD > dist/deployed-sha
    rm -rf dist/public-prev
    systemctl --user enable --quiet --now win16-backup.timer
    echo "    OK"
    return 0
  fi

  echo "    Server did not become healthy; recent logs:" >&2
  journalctl --user -u win16 -n 30 --no-pager >&2 || true
  if [ -n "$previous" ] && [ -d dist/public-prev ]; then
    echo "==> Rolling back to ${previous:0:7}" >&2
    git reset --hard --quiet "$previous"
    bun install --frozen-lockfile --production --silent
    rm -rf dist/public
    mv dist/public-prev dist/public
    restart
    if healthy; then echo "    Rolled back" >&2; else echo "    Rollback is unhealthy too" >&2; fi
  fi
  return 1
}

main "$@"
exit
