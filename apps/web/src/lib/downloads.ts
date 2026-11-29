/**
 * npm downloads for create-fs-app over the last 365 days, from the public npm
 * range API (the point/last-* endpoints return "not found" for this package).
 * Cached for a day. Any failure returns null so the figure is omitted rather
 * than shown stale or made up.
 */
const PACKAGE = 'create-fs-app';
const DAY_MS = 24 * 60 * 60 * 1000;

export interface Downloads {
  total: number;
  label: string;
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function getDownloads(): Promise<Downloads | null> {
  const end = new Date();
  const start = new Date(end.getTime() - 364 * DAY_MS);
  const url = `https://api.npmjs.org/downloads/range/${isoDay(start)}:${isoDay(end)}/${PACKAGE}`;
  try {
    const res = await fetch(url, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    const days = (data as { downloads?: unknown }).downloads;
    if (!Array.isArray(days)) return null;
    let total = 0;
    for (const day of days) {
      const count = (day as { downloads?: unknown }).downloads;
      if (typeof count !== 'number') return null;
      total += count;
    }
    return { total, label: 'in the last 12 months' };
  } catch {
    return null;
  }
}
