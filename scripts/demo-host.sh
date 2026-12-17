#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Демо-стенд M3.5 на хосте одной командой:
#   1) проверяет/запускает реестр ruosti-sync (:5000, dotnet run);
#   2) запускает rpkd с отдельным store ($RUOSTI_DEMO_DIR/root);
#   3) открывает каталог (Tauri dev) с правильным окружением.
#
# После окна: «Установить» у org.ruosti.hello — rpk скачает core-lib
# из реестра и поставит оба пакета одним поколением:
#   RPK_ROOT=$RUOSTI_DEMO_DIR/root RPK_RUNTIME_DIR=$RUOSTI_DEMO_DIR/run rpk list
#
# Окружение: RUOSTI_DEMO_DIR (по умолчанию ~/.ruosti-demo),
# RPK_BIN, RUOSTI_REGISTRY_URL.

set -eu
cd "$(dirname "$0")/.."

DEMO_DIR="${RUOSTI_DEMO_DIR:-$HOME/.ruosti-demo}"
REPO_DIR="$(cd .. && pwd)"
export RPK_ROOT="$DEMO_DIR/root"
export RPK_RUNTIME_DIR="$DEMO_DIR/run"
export RPK_BIN="${RPK_BIN:-$REPO_DIR/ruosti-rpk/target/debug/rpk}"
export RUOSTI_REGISTRY_URL="${RUOSTI_REGISTRY_URL:-http://127.0.0.1:5000}"
RPKD_BIN="$(dirname "$RPK_BIN")/rpkd"

mkdir -p "$RPK_ROOT" "$RPK_RUNTIME_DIR"

if [ ! -x "$RPK_BIN" ] || [ ! -x "$RPKD_BIN" ]; then
  echo "[demo] сборка rpk/rpkd…"
  ( cd "$REPO_DIR/ruosti-rpk" && cargo build )
fi

# 1. Реестр.
if ! curl -s --max-time 2 "$RUOSTI_REGISTRY_URL/api/packages" >/dev/null 2>&1; then
  echo "[demo] запускаю реестр (dotnet run, лог $DEMO_DIR/registry.log)…"
  ( cd "$REPO_DIR/ruosti-sync/Ruosti.Registry" \
    && nohup dotnet run >"$DEMO_DIR/registry.log" 2>&1 & )
  attempt=0
  while ! curl -s --max-time 2 "$RUOSTI_REGISTRY_URL/api/packages" >/dev/null 2>&1; do
    attempt=$((attempt + 1))
    [ "$attempt" -gt 60 ] && { echo "[demo] реестр не поднялся, см. $DEMO_DIR/registry.log" >&2; exit 1; }
    sleep 0.5
  done
fi

# 2. rpkd этого demo-store.
if [ ! -S "$RPK_RUNTIME_DIR/rpkd.sock" ]; then
  echo "[demo] запускаю rpkd (store $RPK_ROOT, лог $DEMO_DIR/rpkd.log)…"
  nohup "$RPKD_BIN" >"$DEMO_DIR/rpkd.log" 2>&1 &
  attempt=0
  while [ ! -S "$RPK_RUNTIME_DIR/rpkd.sock" ]; do
    attempt=$((attempt + 1))
    [ "$attempt" -gt 20 ] && { echo "[demo] rpkd не поднялся, см. $DEMO_DIR/rpkd.log" >&2; exit 1; }
    sleep 0.2
  done
fi

generations=$(ls "$RPK_ROOT/generations" 2>/dev/null | wc -l)
echo "[demo] реестр: $RUOSTI_REGISTRY_URL"
echo "[demo] store:   $RPK_ROOT (поколений: $generations)"
echo "[demo] rpk:     $RPK_BIN"

# 3. Каталог (чистый pkg-config хоста).
exec ./scripts/dev-host.sh
