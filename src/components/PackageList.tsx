// SPDX-License-Identifier: GPL-3.0-or-later

import type { InstalledPackage, PackageSummary } from '../types';
import { PackageCard } from './PackageCard';
import styles from './PackageList.module.css';

interface PackageListProps {
  packages: PackageSummary[];
  installed: Map<string, InstalledPackage>;
  loading: boolean;
  onOpen: (packageId: string) => void;
  onInstalled: () => void;
}

/** Сетка карточек пакетов; пустые состояния — загрузка и «ничего не найдено». */
export function PackageList({ packages, installed, loading, onOpen, onInstalled }: PackageListProps) {
  if (loading) {
    return <div className={styles.state}>Загрузка каталога…</div>;
  }
  if (packages.length === 0) {
    return <div className={styles.state}>Ничего не найдено</div>;
  }
  return (
    <div className={styles.grid}>
      {packages.map((summary) => (
        <PackageCard
          key={summary.packageId}
          summary={summary}
          installedVersion={installed.get(summary.packageId)?.version ?? null}
          onOpen={onOpen}
          onInstalled={onInstalled}
        />
      ))}
    </div>
  );
}
