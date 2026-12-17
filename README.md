<!-- SPDX-License-Identifier: GPL-3.0-or-later -->

# Ruosti Catalog — каталог приложений (M3.5)

GUI-каталог пакетов Ruosti: **Tauri 2** (Rust-бэкенд) + **React 18 / TypeScript
strict**. Приложение получает пакеты из self-hosted реестра `ruosti-sync` и
устанавливает их через `rpk install` (зависимости разрешает сам rpk).

```text
src-tauri/
├─ src/lib.rs            команды: list_packages, search_packages, get_package,
│                        install_package, list_installed, registry_url
├─ src/main.rs           точка входа
├─ tauri.conf.json       окно, бандл, иконки
├─ capabilities/default.json   ACL Tauri 2 (core:default)
├─ registry.json         конфиг: registryUrl (копируется рядом с бинарем)
└─ icons/                сгенерированные иконки
src/
├─ App.tsx               состояние: список/поиск/детали/установленные
├─ api.ts                реестр: invoke (Tauri) или axios (dev в браузере)
├─ types.ts, version.ts  типы API и сравнение semver
├─ components/           PackageList, PackageCard, PackageDetail, InstallButton
└─ styles/               тёмная тема (фон #0E1B16, акцент #2ECC71), CSS modules
```

## Архитектура

URL реестра не попадает во фронтенд: React вызывает Tauri-команды, Rust-бэкенд
ходит в реестр HTTP-клиентом (reqwest) и запускает `rpk` subprocess'ом:

- `install_package(id, version)` — скачивает .rpk во временный файл и вызывает
  `rpk install <файл>`; `rpk` сам разрешает зависимости и ставит набор одним
  поколением через `rpkd`;
- `list_installed()` — `rpk list`, разбор `id\tверсия\tstore/<hash>`;

Кнопка установки показывает статус: **Установлено** / **Установить** /
**Обновить** (сравнение версий на фронте, `src/version.ts`).

### Конфигурация

URL реестра (в порядке приоритета):

1. переменная окружения `RUOSTI_REGISTRY_URL`;
2. `registry.json` рядом с бинарем (`{"registryUrl": "http://localhost:5000"}`);
3. значение по умолчанию `http://127.0.0.1:5000`.

Остальное окружение:

- `RPK_BIN` — путь к `rpk` (по умолчанию — поиск в PATH);
- `RPK_TEMP_DIR` — каталог временных .rpk: должен быть **виден rpkd**. На
  устройстве песочница скрывает `/tmp`, поэтому каталог приложения (запущенного
  через appd) пишет во временные файлы `/root` — укажите `RPK_TEMP_DIR=/root`;
- `VITE_REGISTRY_URL` — URL реестра для dev-режима в браузере (без Tauri).

## Запуск в разработке

```sh
npm install
./scripts/dev-host.sh        # npm run tauri dev с чистым pkg-config хоста
# или напрямую, если shell не унаследовал окружение Buildroot:
npm run tauri dev
# только фронтенд в браузере (без установки):
VITE_REGISTRY_URL=http://localhost:5000 npm run dev
```

### Демо-стенд одной командой

```sh
./scripts/demo-host.sh       # реестр :5000 + rpkd + каталог
```

Скрипт поднимает реестр (`dotnet run`), запускает `rpkd` с отдельным store
(`~/.ruosti-demo/root`, переопределяется `RUOSTI_DEMO_DIR`), затем открывает
каталог. Дальше в окне: «Установить» у `org.ruosti.hello` → rpk скачает
`core-lib` из реестра и поставит оба пакета одним поколением. Проверка из
другого терминала:

```sh
RPK_ROOT=~/.ruosti-demo/root RPK_RUNTIME_DIR=~/.ruosti-demo/run rpk list
```

### Если Buildroot SDK «отравил» окружение терминала

После `. .../package/environment-setup/environment-setup` в shell живут
`PKG_CONFIG_LIBDIR`/`PKG_CONFIG_SYSROOT_DIR`, указывающие на
`aarch64-buildroot-linux-gnu/sysroot`. Там **нет** glib/gtk/webkit (в sysroot
только зависимости композитора), поэтому `cargo` падает на
`glib-sys`/`gio-sys`/`gdk-sys`/`libdbus-sys`/`soup3-sys`:

```text
Package 'glib-2.0' not found in the pkg-config search path
```

