// SPDX-License-Identifier: GPL-3.0-or-later

/** Сравнение версий semver (major.minor.patch[-prerelease]) для статуса установки. */

/** Разбирает строку версии; некорректные считаются самыми старыми. */
export function parseVersion(version: string): number[] {
  const core = version.split('-')[0] ?? '';
  const parts = core.split('.').map((part) => Number.parseInt(part, 10));
  if (parts.length === 0 || parts.some((part) => !Number.isFinite(part))) {
    return [0, 0, 0];
  }
  while (parts.length < 3) {
    parts.push(0);
  }
  return parts.slice(0, 3);
}

/** -1, если left < right; 0 — равны; 1 — left > right. */
export function compareVersions(left: string, right: string): number {
  const a = parseVersion(left);
  const b = parseVersion(right);
  for (let index = 0; index < 3; index += 1) {
    const leftPart = a[index] ?? 0;
    const rightPart = b[index] ?? 0;
    if (leftPart !== rightPart) {
      return leftPart < rightPart ? -1 : 1;
    }
  }
  return 0;
}
