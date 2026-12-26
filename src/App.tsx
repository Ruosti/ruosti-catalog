// SPDX-License-Identifier: GPL-3.0-or-later

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  const [updatesOnly, setUpdatesOnly] = useState(false);
  const request = useRef(0);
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
    const current = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const page = searchQuery.trim()
        ? await searchPackages(searchQuery.trim())
        : await listPackages();
      if (request.current === current) setPackages(page.items);
    } catch (requestError) {
      if (request.current !== current) return;
      setError(requestError instanceof Error ? requestError.message : String(requestError));
      setPackages([]);
    } finally {
      if (request.current === current) setLoading(false);
    }
  }, []);

  // Поиск с задержкой, чтобы не дёргать реестр на каждый символ.
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPackages(query);
    }, query ? 250 : 0);
    return () => { clearTimeout(timer); request.current++; };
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

  const visible = updatesOnly ? packages.filter(pkg => !installedById.has(pkg.packageId)) : packages;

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
          aria-label="Поиск пакетов"
          placeholder="Поиск по имени или описанию…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </header>
      <nav className={styles.tools} aria-label="Фильтры каталога">
        <button type="button" aria-pressed={!updatesOnly} onClick={() => setUpdatesOnly(false)}>Все пакеты</button>
        <button type="button" aria-pressed={updatesOnly} onClick={() => setUpdatesOnly(true)}>Не установлены</button>
        <button type="button" disabled={loading} onClick={() => { void loadPackages(query); void refreshInstalled(); }}>Обновить</button>
      </nav>
      {error && <div className={styles.error}>{error}</div>}
      <PackageList
        packages={visible}
        installed={installedById}
        loading={loading}
        onOpen={openDetail}
        onInstalled={refreshInstalled}
      />
      <footer className={styles.footer}>
        Показано: {visible.length} · Установлено в системе: {installed.length}
      </footer>
    </div>
  );
}
