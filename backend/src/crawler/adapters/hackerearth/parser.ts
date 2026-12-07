import * as cheerio from 'cheerio';

import type { RawHackathon } from '../../../pipeline/normalizer';
import { resolveSourceLink } from '../../core/sourceLink';

// HackerEarth event pages live at /challenges/hackathon/<slug>/ and
// /community/challenges/hackathon/<slug>/. Sub-pages such as /rules/ are not events.
const HACKEREARTH_EVENT_PATH = /^\/(community\/)?challenges\/hackathon\/([a-z0-9-]+)\/?$/i;

/** Returns the canonical event URL for a HackerEarth hackathon link, or null for any other link. */
function normalizeEventUrl(href: string | undefined): string | null {
  const resolved = resolveSourceLink(href, { baseUrl: 'https://www.hackerearth.com', domain: 'hackerearth.com' });
  if (!resolved) {
    return null;
  }

  const match = HACKEREARTH_EVENT_PATH.exec(new URL(resolved).pathname);
  if (!match) {
    return null;
  }

  const prefix = match[1] ? 'community/' : '';
  const slug = (match[2] ?? '').toLowerCase();
  return `https://www.hackerearth.com/${prefix}challenges/hackathon/${slug}/`;
}

export function parseHackerEarthPayload(html: string): RawHackathon[] {
  const $ = cheerio.load(html);
  const items: RawHackathon[] = [];
  const seen = new Set<string>();

  $('a[href]').each((_, element) => {
    const href = $(element).attr('href');
    const title = $(element).text().trim() || $(element).attr('aria-label') || '';
    const normalizedUrl = normalizeEventUrl(href);

    if (!normalizedUrl) {
      return;
    }

    if (seen.has(normalizedUrl)) {
      return;
    }

    seen.add(normalizedUrl);

    const cleanTitle = title.length > 80 ? title.slice(0, 77) + '...' : title || 'HackerEarth challenge';

    items.push({
      title: cleanTitle,
      description: `HackerEarth challenge from ${normalizedUrl}`,
      sourceUrl: normalizedUrl,
      sourceId: normalizedUrl,
      source: 'hackerearth',
      rawData: { html: html.slice(0, 1400), href: normalizedUrl },
    });
  });

  return items.slice(0, 25);
}
