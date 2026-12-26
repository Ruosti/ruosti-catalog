// SPDX-License-Identifier: GPL-3.0-or-later

import type { PackageSummary } from '../types';
import { InstallButton } from './InstallButton';
import styles from './PackageCard.module.css';

interface PackageCardProps {
  summary: PackageSummary;
  installedVersion: string | null;
  onOpen: (packageId: string) => void;
  onInstalled: () => void;
}

/** Карточка пакета: placeholder-иконка, id, версия, описание, установка. */
export function PackageCard({ summary, installedVersion, onOpen, onInstalled }: PackageCardProps) {
  return (
    <article className={styles.card}>
      <button
        type="button"
        className={styles.header}
        onClick={() => onOpen(summary.packageId)}
        title="Открыть карточку пакета"
      >
        <span className={styles.icon} aria-hidden="true">
          {summary.packageId.split('.').pop()?.slice(0, 2).toUpperCase()}
        </span>
        <span className={styles.names}>
          <span className={styles.id}>{summary.packageId}</span>
          <span className={styles.meta}>
            {summary.latestVersion ?? '—'} · {summary.versionCount} верс.
          </span>
        </span>
      </button>
      <p className={styles.description}>{summary.description || 'Описание не указано'}</p>
      <footer className={styles.footer}>
        <span className={styles.license}>{summary.license}</span>
        <InstallButton
          packageId={summary.packageId}
          latestVersion={summary.latestVersion}
          installedVersion={installedVersion}
          onInstalled={onInstalled}
        />
      </footer>
    </article>
  );
}
