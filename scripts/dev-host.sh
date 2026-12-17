#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Запуск каталога в режиме разработки на хосте (x86_64).
#
# Если терминал унаследовал окружение Buildroot SDK (environment-setup),
# PKG_CONFIG_LIBDIR/PKG_CONFIG_SYSROOT_DIR указывают на aarch64-sysroot без
# glib/gtk/webkit — cargo не находит хостовые библиотеки. Для хостовой
# сборки эти переменные снимаем, остальное (PATH, CC, LD) не трогаем:
# компилятор хоста останется системным, а не aarch64.
#
# Использование:
#   scripts/dev-host.sh          # npm run tauri dev
#   scripts/dev-host.sh build    # npm run build (фронтенд)
#   npm run tauri dev            # если shell чистый (без Buildroot env)

set -eu
cd "$(dirname "$0")/.."

unset PKG_CONFIG_LIBDIR PKG_CONFIG_SYSROOT_DIR PKG_CONFIG_PATH \
      PKG_CONFIG_ALLOW_SYSTEM_CFLAGS PKG_CONFIG_ALLOW_SYSTEM_LIBS \
      CC CXX LD AR AS RANLIB STRIP \
      CFLAGS CXXFLAGS LDFLAGS \
      CROSS_COMPILE ARCH KERNELDIR CONFIGURE_FLAGS

target="${1:-dev}"
case "$target" in
  dev)
    exec npm run tauri dev
    ;;
  build)
    exec npm run build
    ;;
  tauri)
    shift
    exec npm run tauri -- "$@"
    ;;
  *)
    echo "usage: $0 [dev|build|tauri ...]" >&2
    exit 2
    ;;
esac
