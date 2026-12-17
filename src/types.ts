// SPDX-License-Identifier: GPL-3.0-or-later

/** Типы API реестра пакетов Ruosti (см. ruosti-sync Controllers). */

/** Элемент списка пакетов. */
export interface PackageSummary {
  packageId: string;
  description: string;
  license: string;
  sourceUrl: string;
  latestVersion: string | null;
  versionCount: number;
}

/** Страница списка. */
export interface PackagePage {
  total: number;
  page: number;
  pageSize: number;
  items: PackageSummary[];
}

/** Зависимость версии. */
export interface DependencyInfo {
  dependencyId: string;
  versionConstraint: string;
}

/** Версия пакета в детальном ответе. */
export interface VersionInfo {
  version: string;
  runtime: string;
  sha256: string;
  sizeBytes: number;
  publishedAt: string;
  dependencies: DependencyInfo[];
}

/** Детальная информация о пакете. */
export interface PackageDetail {
  packageId: string;
  description: string;
  license: string;
  sourceUrl: string;
  versions: VersionInfo[];
}

/** Установленный пакет (результат `rpk list`). */
export interface InstalledPackage {
  id: string;
  version: string;
  hash: string;
}
