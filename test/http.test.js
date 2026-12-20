// -----------------------------------------------------------------------------
// src/api/http.js: the pauses of a failing source (429, 5xx, no answer), their
// copy in /data, and the bounded body reads.
// -----------------------------------------------------------------------------

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  clearPauses,
  loadPauses,
  MAX_BODY_BYTES,
  PAUSE_MAX_MS,
  PAUSE_MIN_MS,
  pausedFor,
  pauseFor,
  readBody,
  readBodyText,
  request,
  resetPauseStore,
  ResponseTooLargeError,
  retryAfterMs,
  setDataDir,
  setHttpClock,
  SourcePausedError,
  stopPauses,
  GONE_PAUSES_MS,
  gonePauseFor,
  MAX_REDIRECTS,
  TooManyRedirectsError,
} from '../src/api/http.js';
import { restoreFetch, stubFetch } from './helpers/stubFetch.js';
import {
  getTripUpdates,
  clearRealtimeCache,
  FEED_GONE_MESSAGE,
  FEED_REFUSED_MESSAGE,
  RealtimeApiError,
} from '../src/api/realtime.js';
import { encodeFeed } from './helpers/gtfsRealtimeEncoder.js';
import { normalizeConfig } from '../src/config.js';
import { NETWORK } from '../src/network.js';

const TRIPS = NETWORK.realtime.tripUpdatesUrl;
const ALERTS = NETWORK.realtime.alertsUrl;

/** A clock that only moves when told: monotonic and wall apart. */
function manualClock({ mono = 1_000, wall = Date.UTC(2026, 11, 8, 12) } = {}) {
  const clock = {
    mono,
    wall,
    monotonic: () => clock.mono,
    now: () => clock.wall,
    advance(ms) {
      clock.mono += ms;
      clock.wall += ms;
    },
  };
  return clock;
}

let clock;
beforeEach(async () => {
  await resetPauseStore();
  clock = manualClock();
  setHttpClock(clock);
  clearRealtimeCache();
});
afterEach(async () => {
  restoreFetch();
  setHttpClock();
  setDataDir('/data');
  await resetPauseStore();
});

test('a 503 pauses its source for a minute, doubling, at most 6 hours', async () => {
  const calls = stubFetch({ '/TripUpdates': { status: 503, body: 'down' } });
  const response = await request(TRIPS);
  assert.equal(response.status, 503);
  assert.equal(pausedFor(TRIPS), PAUSE_MIN_MS);
  // Paused: nothing is sent.
  await assert.rejects(request(TRIPS), SourcePausedError);
  assert.equal(calls.length, 1);
  clock.advance(PAUSE_MIN_MS);
  await request(TRIPS);
  assert.equal(calls.length, 2);
  assert.equal(pausedFor(TRIPS), 2 * PAUSE_MIN_MS);
  assert.equal(pauseFor(1, null), PAUSE_MIN_MS);
  assert.equal(pauseFor(3, null), 4 * PAUSE_MIN_MS);
  assert.equal(pauseFor(30, null), PAUSE_MAX_MS);
  assert.equal(pauseFor(1, 10 * PAUSE_MAX_MS), PAUSE_MAX_MS);
});

test('a pause stops only its own source: the alerts still answer', async () => {
  const calls = stubFetch({
    '/TripUpdates': { status: 429, body: '' },
    '/Alerts.pb': new Uint8Array(0),
  });
  await request(TRIPS);
  await assert.rejects(request(TRIPS), SourcePausedError);
  const alerts = await request(ALERTS);
  assert.equal(alerts.status, 200);
  assert.equal(pausedFor(ALERTS), 0);
  assert.equal(calls.length, 2);
});

