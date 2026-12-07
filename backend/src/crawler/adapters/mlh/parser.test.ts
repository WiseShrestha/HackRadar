import test from 'node:test';
import assert from 'node:assert/strict';

import { parseMlhPayload } from './parser';
import { mlhSeasonForDate, mlhSeasonListingUrl } from './config';

// Trimmed from the season schedule page at https://www.mlh.com/seasons/2027/events,
// which embeds its event data as Inertia page JSON with escaped slashes.
function seasonPage(props: Record<string, unknown>): string {
  const pageJson = JSON.stringify({ component: 'SeasonEvents/Index', props, url: '/seasons/2027/events' }).replace(/\//g, '\\/');
  return `<!DOCTYPE html><html><head><title>2027 Season Schedule</title></head>
    <body><div id="app"></div><script data-page="app" type="application/json">${pageJson}</script></body></html>`;
}

const HACK_CANADA = {
  id: '01a1eb17-3f68-91c9-50ae-d0c0402dbc6e',
  slug: 'hack-canada-2027',
  name: 'Hack Canada 2027',
  status: 'pending',
  startsAt: '2027-01-08T22:00:00Z',
  endsAt: '2027-01-10T22:00:00Z',
  url: '/events/hack-canada-2027/prizes',
  location: 'Toronto, Ontario',
  formatType: 'physical',
  formatLabel: 'In Person',
  logoUrl: 'https://mlhusercontent.com/logos/events/01a1eb17-3f68-91c9-50ae-d0c0402dbc6e/hack-canada-2027_0492264534f3_small.png',
  websiteUrl: 'https://hackcanada.org',
  customFields: { underserved_types: [], hackathon_focus: ['Software', 'Hardware'] },
  organizationName: null,
};

const SPACE_APPS_NYC = {
  id: '01a0f9d2-8235-468a-117b-e6e10b159f31',
  slug: 'nasa-s-space-apps-challenge-nyc',
  name: "NASA's Space Apps Challenge NYC",
  status: 'ended',
  startsAt: '2026-11-13T21:30:00Z',
  endsAt: '2026-11-15T21:30:00Z',
  url: '/events/nasa-s-space-apps-challenge-nyc/prizes',
  location: ' Brooklyn, New York',
  formatType: 'hybrid_physical',
  formatLabel: 'Hybrid (In Person)',
  websiteUrl: 'https://www.spaceappschallenge.org/2026/local-events/new-york/',
  customFields: { underserved_types: [], hackathon_focus: [] },
  organizationName: null,
};

const GLOBAL_HACK_WEEK = {
  id: '01958b91-157e-a041-8a13-2f3f005069bb',
  slug: 'global-hack-week-genai',
  name: 'Global Hack Week: GenAI',
  status: 'ended',
  startsAt: '2025-06-13T13:00:00Z',
  endsAt: '2025-06-19T17:00:00Z',
  url: '/events/global-hack-week-genai/prizes',
  location: 'Everywhere, Worldwide',
  formatType: 'digital',
  formatLabel: 'Digital',
  websiteUrl: 'https://events.mlh.io/events/12402-global-hack-week-genai',
  organizationName: 'Major League Hacking ',
};

const SEASON_FIXTURE = seasonPage({
  title: '2027 Season Schedule',
  upcomingEvents: [HACK_CANADA],
  pastEvents: [SPACE_APPS_NYC, GLOBAL_HACK_WEEK],
});

test('MLH parser maps events from the season schedule page data', () => {
  const [event] = parseMlhPayload(SEASON_FIXTURE);

  assert.equal(event?.title, 'Hack Canada 2027');
  assert.equal(event?.description, 'MLH event: Hack Canada 2027 in Toronto, Ontario');
  assert.equal(event?.source, 'mlh');
  assert.equal(event?.sourceId, '01a1eb17-3f68-91c9-50ae-d0c0402dbc6e');
  assert.equal(event?.sourceUrl, 'https://www.mlh.com/events/hack-canada-2027');
  assert.equal(event?.startDate?.toISOString(), '2027-01-08T22:00:00.000Z');
  assert.equal(event?.endDate?.toISOString(), '2027-01-10T22:00:00.000Z');
  assert.equal(event?.locationText, 'Toronto, Ontario');
  assert.equal(event?.mode, 'in_person');
  assert.equal(event?.applicationUrl, 'https://hackcanada.org');
  assert.equal(event?.imageUrl, HACK_CANADA.logoUrl);
  assert.equal(event?.themeText, 'Software, Hardware');
  assert.equal(event?.organizerName, undefined);
  assert.deepEqual((event?.rawData as { event?: unknown }).event, HACK_CANADA);
});

test('MLH parser includes upcoming and past events and maps every format', () => {
  const events = parseMlhPayload(SEASON_FIXTURE);

  assert.deepEqual(
    events.map((event) => [event.title, event.mode, event.locationText]),
    [
      ['Hack Canada 2027', 'in_person', 'Toronto, Ontario'],
      ["NASA's Space Apps Challenge NYC", 'hybrid', 'Brooklyn, New York'],
      ['Global Hack Week: GenAI', 'online', 'Everywhere, Worldwide'],
    ],
  );
  assert.equal(events[2]?.organizerName, 'Major League Hacking');
});

test('MLH parser keeps the first copy of an event listed twice', () => {
  const events = parseMlhPayload(seasonPage({
    upcomingEvents: [HACK_CANADA],
    pastEvents: [{ ...HACK_CANADA, name: 'Hack Canada 2027 duplicate' }],
  }));

  assert.deepEqual(events.map((event) => event.title), ['Hack Canada 2027']);
});

test('MLH parser skips incomplete events and events with unsafe slugs', () => {
  const events = parseMlhPayload(seasonPage({
    upcomingEvents: [
      { ...HACK_CANADA, id: '' },
      { ...HACK_CANADA, id: 'no-name', name: '   ' },
      { ...HACK_CANADA, id: 'no-slug', slug: '' },
      { ...HACK_CANADA, id: 'path-slug', slug: '../../evil' },
      { ...HACK_CANADA, id: 'host-slug', slug: '//evil.com/x' },
      null,
      'not-an-event',
      { ...HACK_CANADA, id: 'kept', slug: 'hack_ncstate-e7' },
    ],
  }));

  assert.deepEqual(events.map((event) => [event.sourceId, event.sourceUrl]), [
    ['kept', 'https://www.mlh.com/events/hack_ncstate-e7'],
  ]);
});

test('MLH parser ignores invalid dates, non-web links and unknown formats', () => {
  const [event] = parseMlhPayload(seasonPage({
    upcomingEvents: [{
      ...HACK_CANADA,
      startsAt: 'soon',
      endsAt: null,
      websiteUrl: 'javascript:alert(1)',
      logoUrl: 'data:image/png;base64,AAAA',
      formatType: 'teleportation',
      location: '',
      customFields: null,
    }],
  }));

  assert.equal(event?.startDate, undefined);
  assert.equal(event?.endDate, undefined);
  assert.equal(event?.applicationUrl, undefined);
  assert.equal(event?.imageUrl, undefined);
  assert.equal(event?.mode, undefined);
  assert.equal(event?.locationText, undefined);
  assert.equal(event?.themeText, undefined);
  assert.equal(event?.description, 'MLH event: Hack Canada 2027');
});

test('MLH parser returns no events when the page has no usable event data', () => {
  assert.deepEqual(parseMlhPayload(''), []);
  assert.deepEqual(parseMlhPayload('<html><body>No schedule</body></html>'), []);
  assert.deepEqual(parseMlhPayload('<script data-page="app" type="application/json">{not json</script>'), []);
  assert.deepEqual(parseMlhPayload(seasonPage({})), []);
  assert.deepEqual(parseMlhPayload(seasonPage({ upcomingEvents: 'none', pastEvents: null })), []);
});

test('MLH season follows the July-to-June season calendar', () => {
  assert.equal(mlhSeasonForDate(new Date('2026-12-07T00:00:00Z')), 2027);
  assert.equal(mlhSeasonForDate(new Date('2027-06-30T23:59:59Z')), 2027);
  assert.equal(mlhSeasonForDate(new Date('2027-07-01T00:00:00Z')), 2028);
  assert.equal(mlhSeasonForDate(new Date('2027-01-01T00:00:00Z')), 2027);
  assert.equal(
    mlhSeasonListingUrl(new Date('2026-12-07T00:00:00Z')),
    'https://www.mlh.com/seasons/2027/events',
  );
});
