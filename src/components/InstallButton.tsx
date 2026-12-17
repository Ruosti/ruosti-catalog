// SPDX-License-Identifier: GPL-3.0-or-later

import { useCallback, useState } from 'react';
import { installPackage } from '../api';
import { compareVersions } from '../version';
import styles from './InstallButton.module.css';

interface InstallButtonProps {
  packageId: string;
  /** Последняя версия в реестре; null, если версий нет. */
  latestVersion: string | null;
  /** Установленная версия; null, если пакет не установлен. */
  installedVersion: string | null;
  onInstalled: () => void;
}

type Status = 'idle' | 'installing';

/**
 * Кнопка установки с статусом: «Установлено» / «Установить» / «Обновить».
 * Установка вызывает `rpk install` через Tauri-бэкенд.
 */
export function InstallButton({
  packageId,
  latestVersion,
  installedVersion,
  onInstalled,
}: InstallButtonProps) {
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);

  const outdated = installedVersion !== null
    && latestVersion !== null
    && compareVersions(installedVersion, latestVersion) < 0;

  const label = status === 'installing'
    ? 'Установка…'
    : installedVersion === null
      ? 'Установить'
      : outdated
        ? 'Обновить'
        : 'Установлено';

  const handleInstall = useCallback(async () => {
    if (!latestVersion || status === 'installing') {
      return;
    }
    setStatus('installing');
    setError(null);
    try {
      await installPackage(packageId, latestVersion);
      onInstalled();
    } catch (installError) {
      setError(installError instanceof Error ? installError.message : String(installError));
    } finally {
      setStatus('idle');
    }
  }, [latestVersion, packageId, onInstalled, status]);

  const done = installedVersion !== null && !outdated && status === 'idle';

  return (
    <span className={styles.wrapper}>
      <button
        type="button"
        className={done ? styles.done : styles.action}
        onClick={handleInstall}
        disabled={status === 'installing' || done || !latestVersion}
      >
        {label}
      </button>
      {error && <span className={styles.error} title={error}>ошибка</span>}
    </span>
  );
}
