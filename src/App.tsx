// SPDX-License-Identifier: GPL-3.0-or-later

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { InstalledPackage, PackageDetail, PackageSummary } from './types';
import { getPackage, listInstalled, listPackages, searchPackages } from './api';
import { PackageList } from './components/PackageList';
import { PackageDetail as PackageDetailView } from './components/PackageDetail';
import styles from './App.module.css';

/**
 * Каталог приложений Ruosti: список пакетов реестра, поиск, детали и установка.
 */
export default function App() {
  const [packages, setPackages] = useState<PackageSummary[]>([]);
  const [query, setQuery] = useState('');
  const [installed, setInstalled] = useState<InstalledPackage[]>([]);
  const [selected, setSelected] = useState<PackageDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshInstalled = useCallback(async () => {
    try {
      setInstalled(await listInstalled());
    } catch {
      // Вне устройства rpk недоступен — каталог работает в режиме просмотра.
      setInstalled([]);
    }
  }, []);

  const loadPackages = useCallback(async (searchQuery: string) => {
    setLoading(true);
    setError(null);
    try {
      const page = searchQuery.trim()
        ? await searchPackages(searchQuery.trim())
        : await listPackages();
      setPackages(page.items);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : String(requestError));
      setPackages([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Поиск с задержкой, чтобы не дёргать реестр на каждый символ.
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPackages(query);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, loadPackages]);

  useEffect(() => {
    void refreshInstalled();
  }, [refreshInstalled]);

  const openDetail = useCallback(async (packageId: string) => {
    setError(null);
    try {
      setSelected(await getPackage(packageId));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : String(requestError));
    }
  }, []);

  const installedById = useMemo(() => {
    const map = new Map<string, InstalledPackage>();
    for (const packageInfo of installed) {
      map.set(packageInfo.id, packageInfo);
    }
    return map;
  }, [installed]);

  if (selected) {
    return (
      <div className={styles.app}>
        <PackageDetailView
          detail={selected}
          installedVersion={installedById.get(selected.packageId)?.version ?? null}
          onBack={() => setSelected(null)}
          onInstalled={refreshInstalled}
        />
      </div>
    );
  }

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <h1 className={styles.title}>Каталог приложений</h1>
        <input
          className={styles.search}
          type="search"
          placeholder="Поиск по имени или описанию…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </header>
      {error && <div className={styles.error}>{error}</div>}
      <PackageList
        packages={packages}
        installed={installedById}
        loading={loading}
        onOpen={openDetail}
        onInstalled={refreshInstalled}
      />
      <footer className={styles.footer}>
        Пакетов: {packages.length} · Установлено: {installed.length}
      </footer>
    </div>
  );
}