test('Retry-After is kept: seconds, or a date read against the server Date', async () => {
  stubFetch({
    '/TripUpdates': { status: 429, body: '', headers: { 'Retry-After': '900' } },
  });
  await request(TRIPS);
  assert.equal(pausedFor(TRIPS), 900_000);

  assert.equal(retryAfterMs('120', null, 0), 120_000);
  // Our clock is 10 minutes late on the server's: its Date decides.
  const serverNow = Date.UTC(2026, 11, 8, 12, 10);
  assert.equal(
    retryAfterMs(
      new Date(serverNow + 300_000).toUTCString(),
      new Date(serverNow).toUTCString(),
      Date.UTC(2026, 11, 8, 12),
    ),
    300_000,
  );
  // Without a readable Date, against ours.
  assert.equal(
    retryAfterMs(
      new Date(Date.UTC(2026, 11, 8, 12, 5)).toUTCString(),
      'nope',
      Date.UTC(2026, 11, 8, 12),
    ),
    300_000,
  );
  assert.equal(retryAfterMs('soon', null, 0), null);
  assert.equal(retryAfterMs('', null, 0), null);
  assert.equal(retryAfterMs('-5', null, 0), null);
});

test('a short Retry-After never shortens the growing pause', async () => {
  stubFetch({ '/TripUpdates': { status: 503, body: '', headers: { 'Retry-After': '1' } } });
  await request(TRIPS);
  assert.equal(pausedFor(TRIPS), PAUSE_MIN_MS);
});

test('no answer pauses too; an answer lifts the pause and its count', async () => {
  let fail = true;
  const real = globalThis.fetch;
  globalThis.fetch = async () => {
    if (fail) throw new TypeError('fetch failed');
    return new Response(new Uint8Array([1]), { status: 200 });
  };
  try {
    await assert.rejects(request(TRIPS), /fetch failed/);
    assert.equal(pausedFor(TRIPS), PAUSE_MIN_MS);
    clock.advance(PAUSE_MIN_MS);
    fail = false;
    await request(TRIPS);
    assert.equal(pausedFor(TRIPS), 0);
    // The count starts again from one minute.
    fail = true;
    await assert.rejects(request(TRIPS));
    assert.equal(pausedFor(TRIPS), PAUSE_MIN_MS);
  } finally {
    globalThis.fetch = real;
  }
});

test('a 404 does not pause: it is not the server struggling', async () => {
  stubFetch({ '/TripUpdates': { status: 404, body: '' } });
  await request(TRIPS);
  assert.equal(pausedFor(TRIPS), 0);
});

test('the wall clock jumping neither lifts nor stretches a pause', async () => {
  stubFetch({ '/TripUpdates': { status: 503, body: '' } });
  await request(TRIPS);
  clock.wall += 24 * 3600_000;
  assert.equal(pausedFor(TRIPS), PAUSE_MIN_MS);
  clock.wall -= 48 * 3600_000;
  assert.equal(pausedFor(TRIPS), PAUSE_MIN_MS);
});

test('a paused feed tells the user when the next try is, and sends nothing', async () => {
  const calls = stubFetch({ '/TripUpdates': { status: 503, body: '<html>busy</html>' } });
  const config = normalizeConfig({ stops: '8331' });
  await assert.rejects(getTripUpdates(config, { fresh: true }), RealtimeApiError);
  await assert.rejects(getTripUpdates(config, { fresh: true }), (err) => {
    assert.ok(err instanceof RealtimeApiError);
    assert.match(err.userMessage.en, /next try in 1 min/);
    assert.match(err.userMessage.fr, /prochain essai dans 1 min/);
    return true;
  });
  assert.equal(calls.length, 1);
});

test('a body bigger than the bound is refused, announced or streamed', async () => {
  const announced = new Response('x', {
    headers: { 'Content-Length': String(MAX_BODY_BYTES + 1) },
  });
  await assert.rejects(readBody(announced), ResponseTooLargeError);

  let pulled = 0;
  const stream = new ReadableStream({
    pull(controller) {
      pulled += 1;
      controller.enqueue(new Uint8Array(1024));
      if (pulled > 10_000) controller.close();
    },
  });
  await assert.rejects(readBody(new Response(stream), 4096), ResponseTooLargeError);
  // Cut early: far from the 10,000 chunks offered.
  assert.ok(pulled < 20, `read ${pulled} chunks`);

  assert.equal(await readBodyText(new Response('héllo')), 'héllo');
  assert.equal((await readBody(new Response(null))).length, 0);
});

