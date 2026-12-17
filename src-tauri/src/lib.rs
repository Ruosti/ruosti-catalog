// SPDX-License-Identifier: GPL-3.0-or-later

//! Каталог приложений Ruosti: Tauri-бэкенд, проксирующий реестр пакетов
//! (`ruosti-sync`) и вызывающий `rpk install` для установки.
//!
//! URL реестра не попадает во frontend: запросы идут через команды
//! [`list_packages`], [`search_packages`], [`get_package`], [`install_package`].
//! Адрес реестра: `RUOSTI_REGISTRY_URL` -> `registry.json` рядом с бинарем ->
//! `http://127.0.0.1:5000`.

use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::Serialize;

/// Реестр по умолчанию (self-hosted ruosti-sync).
const DEFAULT_REGISTRY: &str = "http://127.0.0.1:5000";
/// Таймауты HTTP-запросов к реестру.
const HTTP_TIMEOUT: Duration = Duration::from_secs(30);

/// Установленный пакет (результат `rpk list`).
#[derive(Debug, Clone, Serialize)]
pub struct PackageInfo {
    pub id: String,
    pub version: String,
    /// Хеш каталога store/<hash>.
    pub hash: String,
}

/// URL реестра: окружение -> registry.json рядом с бинарем -> значение по умолчанию.
#[tauri::command]
fn registry_url() -> String {
    registry_url_value().to_string()
}

fn registry_url_value() -> String {
    if let Ok(url) = std::env::var("RUOSTI_REGISTRY_URL")
        && !url.trim().is_empty()
    {
        return url.trim().trim_end_matches('/').to_owned();
    }
    if let Some(config) = config_file()
        && let Ok(text) = std::fs::read_to_string(&config)
        && let Ok(json) = serde_json::from_str::<serde_json::Value>(&text)
        && let Some(url) = json.get("registryUrl").and_then(serde_json::Value::as_str)
    {
        return url.trim_end_matches('/').to_owned();
    }
    DEFAULT_REGISTRY.to_owned()
}

/// Конфиг приложения: registry.json рядом с бинарем (или в RPK_CONFIG_DIR).
fn config_file() -> Option<PathBuf> {
    if let Ok(dir) = std::env::var("RPK_CONFIG_DIR") {
        return Some(PathBuf::from(dir).join("registry.json"));
    }
    std::env::current_exe()
        .ok()?
        .parent()
        .map(|directory| directory.join("registry.json"))
}

/// GET реестра с таймаутом; тело как JSON.
async fn registry_get(path: &str) -> Result<serde_json::Value, String> {
    let url = format!("{}{path}", registry_url_value());
    let response = reqwest::Client::builder()
        .timeout(HTTP_TIMEOUT)
        .build()
        .map_err(|error| format!("HTTP-клиент: {error}"))?
        .get(&url)
        .send()
        .await
        .map_err(|error| format!("реестр недоступен ({url}): {error}"))?;
    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|error| format!("чтение ответа реестра: {error}"))?;
    if !status.is_success() {
        return Err(format!("реестр: {url} -> HTTP {status}: {body}"));
    }
    serde_json::from_str(&body).map_err(|error| format!("реестр: некорректный JSON: {error}"))
}

/// Список пакетов реестра (GET /api/packages) — прокси во frontend.
#[tauri::command]
async fn list_packages(
    page: Option<u32>,
    page_size: Option<u32>,
) -> Result<serde_json::Value, String> {
    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(50);
    registry_get(&format!("/api/packages?page={page}&pageSize={page_size}")).await
}

/// Поиск по id и описанию (GET /api/search).
#[tauri::command]
async fn search_packages(
    query: String,
    page: Option<u32>,
    page_size: Option<u32>,
) -> Result<serde_json::Value, String> {
    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(50);
    let query = urlencoding_lite(&query);
    registry_get(&format!(
        "/api/search?q={query}&page={page}&pageSize={page_size}"
    ))
    .await
}

/// Детали пакета со всеми версиями (GET /api/packages/{id}).
#[tauri::command]
async fn get_package(id: String) -> Result<serde_json::Value, String> {
    registry_get(&format!("/api/packages/{}", urlencoding_lite(&id))).await
}

/// Установка пакета: скачивание .rpk из реестра во временный файл и
/// `rpk install <файл>` (зависимости разрешает сам rpk).
#[tauri::command]
async fn install_package(id: String, version: String) -> Result<String, String> {
    let url = format!(
        "{}/api/packages/{}/versions/{}/download",
        registry_url_value(),
        urlencoding_lite(&id),
        urlencoding_lite(&version)
    );
    let response = reqwest::Client::builder()
        .timeout(Duration::from_secs(300))
        .build()
        .map_err(|error| format!("HTTP-клиент: {error}"))?
        .get(&url)
        .send()
        .await
        .map_err(|error| format!("реестр недоступен ({url}): {error}"))?;
    let status = response.status();
    if !status.is_success() {
        return Err(format!("реестр: {url} -> HTTP {status}"));
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|error| format!("чтение .rpk: {error}"))?;

    let temporary = temporary_dir().join(format!("{}.rpk", sanitize(&id)));
    std::fs::write(&temporary, &bytes)
        .map_err(|error| format!("запись {}: {error}", temporary.display()))?;

    let output = tokio::process::Command::new(rpk_binary())
        .arg("install")
        .arg(&temporary)
        .env("RPK_REGISTRY", registry_url_value())
        .output()
        .await
        .map_err(|error| format!("запуск rpk: {error}"))?;

    let _ = std::fs::remove_file(&temporary);
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    if output.status.success() {
        Ok(stdout.trim_end().to_owned())
    } else {
        Err(if stderr.trim().is_empty() {
            format!("rpk install завершился с кодом {}", output.status)
        } else {
            stderr.trim_end().to_owned()
        })
    }
}

