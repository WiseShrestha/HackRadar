/**
 * MLH seasons run from July to June and are named after the year they end in,
 * so events in December 2026 belong to the 2027 season.
 */
export function mlhSeasonForDate(date: Date): number {
  const year = date.getUTCFullYear();
  return date.getUTCMonth() >= 6 ? year + 1 : year;
}

/** The season schedule page that lists the season's upcoming and past events. */
export function mlhSeasonListingUrl(date: Date = new Date()): string {
  return `https://www.mlh.com/seasons/${mlhSeasonForDate(date)}/events`;
}

export const mlhConfig = {
  id: 'mlh',
  name: 'MLH',
  baseUrl: 'https://www.mlh.com',
  delayMs: 1000,
  concurrency: 1,
  retryAfterMs: 1500,
  timeoutMs: 20_000,
  enableProxy: false,
  userAgent: 'HackRadarBot/1.0 (+https://hackradar-nine.vercel.app/about)',
  headers: { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
  maxPages: 2,
  detailPageLimit: 25,
  crawlType: 'html' as const,
  sourceType: 'mlh' as const,
};
