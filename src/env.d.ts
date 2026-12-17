// SPDX-License-Identifier: GPL-3.0-or-later

/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL реестра для dev-режима в браузере. */
  readonly VITE_REGISTRY_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