/// Установленные пакеты: `rpk list`, формат `id\tверсия\tstore/<hash>`.
#[tauri::command]
async fn list_installed() -> Result<Vec<PackageInfo>, String> {
    let output = tokio::process::Command::new(rpk_binary())
        .arg("list")
        .output()
        .await
        .map_err(|error| format!("запуск rpk: {error}"))?;
    if !output.status.success() {
        return Err(format!(
            "rpk list: {}",
            String::from_utf8_lossy(&output.stderr).trim_end()
        ));
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut packages = Vec::new();
    for (index, line) in stdout.lines().enumerate() {
        // Первая строка — количество пакетов (статус OK).
        if index == 0 || line.trim().is_empty() {
            continue;
        }
        let mut fields = line.split('\t');
        let (Some(id), Some(version)) = (fields.next(), fields.next()) else {
            continue;
        };
        packages.push(PackageInfo {
            id: id.to_owned(),
            version: version.to_owned(),
            hash: fields
                .next()
                .unwrap_or_default()
                .trim_start_matches("store/")
                .to_owned(),
        });
    }
    Ok(packages)
}

/// Бинарь rpk: RPK_BIN или поиск в PATH.
fn rpk_binary() -> String {
    if let Ok(path) = std::env::var("RPK_BIN")
        && !path.trim().is_empty()
    {
        return path.trim().to_owned();
    }
    "rpk".to_owned()
}

/// Каталог временных файлов: RPK_TEMP_DIR (на устройстве — каталог, видимый
/// rpkd, например /root) или системный temp.
///
/// В гостевой ОС `/tmp` — приватный tmpfs песочницы: rpkd за её пределами
/// скачанный .rpk не увидит. В этом случае (есть store `/ruosti`) кладём
/// временные файлы в `/root`, который примонтирован извне и виден демонам.
fn temporary_dir() -> PathBuf {
    if let Ok(dir) = std::env::var("RPK_TEMP_DIR")
        && !dir.trim().is_empty()
    {
        return PathBuf::from(dir);
    }
    if Path::new("/ruosti/store").is_dir() {
        return PathBuf::from("/root");
    }
    std::env::temp_dir()
}

/// Окружение для работы внутри песочницы Ruosti (гостевая ОС).
///
/// В песочнице нет EGL-драйвера и GPU (QEMU): WebKit переводим на
/// программный рендер. Если rpk/rpkd запускаются каталогом, им нужен адрес
/// реестра из того же конфига, что и HTTP-запросы.
fn prepare_guest_environment() {
    let guest = Path::new("/ruosti/store").is_dir();
    if !guest {
        return;
    }
    // SAFETY: вызывается до инициализации GTK/WebKit и до старта потоков
    // Tauri, поэтому других читателей переменных окружения нет.
    unsafe {
        if std::env::var_os("WEBKIT_DISABLE_COMPOSITING_MODE").is_none() {
            std::env::set_var("WEBKIT_DISABLE_COMPOSITING_MODE", "1");
        }
        if std::env::var_os("RPK_REGISTRY").is_none() {
            std::env::set_var("RPK_REGISTRY", registry_url_value());
        }
        if std::env::var_os("RPK_TEMP_DIR").is_none() {
            std::env::set_var("RPK_TEMP_DIR", temporary_dir());
        }
    }
}

/// Минимальное экранирование для подстановки в URL пути.
fn urlencoding_lite(value: &str) -> String {
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'.' | b'-' | b'_' | b'~' => {
                encoded.push(byte as char);
            }
            other => encoded.push_str(&format!("%{other:02X}")),
        }
    }
    encoded
}

/// Убирает из id пакета символы, небезопасные для имени файла.
fn sanitize(value: &str) -> String {
    value
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '_') {
                character
            } else {
                '_'
            }
        })
        .collect()
}

/// Точка входа приложения Tauri.
pub fn run() {
    prepare_guest_environment();
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            registry_url,
            list_packages,
            search_packages,
            get_package,
            install_package,
            list_installed
        ])
        .run(tauri::generate_context!())
        .expect("не удалось запустить каталог Ruosti");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_query_values() {
        assert_eq!(urlencoding_lite("org.ruosti.hello"), "org.ruosti.hello");
        assert_eq!(urlencoding_lite("a b/c"), "a%20b%2Fc");
    }

    #[test]
    fn sanitizes_file_names() {
        assert_eq!(sanitize("org.ruosti.hello"), "org.ruosti.hello");
        assert_eq!(sanitize("a/b c"), "a_b_c");
    }
}