test('an oversized feed is refused, not decoded', async () => {
  stubFetch({ '/TripUpdates': new Uint8Array(MAX_BODY_BYTES + 10) });
  await assert.rejects(
    getTripUpdates(normalizeConfig({ stops: '8331' }), { fresh: true }),
    ResponseTooLargeError,
  );
});

// --- /data ---------------------------------------------------------------------

async function dataDir(t) {
  const dir = await mkdtemp(join(tmpdir(), 'halifax-pauses-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  setDataDir(dir);
  return dir;
}

// --- A feed gone (review r1, M1) -----------------------------------------------

/** A stub whose answer the test changes, without clearing the pauses. */
function switchable(first) {
  const state = { answer: first };
  const calls = stubFetch({ '/TripUpdates': () => state.answer });
  return { state, calls };
}

const MIN = 60_000;
const goneRead = (config, message = FEED_GONE_MESSAGE) =>
  assert.rejects(getTripUpdates(config, { fresh: true }), (err) => {
    assert.ok(err instanceof RealtimeApiError, String(err));
    assert.deepEqual(err.userMessage, message);
    return true;
  });

test('a feed gone 3 reads in a row is paused 5, 10, 30 then 60 min, said gone, lifted by a feed', async () => {
  assert.deepEqual(GONE_PAUSES_MS, [5 * MIN, 10 * MIN, 30 * MIN, 60 * MIN]);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 50].map(gonePauseFor), [
    0,
    0,
    5 * MIN,
    10 * MIN,
    30 * MIN,
    60 * MIN,
    60 * MIN,
    60 * MIN,
  ]);
  const config = normalizeConfig({ stops: '8331' });
  const { state, calls } = switchable({ status: 404, body: 'Not Found' });
  await goneRead(config);
  await goneRead(config);
  assert.equal(pausedFor(TRIPS), 0, 'two reads: no pause yet');
  await goneRead(config);
  assert.equal(pausedFor(TRIPS), 5 * MIN);
  // Paused: nothing sent, and the user still reads that the feed is gone.
  await goneRead(config);
  assert.equal(calls.length, 3);
  for (const minutes of [10, 30, 60, 60]) {
    clock.advance(pausedFor(TRIPS));
    await goneRead(config);
    assert.equal(pausedFor(TRIPS), minutes * MIN, `${minutes} min`);
  }
  assert.equal(calls.length, 7);
  // The feed back: the pause and the count are lifted.
  clock.advance(pausedFor(TRIPS));
  state.answer = encodeFeed({ timestamp: Math.floor(clock.wall / 1000), entities: [] });
  await getTripUpdates(config, { fresh: true });
  assert.equal(pausedFor(TRIPS), 0);
  state.answer = { status: 410, body: '' };
  await goneRead(config);
  await goneRead(config);
  assert.equal(pausedFor(TRIPS), 0, 'counted again from one');
});

test('403, a web page in octet-stream and a redirect loop count as gone too, in a row', async () => {
  const config = normalizeConfig({ stops: '8331' });
  const { state, calls } = switchable({ status: 403, body: 'Forbidden' });
  await goneRead(config, FEED_REFUSED_MESSAGE);
  state.answer = {
    status: 200,
    body: '<!DOCTYPE html><html>Dataset removed</html>',
    headers: { 'Content-Type': 'application/octet-stream' },
  };
  await goneRead(config);
  state.answer = { status: 401, body: '' };
  await goneRead(config, FEED_REFUSED_MESSAGE);
  assert.equal(pausedFor(TRIPS), 5 * MIN);
  // The pause says why: refused, the last reason.
  await goneRead(config, FEED_REFUSED_MESSAGE);
  assert.equal(calls.length, 3);

  // A redirect loop: MAX_REDIRECTS hops followed, then gone.
  clearPauses();
  state.answer = { status: 302, body: '', headers: { Location: '/TripUpdates/again.pb' } };
  await goneRead(config);
  assert.equal(calls.length, 3 + 1 + MAX_REDIRECTS);
  assert.ok(calls.slice(3).every((call) => call.url.startsWith('https://')));
  await assert.rejects(request(TRIPS), TooManyRedirectsError);
});

