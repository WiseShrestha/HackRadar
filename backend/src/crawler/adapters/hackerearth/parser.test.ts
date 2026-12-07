import test from 'node:test';
import assert from 'node:assert/strict';

import { parseHackerEarthPayload } from './parser';

const LISTING_FIXTURE = `
  <header>
    <a href="/login">Log in</a>
    <a href="https://www.hackerearth.com/signup">Sign up</a>
    <a href="/challenges/">Challenges</a>
    <a href="/challenges/hackathon/">Hackathons</a>
    <a href="/community/challenges/hackathon/">Community hackathons</a>
    <a href="/practice/">Practice</a>
    <a href="/blog/hackathon-tips">Blog</a>
    <a href="javascript:void(0)">Menu</a>
    <a href="mailto:support@hackerearth.com">Support</a>
  </header>
  <section>
    <a href="https://www.hackerearth.com/challenges/hackathon/climate-code-2027/">Climate Code Hackathon</a>
    <a href="/challenges/hackathon/data-sprint">Data Sprint</a>
    <a href="/community/challenges/hackathon/ml-cup/" aria-label="ML Cup"></a>
    <a href="/challenges/hackathon/climate-code-2027/">Climate Code Hackathon duplicate</a>
    <a href="/challenges/hackathon/banner.png">Banner</a>
    <a href="/challenges/competitive/coding-cup/">Coding Cup</a>
    <a href="https://example.com/challenges/hackathon/elsewhere/">Elsewhere</a>
  </section>
`;

test('HackerEarth parser extracts hackathon links in the current URL format', () => {
  const items = parseHackerEarthPayload(LISTING_FIXTURE);

  assert.deepEqual(
    items.map((item) => [item.title, item.sourceUrl]),
    [
      ['Climate Code Hackathon', 'https://www.hackerearth.com/challenges/hackathon/climate-code-2027/'],
      ['Data Sprint', 'https://www.hackerearth.com/challenges/hackathon/data-sprint/'],
      ['ML Cup', 'https://www.hackerearth.com/community/challenges/hackathon/ml-cup/'],
    ],
  );

  for (const item of items) {
    assert.equal(item.source, 'hackerearth');
    assert.equal(item.sourceId, item.sourceUrl);
    assert.equal(item.description, `HackerEarth challenge from ${item.sourceUrl}`);
    assert.equal((item.rawData as { href?: string }).href, item.sourceUrl);
  }
});

test('HackerEarth parser rejects navigation, listing, asset, competitive and off-site links', () => {
  const urls = parseHackerEarthPayload(LISTING_FIXTURE).map((item) => item.sourceUrl);

  for (const rejected of [
    'https://www.hackerearth.com/login',
    'https://www.hackerearth.com/signup',
    'https://www.hackerearth.com/challenges/',
    'https://www.hackerearth.com/challenges/hackathon/',
    'https://www.hackerearth.com/community/challenges/hackathon/',
    'https://www.hackerearth.com/practice/',
    'https://www.hackerearth.com/blog/hackathon-tips',
    'https://www.hackerearth.com/challenges/hackathon/banner.png',
    'https://www.hackerearth.com/challenges/competitive/coding-cup/',
    'https://example.com/challenges/hackathon/elsewhere/',
  ]) {
    assert.equal(urls.includes(rejected), false, `${rejected} should be rejected`);
  }
});

test('HackerEarth parser canonicalizes host, trailing slash, query and fragment variants', () => {
  const items = parseHackerEarthPayload(`
    <a href="/challenges/hackathon/open-source-week/">Open Source Week</a>
    <a href="https://www.hackerearth.com/challenges/hackathon/open-source-week">Open Source Week again</a>
    <a href="https://hackerearth.com/challenges/hackathon/open-source-week/?utm_source=mail">Tracked</a>
    <a href="/challenges/hackathon/open-source-week/#prizes">Prizes</a>
    <a href="/Challenges/Hackathon/Open-Source-Week/">Mixed case</a>
  `);

  assert.equal(items.length, 1);
  assert.equal(items[0]?.title, 'Open Source Week');
  assert.equal(items[0]?.sourceUrl, 'https://www.hackerearth.com/challenges/hackathon/open-source-week/');
});

test('HackerEarth parser ignores links to sub-pages of an event', () => {
  const items = parseHackerEarthPayload(`
    <a href="/challenges/hackathon/hackbenchers-4/rules/">Rules</a>
    <a href="/challenges/hackathon/hackbenchers-4/custom-tab/hackathon-guide/">Guide</a>
    <a href="/challenges/hackathon/hackbenchers-4/">Hackbenchers #4</a>
  `);

  assert.deepEqual(
    items.map((item) => [item.title, item.sourceUrl]),
    [['Hackbenchers #4', 'https://www.hackerearth.com/challenges/hackathon/hackbenchers-4/']],
  );
});

test('HackerEarth parser uses a fallback title and truncates long titles', () => {
  const [untitled, long] = parseHackerEarthPayload(`
    <a href="/challenges/hackathon/untitled/"></a>
    <a href="/challenges/hackathon/long/">${'Long challenge name '.repeat(10)}</a>
  `);

  assert.equal(untitled?.title, 'HackerEarth challenge');
  assert.equal(long?.title.length, 80);
  assert.ok(long?.title.endsWith('...'));
});

test('HackerEarth parser returns no events for empty or link-free input', () => {
  assert.deepEqual(parseHackerEarthPayload(''), []);
  assert.deepEqual(parseHackerEarthPayload('<p>Nothing scheduled</p>'), []);
});

test('HackerEarth parser caps results at 25 events', () => {
  const html = Array.from({ length: 30 }, (_, index) => `<a href="/challenges/hackathon/event-${index}/">Event ${index}</a>`).join('');

  assert.equal(parseHackerEarthPayload(html).length, 25);
});