Решение на хосте — один раз на терминал:

```sh
unset PKG_CONFIG_LIBDIR PKG_CONFIG_SYSROOT_DIR PKG_CONFIG_PATH
# или просто:
./scripts/dev-host.sh
```

`scripts/dev-host.sh` делает это сам и не трогает остальное (PATH, rustc с
хост-таргетом). Кросс-сборка каталога под aarch64 из Buildroot-sysroot сейчас
невозможна: в sysroot нет gtk3/webkit2gtk/dbus/libsoup3 — эти пакеты и
интеграция Tauri в образ — план M4+ (см. «Buildroot»).

## Сборка

```sh
npm run build            # tsc --noEmit + vite build (dist/)
cd src-tauri && cargo clippy --all-targets -- -D warnings && cargo test
npm run tauri build      # релиз: бинарь + .deb (нужен webkit2gtk-4.1)
```

Системные зависимости Tauri на Linux: `libwebkit2gtk-4.1-dev`,
`build-essential`, `curl`, `wget`, `file`, `libxdo-dev`, `libssl-dev`,
`libayatana-appindicator3-dev`, `librsvg2-dev`.

## Упаковка как приложения Ruosti (.rpk)

Каталог — обычное приложение Ruosti: payload содержит собранный бинарь
`ruosti-catalog` (и `registry.json`), entry запускается через appd в
песочнице:

```sh
rpk init packaging/catalog
cp target/release/ruosti-catalog packaging/catalog/payload/
cp src-tauri/registry.json packaging/catalog/payload/
# manifest.toml: entry = "payload/ruosti-catalog", id = "org.ruosti.catalog"
rpk build packaging/catalog && rpk install org.ruosti.catalog.rpk
```

После установки каталог появляется в меню композитора (appd `RUN
org.ruosti.catalog`).

## Buildroot (aarch64)

Каталог собирается тем же пайплайном, что и остальные компоненты образа —
`ruosti/tools/build.py` (секция `TAURI_APPS`): фронтенд `npm run build`,
затем `cargo build --target aarch64-unknown-linux-gnu --features
custom-protocol` с sysroot Buildroot, затем `.rpk` в store поколения 1.

GUI-стек в образе включается в `ruosti-os/configs/ruosti_defconfig`:

```text
BR2_PACKAGE_MESA3D=y
BR2_PACKAGE_MESA3D_GALLIUM_DRIVER_SOFTPIPE=y
BR2_PACKAGE_MESA3D_OPENGL_EGL=y
BR2_PACKAGE_DBUS=y
BR2_PACKAGE_DEJAVU=y
BR2_PACKAGE_LIBGTK3=y
BR2_PACKAGE_LIBGTK3_WAYLAND=y
BR2_PACKAGE_WEBKITGTK=y
BR2_PACKAGE_WEBKITGTK_WAYLAND=y
```

Особенности гостя:

- адрес реестра — `registry.json` в payload (`http://10.0.2.2:5000`: хост
  из QEMU user-networking), реестр `ruosti-sync` запускается на хосте;
- `WEBKIT_DISABLE_COMPOSITING_MODE=1` — в QEMU нет GPU/EGL-драйвера,
  WebKit рендерит программно через `wl_shm`;
- `RPK_TEMP_DIR=/root` — `/tmp` в песочнице приватный, а `rpkd` вне её:
  скачанный `.rpk` должен быть в общем каталоге;
- песочница appd прокидывает `/usr/libexec` (хелперы WebKit), `/proc`,
  `/dev/shm` и `/dev/urandom` (его открывает JavaScriptCore), а
  `WAYLAND_DISPLAY` указывает на сокет `ruosti-0`;
- сеть в гостевой ОС поднимает композитор (PID 1) через
  `/etc/init.d/S40network` — QEMU раздаёт `10.0.2.15` по DHCP, без этого
  реестр по `10.0.2.2:5000` недоступен;
- рамку и кнопки окна рисует композитор (в `tauri.conf.json`
  `decorations: false`): GTK3 на Wayland всегда использует клиентские
  декорации и не умеет серверные.

## Известные ограничения M3.5

- реестр только plain HTTP (TLS — M4+);
- поиск — серверный LIKE, без ранжирования;
- `rpk` HTTP-клиент — HTTP/1.0 без TLS (самодостаточный, без reqwest);
- пагинация каталога — первая страница (до 50 пакетов).
