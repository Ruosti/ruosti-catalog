// SPDX-License-Identifier: GPL-3.0-or-later

import type { PackageDetail } from '../types';
import { InstallButton } from './InstallButton';
import styles from './PackageDetail.module.css';

interface PackageDetailProps {
  detail: PackageDetail;
  installedVersion: string | null;
  onBack: () => void;
  onInstalled: () => void;
}

/** Карточка пакета: описание, все версии с зависимостями, установка. */
export function PackageDetail({ detail, installedVersion, onBack, onInstalled }: PackageDetailProps) {
  const latest = detail.versions[0] ?? null;

  return (
    <section className={styles.panel}>
      <button type="button" className={styles.back} onClick={onBack}>
        ← Назад к каталогу
      </button>

      <header className={styles.header}>
        <div>
          <h1 className={styles.id}>{detail.packageId}</h1>
          <p className={styles.description}>{detail.description || 'Описание не указано'}</p>
          <p className={styles.meta}>
            Лицензия: {detail.license || '—'} ·
            {' '}<a className={styles.link} href={detail.sourceUrl}>{detail.sourceUrl || 'источник не указан'}</a>
          </p>
        </div>
        <InstallButton
          packageId={detail.packageId}
          latestVersion={latest?.version ?? null}
          installedVersion={installedVersion}
          onInstalled={onInstalled}
        />
      </header>

      <h2 className={styles.sectionTitle}>Версии</h2>
      <ul className={styles.versions}>
        {detail.versions.map((version) => (
          <li key={version.version} className={styles.version}>
            <div className={styles.versionHead}>
              <span className={styles.versionNumber}>{version.version}</span>
              <span className={styles.versionMeta}>
                {version.runtime} · {(version.sizeBytes / 1024).toFixed(1)} КБ ·
                {' '}{new Date(version.publishedAt).toLocaleDateString()}
              </span>
            </div>
            {version.dependencies.length > 0 ? (
              <ul className={styles.dependencies}>
                {version.dependencies.map((dependency) => (
                  <li key={dependency.dependencyId} className={styles.dependency}>
                    {dependency.dependencyId} {dependency.versionConstraint}
                  </li>
                ))}
              </ul>
            ) : (
              <span className={styles.noDependencies}>без зависимостей</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