test('a redirect is followed: relative, and to another origin without the request headers', async () => {
  const seen = [];
  globalThis.fetch = async (url, options = {}) => {
    seen.push({ url: String(url), headers: options.headers, redirect: options.redirect });
    if (seen.length === 1) {
      return new Response(null, { status: 301, headers: { Location: '/moved/TripUpdates.pb' } });
    }
    if (seen.length === 2) {
      return new Response(null, {
        status: 307,
        headers: { Location: 'https://cdn.example.org/TripUpdates.pb' },
      });
    }
    return new Response(new Uint8Array([1, 2, 3]));
  };
  const response = await request(TRIPS, { headers: { Accept: 'x/y', 'X-Key': 'k' } });
  assert.equal(response.status, 200);
  assert.equal(seen[1].url, `${new URL(TRIPS).origin}/moved/TripUpdates.pb`);
  assert.equal(seen[1].headers['X-Key'], 'k');
  assert.equal(seen[2].url, 'https://cdn.example.org/TripUpdates.pb');
  assert.equal(seen[2].headers['X-Key'], undefined);
  assert.equal(seen[2].headers.Accept, 'x/y');
  assert.ok(seen.every((call) => call.redirect === 'manual'));
});

test('a gone pause survives a restart with its count: the next one keeps growing', async (t) => {
  const dir = await dataDir(t);
  await loadPauses();
  const config = normalizeConfig({ stops: '8331' });
  switchable({ status: 404, body: '' });
  for (let read = 0; read < 4; read += 1) {
    await goneRead(config);
    clock.advance(pausedFor(TRIPS));
  }
  // 4 reads: the second pause (10 min), now over; one more: 30 min.
  await goneRead(config);
  assert.equal(pausedFor(TRIPS), 30 * MIN);
  await stopPauses();
  const saved = JSON.parse(await readFile(join(dir, 'pauses.json'), 'utf8'));
  const entry = Object.values(saved.pauses)[0];
  assert.equal(entry.gone, 'gone');
  assert.equal(entry.goneReads, 5);

  await resetPauseStore();
  clock.mono = 5;
  await loadPauses();
  assert.equal(pausedFor(TRIPS), 30 * MIN);
  await goneRead(config);
  clock.advance(pausedFor(TRIPS));
  await goneRead(config);
  assert.equal(pausedFor(TRIPS), 60 * MIN);
});

test('a pause survives a restart, dated on the wall clock', async (t) => {
  const dir = await dataDir(t);
  await loadPauses();
  stubFetch({ '/TripUpdates': { status: 429, body: '', headers: { 'Retry-After': '600' } } });
  await request(TRIPS);
  await stopPauses();
  const saved = JSON.parse(await readFile(join(dir, 'pauses.json'), 'utf8'));
  const entry = Object.values(saved.pauses)[0];
  assert.equal(entry.until, clock.wall + 600_000);
  assert.equal(entry.failures, 1);

  // A restart 4 minutes later, on another monotonic origin.
  await resetPauseStore();
  clock.wall += 240_000;
  clock.mono = 5;
  await loadPauses();
  assert.equal(pausedFor(TRIPS), 360_000);
  // Not a secret, not a URL with a query: only the source path.
  assert.doesNotMatch(JSON.stringify(saved), /\?/);
});

test('a saved pause past its longest end, or malformed, is dropped', async (t) => {
  const dir = await dataDir(t);
  const key = new URL(TRIPS).origin + new URL(TRIPS).pathname;
  await writeFile(
    join(dir, 'pauses.json'),
    JSON.stringify({
      version: 1,
      pauses: {
        [key]: { until: clock.wall + PAUSE_MAX_MS + 60_000, failures: 2 },
        [`${key}x`]: { until: 'soon', failures: 1 },
        [`${key}y`]: { until: clock.wall + 60_000, failures: 0.5 },
        [`${key}z`]: { until: clock.wall - 1, failures: 1 },
      },
    }),
  );
  await loadPauses();
  assert.equal(pausedFor(TRIPS), 0);
  assert.equal(pausedFor(`${TRIPS}x`), 0);
});

