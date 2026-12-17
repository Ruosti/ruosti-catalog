// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * Запросы к реестру пакетов.
 *
 * Внутри Tauri вызовы идут через команды бэкенда (URL реестра скрыт).
 * В браузере (dev-режим) — прямой axios-запрос к VITE_REGISTRY_URL.
 */

import axios from 'axios';
import { invoke } from '@tauri-apps/api/core';
import type {
  InstalledPackage,
  PackageDetail,
  PackagePage,
} from './types';

/** Внутри Tauri (-production) или в браузере (dev). */
const inTauri = typeof window !== 'undefined'
  && '__TAURI_INTERNALS__' in window;

/** Базовый URL для dev-режима в браузере. */
const devRegistry = axios.create({
  baseURL: import.meta.env.VITE_REGISTRY_URL ?? 'http://localhost:5000',
  timeout: 30_000,
});

/** Список пакетов с пагинацией. */
export async function listPackages(page = 1, pageSize = 50): Promise<PackagePage> {
  if (inTauri) {
    return invoke<PackagePage>('list_packages', { page, pageSize });
  }
  const response = await devRegistry.get<PackagePage>('/api/packages', {
    params: { page, pageSize },
  });
  return response.data;
}

/** Поиск по id и описанию. */
export async function searchPackages(query: string, page = 1, pageSize = 50): Promise<PackagePage> {
  if (inTauri) {
    return invoke<PackagePage>('search_packages', { query, page, pageSize });
  }
  const response = await devRegistry.get<PackagePage>('/api/search', {
    params: { q: query, page, pageSize },
  });
  return response.data;
}

/** Детали пакета со всеми версиями. */
export async function getPackage(id: string): Promise<PackageDetail> {
  if (inTauri) {
    return invoke<PackageDetail>('get_package', { id });
  }
  const response = await devRegistry.get<PackageDetail>(
    `/api/packages/${encodeURIComponent(id)}`,
  );
  return response.data;
}

/** Установка пакета указанной версии (через `rpk install`). */
export async function installPackage(id: string, version: string): Promise<string> {
  if (inTauri) {
    return invoke<string>('install_package', { id, version });
  }
  // Браузер не может вызвать rpk — только диагностика dev-режима.
  throw new Error('Установка доступна только в приложении Ruosti');
}

/** Список установленных пакетов (`rpk list`). */
export async function listInstalled(): Promise<InstalledPackage[]> {
  if (inTauri) {
    return invoke<InstalledPackage[]>('list_installed');
  }
  return [];
}
