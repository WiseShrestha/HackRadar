import * as cheerio from 'cheerio';

import type { RawHackathon } from '../../../pipeline/normalizer';

const MLH_EVENT_BASE_URL = 'https://www.mlh.com/events/';
const MLH_SLUG_PATTERN = /^[a-z0-9_-]+$/i;

type MlhMode = NonNullable<RawHackathon['mode']>;

const MLH_FORMAT_MODES: Record<string, MlhMode> = {
  physical: 'in_person',
  digital: 'online',
  hybrid_physical: 'hybrid',
  hybrid_digital: 'hybrid',
};

/**
 * Parses an MLH season schedule page (https://www.mlh.com/seasons/<season>/events).
 *
 * The page renders client-side from Inertia page data embedded as JSON in
 * `<script data-page="app">`; its `upcomingEvents` and `pastEvents` props hold the events.
 */
export function parseMlhPayload(html: string): RawHackathon[] {
  const props = readPageProps(html);
  if (!props) {
    return [];
  }

  const entries = [props.upcomingEvents, props.pastEvents].flatMap((list) => (Array.isArray(list) ? list : []));
  const items: RawHackathon[] = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    const item = mapEventToRawHackathon(entry);
    if (!item || seen.has(item.sourceId)) {
      continue;
    }

    seen.add(item.sourceId);
    items.push(item);
  }

  return items;
}

function readPageProps(html: string): Record<string, unknown> | null {
  const pageJson = cheerio.load(html)('script[data-page="app"]').first().text();
  if (!pageJson.trim()) {
    return null;
  }

  try {
    const page: unknown = JSON.parse(pageJson);
    const props = isRecord(page) ? page.props : undefined;
    return isRecord(props) ? props : null;
  } catch {
    return null;
  }
}

function mapEventToRawHackathon(entry: unknown): RawHackathon | null {
  if (!isRecord(entry)) {
    return null;
  }

  const id = text(entry.id);
  const slug = text(entry.slug);
  const title = text(entry.name);
  if (!id || !title || !MLH_SLUG_PATTERN.test(slug)) {
    return null;
  }

  const location = text(entry.location);
  const focus = isRecord(entry.customFields) && Array.isArray(entry.customFields.hackathon_focus)
    ? entry.customFields.hackathon_focus.map(text).filter(Boolean)
    : [];

  return {
    title,
    description: location ? `MLH event: ${title} in ${location}` : `MLH event: ${title}`,
    sourceUrl: `${MLH_EVENT_BASE_URL}${slug}`,
    sourceId: id,
    source: 'mlh',
    startDate: parseDate(entry.startsAt),
    endDate: parseDate(entry.endsAt),
    locationText: location || undefined,
    mode: MLH_FORMAT_MODES[text(entry.formatType)],
    applicationUrl: httpUrl(entry.websiteUrl),
    imageUrl: httpUrl(entry.logoUrl),
    organizerName: text(entry.organizationName) || undefined,
    themeText: focus.length > 0 ? focus.join(', ') : undefined,
    rawData: { event: entry },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseDate(value: unknown): Date | undefined {
  const raw = text(value);
  if (!raw) {
    return undefined;
  }

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function httpUrl(value: unknown): string | undefined {
  const raw = text(value);
  try {
    const { protocol } = new URL(raw);
    return protocol === 'http:' || protocol === 'https:' ? raw : undefined;
  } catch {
    return undefined;
  }
}