test('/data unreadable, truncated, a folder or too big: no pause, no crash, read again later', async (t) => {
  const dir = await dataDir(t);
  // A truncated file is not ENOENT: a retry is scheduled, never a throw.
  await writeFile(join(dir, 'pauses.json'), '{"version":1,"pau');
  await loadPauses();
  assert.equal(pausedFor(TRIPS), 0);
  await stopPauses(10);
  await resetPauseStore();

  // A folder in its place (EISDIR).
  const other = await mkdtemp(join(tmpdir(), 'halifax-pauses-dir-'));
  t.after(() => rm(other, { recursive: true, force: true }));
  await mkdir(join(other, 'pauses.json'));
  setDataDir(other);
  await loadPauses();
  assert.equal(pausedFor(TRIPS), 0);
  await stopPauses(10);
  await resetPauseStore();

  // More than 64 KB.
  await writeFile(join(dir, 'pauses.json'), `{"pauses":{},"pad":"${'x'.repeat(70_000)}"}`);
  setDataDir(dir);
  await loadPauses();
  assert.equal(pausedFor(TRIPS), 0);
  await stopPauses(10);
});

test('a save that cannot be written is only logged; stop never waits without end', async (t) => {
  const dir = await dataDir(t);
  // The file is a folder: the rename fails.
  await mkdir(join(dir, 'pauses.json'));
  await loadPauses();
  stubFetch({ '/TripUpdates': { status: 503, body: '' } });
  await request(TRIPS);
  const started = performance.now();
  await stopPauses(200);
  assert.ok(performance.now() - started < 2_000);
  // The pause still holds in memory.
  assert.equal(pausedFor(TRIPS), PAUSE_MIN_MS);
});

test('the pauses are cleared between stubs (tests only)', () => {
  clearPauses();
  assert.equal(pausedFor(TRIPS), 0);
});

test('a body that breaks off pauses its source, growing, although its headers came', async () => {
  const realFetch = globalThis.fetch;
  let sent = 0;
  globalThis.fetch = async () => {
    sent += 1;
    // The headers come, then the body is cut (a reset, or the timeout).
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2]));
        controller.error(new DOMException('The operation was aborted', 'TimeoutError'));
      },
    });
    return new Response(body, { status: 200 });
  };
  try {
    await assert.rejects(readBody(await request(TRIPS)), /aborted/);
    assert.equal(pausedFor(TRIPS), PAUSE_MIN_MS);
    await assert.rejects(request(TRIPS), SourcePausedError);
    assert.equal(sent, 1);
    clock.advance(PAUSE_MIN_MS);
    await assert.rejects(readBody(await request(TRIPS)), /aborted/);
    assert.equal(pausedFor(TRIPS), 2 * PAUSE_MIN_MS, 'a second body cut in a row doubles');
    assert.equal(pausedFor(ALERTS), 0, 'the other path is not touched');
  } finally {
    globalThis.fetch = realFetch;
  }
  // A body read whole forgets the count.
  clock.advance(2 * PAUSE_MIN_MS);
  stubFetch({ '/TripUpdates': 'ok' });
  await readBody(await request(TRIPS));
  restoreFetch();
  globalThis.fetch = async () =>
    new Response(
      new ReadableStream({
        start(controller) {
          controller.error(new Error('reset'));
        },
      }),
    );
  try {
    await assert.rejects(readBody(await request(TRIPS)), /reset/);
    assert.equal(pausedFor(TRIPS), PAUSE_MIN_MS);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('an oversized body is not a failure of the source: no pause', async () => {
  stubFetch({ '/TripUpdates': new Uint8Array(32) });
  await assert.rejects(readBody(await request(TRIPS), 8), ResponseTooLargeError);
  assert.equal(pausedFor(TRIPS), 0);
});
