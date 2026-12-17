// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright 2026 Ruosti contributors

//! Бинарь каталога приложений Ruosti.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    ruosti_catalog_lib::run()
}
