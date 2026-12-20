// -----------------------------------------------------------------------------
// The operator's real-time client: departures, the shared feed cache, the
// stop table mapping, the refusals.
// -----------------------------------------------------------------------------

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig } from '../src/config.js';
import {
  clearRealtimeCache,
  departuresFromFeed,
  fetchDepartures,
  getTripUpdates,
  realtimeErrorFor,
  RealtimeApiError,
  redact,
  setPolledStops,
  STALE_FEED_MAX_MS,
  FEED_REBUILD_MS,
  FEED_GONE_MESSAGE,
  routeOfHeadsign,
} from '../src/api/realtime.js';
import { GtfsRealtimeDecodeError } from '../src/api/gtfsRealtime.js';
import { NETWORK } from '../src/network.js';
import { encodeFeed } from './helpers/gtfsRealtimeEncoder.js';
import { restoreFetch, stubFetch } from './helpers/stubFetch.js';

const NOW_MS = 1_760_100_000_000;
const NOW = NOW_MS / 1000;
const FEED = new URL(NETWORK.realtime.tripUpdatesUrl).pathname;

// 8331 is Spring Garden Rd Before Queen St, served by the 29 and the 2; 6108 is
// Barrington St At Scotia Square Bay 4, served by the 3. No key: the feeds
// are open.
const config = normalizeConfig({ stops: '8331, 8331@2, 6108' });

function feed() {
  return encodeFeed({
    timestamp: NOW,
    entities: [
      {
        tripUpdate: {
          trip: { tripId: 'late', routeId: '29' },
          stopTimeUpdates: [{ stopId: '8331', departure: { time: NOW + 600, delay: 400 } }],
        },
      },
      {
        tripUpdate: {
          trip: { tripId: 'soon', routeId: '2' },
          stopTimeUpdates: [
            { stopId: '8331', arrival: { time: NOW + 125 } },
            { stopId: '99999', arrival: { time: NOW + 300 } },
          ],
        },
      },
      {
        tripUpdate: {
          trip: { tripId: 'nine', routeId: '3' },
          stopTimeUpdates: [{ stopId: '6108', arrival: { time: NOW + 60 } }],
        },
      },
      {
        tripUpdate: {
          trip: { tripId: 'cancelled', routeId: '29', scheduleRelationship: 3 },
          stopTimeUpdates: [{ stopId: '8331', arrival: { time: NOW + 200 } }],
        },
      },
      {
        tripUpdate: {
          trip: { tripId: 'skips', routeId: '29' },
          stopTimeUpdates: [
            { stopId: '8331', scheduleRelationship: 1, arrival: { time: NOW + 90 } },
          ],
        },
      },
      {
        tripUpdate: {
          trip: { tripId: 'gone', routeId: '29' },
          stopTimeUpdates: [{ stopId: '8331', arrival: { time: NOW - 120 } }],
        },
      },
    ],
  });
}

beforeEach(() => clearRealtimeCache());
afterEach(() => restoreFetch());

test('departures are mapped from stop codes, named, sorted and filtered', async () => {
  stubFetch({ [FEED]: feed() });
  const [stop, stopRoute411, other] = config.watched.stops;

  const board = await fetchDepartures(config, stop, { now: NOW_MS, mono: NOW_MS });
  assert.deepEqual(
    board.map((departure) => [departure.tripId, departure.route, departure.minutes]),
    [
      ['soon', '2', 2],
      ['late', '29', 10],
    ],
  );
  assert.equal(board[1].delaySeconds, 400);
  assert.equal(board[0].realtime, true);

  // The route filter keeps the 2 and drops the 29 calling at the same stop.
  const filtered = await fetchDepartures(config, stopRoute411, { now: NOW_MS, mono: NOW_MS });
  assert.deepEqual(
    filtered.map((departure) => departure.tripId),
    ['soon'],
  );

  // Another stop, another route.
  const nine = await fetchDepartures(config, other, { now: NOW_MS, mono: NOW_MS });
  assert.deepEqual(
    nine.map((departure) => [departure.route, departure.minutes]),
    [['3', 1]],
  );
});

test('one read of the open feed serves every stop', async () => {
  const calls = stubFetch({ [FEED]: feed() });
  for (const stop of config.watched.stops) {
    await fetchDepartures(config, stop, { now: NOW_MS, mono: NOW_MS });
  }
  await fetchDepartures(config, config.watched.stops[0], {
    now: NOW_MS + 30_000,
    mono: NOW_MS + 30_000,
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, NETWORK.realtime.tripUpdatesUrl);
  assert.match(calls[0].headers['User-Agent'], /^gladys-halifax-transit\//);

  // A new interval reads again; so does a forced fresh read.
  await fetchDepartures(config, config.watched.stops[0], {
    now: NOW_MS + 60_000,
    mono: NOW_MS + 60_000,
  });
  await getTripUpdates(config, { now: NOW_MS + 61_000, mono: NOW_MS + 61_000, fresh: true });
  assert.equal(calls.length, 3);
});

test('a stop the configuration does not list (a suggestion) is decoded too', async () => {
  stubFetch({ [FEED]: feed() });
  const typedNothing = normalizeConfig();
  const suggested = { id: '8331', routes: [], name: null };
  setPolledStops([suggested]);
  const board = await fetchDepartures(typedNothing, suggested, { now: NOW_MS, mono: NOW_MS });
  assert.equal(board.length, 2);
});

test('a departure just past its time stays on the board for a few seconds', () => {
  const board = departuresFromFeed(
    {
      stopTimes: [
        {
          stopId: '8331',
          routeId: '29',
          tripScheduleRelationship: 0,
          scheduleRelationship: 0,
          arrival: { time: NOW - 20 },
        },
      ],
    },
    { id: '8331', routes: [] },
    NOW,
  );
  assert.equal(board[0].minutes, 0);
});

test('a feed served cut short or empty: the last good read stands in a while', async () => {
  const whole = feed();
  let served = whole;
  stubFetch({ [FEED]: () => served });
  const [stop] = config.watched.stops;
  assert.equal((await fetchDepartures(config, stop, { now: NOW_MS, mono: NOW_MS })).length, 2);

  // The portal serves the file cut short, then empty, while rewriting it.
  served = { status: 200, body: whole.subarray(0, 40) };
  assert.equal(
    (await fetchDepartures(config, stop, { now: NOW_MS + 60_000, mono: NOW_MS + 60_000 })).length,
    2,
  );
  served = new Uint8Array(0);
  assert.equal(
    (await fetchDepartures(config, stop, { now: NOW_MS + 120_000, mono: NOW_MS + 120_000 })).length,
    2,
  );

  // Too old to stand in: the failure shows.
  await assert.rejects(
    fetchDepartures(config, stop, {
      now: NOW_MS + STALE_FEED_MAX_MS + 1000,
      mono: NOW_MS + STALE_FEED_MAX_MS + 1000,
    }),
    GtfsRealtimeDecodeError,
  );
  // Without a good read before, it shows at once.
  clearRealtimeCache();
  await assert.rejects(
    fetchDepartures(config, stop, { now: NOW_MS, mono: NOW_MS }),
    GtfsRealtimeDecodeError,
  );
});

test('a trip Transitous has not listed gets the only direction of its route', () => {
  const board = departuresFromFeed(
    {
      stopTimes: [
        {
          stopId: '6108',
          routeId: '001',
          tripId: 'unlisted',
          tripScheduleRelationship: 0,
          scheduleRelationship: 0,
          arrival: { time: NOW + 120 },
        },
      ],
    },
    { id: '6108', routes: [] },
    NOW,
  );
  // Nothing described yet: no direction rather than a wrong one.
  assert.equal(board[0].headsign, '');
});

test('an open feed failing is not about a key', async () => {
  stubFetch({ [FEED]: { status: 403, body: 'Forbidden: key' } });
  await assert.rejects(
    fetchDepartures(config, config.watched.stops[0], { now: NOW_MS, mono: NOW_MS }),
    (err) => {
      assert.equal(err.status, 403);
      assert.equal(err.userMessage, undefined);
      return true;
    },
  );
  assert.equal(realtimeErrorFor(503, 'Service Unavailable', 'x').userMessage, undefined);
});

test('a network error is reported, and a key would be redacted', async () => {
  globalThis.fetch = async (url, options) => {
    throw new Error(`connect ECONNREFUSED ${url} ${JSON.stringify(options.headers)}`);
  };
  await assert.rejects(
    fetchDepartures(config, config.watched.stops[0], { now: NOW_MS, mono: NOW_MS }),
    (err) => err instanceof RealtimeApiError && /unreachable/.test(err.message),
  );
  assert.equal(redact('a k3y b k3y', 'k3y'), 'a *** b ***');
  assert.equal(redact('text', ''), 'text');
});

test('a trip on a detour, listed twice, is one departure with its route', async () => {
  stubFetch({
    [FEED]: encodeFeed({
      timestamp: NOW,
      entities: [
        {
          // The detour first: named by the trip it modifies, without a route.
          tripUpdate: {
            trip: { affectedTripId: 'T9' },
            stopTimeUpdates: [{ stopId: '8331', arrival: { time: NOW + 300 } }],
          },
        },
        {
          tripUpdate: {
            trip: { tripId: 'T9', routeId: '29' },
            stopTimeUpdates: [{ stopId: '8331', arrival: { time: NOW + 300 } }],
          },
        },
      ],
    }),
  });
  const board = await fetchDepartures(config, config.watched.stops[0], {
    now: NOW_MS,
    mono: NOW_MS,
  });
  assert.deepEqual(
    board.map((departure) => [departure.tripId, departure.route]),
    [['T9', '29']],
  );
});

test('a wall clock set back an hour neither keeps the feed fresh nor reads it early', async () => {
  const calls = stubFetch({ [FEED]: feed() });
  const stop = config.watched.stops[0];
  await fetchDepartures(config, stop, { now: NOW_MS, mono: 1_000 });
  // An hour back on the wall clock, a minute later on the monotonic one: read.
  await fetchDepartures(config, stop, { now: NOW_MS - 3_600_000, mono: 61_000 });
  assert.equal(calls.length, 2);
  // An hour forward on the wall clock, 10 s later: not read again.
  await fetchDepartures(config, stop, { now: NOW_MS + 3_600_000, mono: 71_000 });
  assert.equal(calls.length, 2);
});

test('the feed is never read again under 30 s, the minimum interval included', async () => {
  const fast = normalizeConfig({ stops: '8331', departures_poll_frequency: 30 });
  const calls = stubFetch({ [FEED]: feed() });
  await getTripUpdates(fast, { now: NOW_MS, mono: 0 });
  // 28 s later: within the tick tolerance of a 30 s interval, but the operator
  // has not rebuilt its feed yet.
  await getTripUpdates(fast, { now: NOW_MS + 28_000, mono: 28_000 });
  assert.equal(calls.length, 1);
  assert.equal(FEED_REBUILD_MS, 30_000);
  await getTripUpdates(fast, { now: NOW_MS + 30_000, mono: 30_000 });
  assert.equal(calls.length, 2);
});

// --- Halifax: the feed as it comes (2026-12-20) --------------------------------

test('a Halifax twin with an empty trip descriptor is one departure, route and headsign read', async () => {
  const properties = (tripId, tripHeadsign) => ({ tripId, tripHeadsign, startDate: '20261219' });
  stubFetch({
    [FEED]: encodeFeed({
      timestamp: NOW,
      entities: [
        {
          // The twin first: no trip_id nor route_id, the trip named in its
          // trip_properties only.
          tripUpdate: {
            trip: { tripId: '', routeId: '' },
            tripProperties: properties('4700326', '8 SACKVILLE TERMINAL'),
            stopTimeUpdates: [{ stopId: '8331', departure: { time: NOW + 300 } }],
          },
        },
        {
          tripUpdate: {
            trip: { tripId: '4700326', routeId: '8', startDate: '20261219' },
            tripProperties: properties('4700326', '8 SACKVILLE TERMINAL'),
            stopTimeUpdates: [{ stopId: '8331', departure: { time: NOW + 300 } }],
          },
        },
        {
          // A trip added, and the same trip again as DUPLICATED (6).
          tripUpdate: {
            trip: { tripId: '4702928_1', routeId: '3', scheduleRelationship: 1 },
            tripProperties: properties('4702928', '3 LACEWOOD TERMINAL VIA MUMFORD TERMINAL'),
            stopTimeUpdates: [{ stopId: '8331', departure: { time: NOW + 420 } }],
          },
        },
        {
          tripUpdate: {
            trip: { tripId: '4702928_1', routeId: '3', scheduleRelationship: 6 },
            tripProperties: properties('4702928', '3 LACEWOOD TERMINAL VIA MUMFORD TERMINAL'),
            stopTimeUpdates: [{ stopId: '8331', departure: { time: NOW + 420 } }],
          },
        },
        {
          // A twin alone: its route is the first word of its headsign.
          tripUpdate: {
            trip: {},
            tripProperties: properties('4690854', '10C WESTPHAL VIA MICMAC'),
            stopTimeUpdates: [{ stopId: '8331', departure: { time: NOW + 600 } }],
          },
          tripLast: true,
        },
        {
          // Cancelled trips without stops (route_id "ecs"): nothing to show.
          tripUpdate: { trip: { tripId: '4702681', routeId: 'ecs', scheduleRelationship: 3 } },
        },
      ],
    }),
  });
  const board = await fetchDepartures(config, config.watched.stops[0], {
    now: NOW_MS,
    mono: NOW_MS,
  });
  assert.deepEqual(
    board.map((departure) => [departure.tripId, departure.route, departure.headsign]),
    [
      ['4700326', '8', 'Sackville Terminal'],
      ['4702928_1', '3', 'Lacewood Terminal via Mumford Terminal'],
      ['4690854', '10C', 'Westphal via Micmac'],
    ],
  );
});

test('the route of a headsign is a route of the table, or none', () => {
  assert.equal(routeOfHeadsign('10C WESTPHAL VIA MICMAC'), '10C');
  assert.equal(routeOfHeadsign('320 DOWNTOWN HFX VIA BRIDGE TERM'), '320');
  assert.equal(routeOfHeadsign('Portland Hills'), null);
  assert.equal(routeOfHeadsign('999 NOWHERE'), null);
  assert.equal(routeOfHeadsign(''), null);
  assert.equal(routeOfHeadsign(undefined), null);
  assert.equal(routeOfHeadsign(`${'1'.repeat(100_000)} X`), null);
});

test('a withdrawn feed (404, 410, a web page) says so, never an empty board', async () => {
  for (const answer of [
    { status: 404, body: '<html>Not found</html>', headers: { 'Content-Type': 'text/html' } },
    { status: 410, body: '' },
    {
      status: 200,
      body: '<!DOCTYPE html><html><body>Open Data Hub</body></html>',
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    },
  ]) {
    clearRealtimeCache();
    stubFetch({ [FEED]: answer });
    await assert.rejects(
      fetchDepartures(config, config.watched.stops[0], { now: NOW_MS, mono: NOW_MS }),
      (err) => {
        assert.ok(err instanceof RealtimeApiError, String(err));
        assert.deepEqual(err.userMessage, FEED_GONE_MESSAGE);
        return true;
      },
      `HTTP ${answer.status}`,
    );
  }
  // A web page without its Content-Type is no feed either.
  clearRealtimeCache();
  stubFetch({ [FEED]: { status: 200, body: '<!DOCTYPE html><html></html>' } });
  await assert.rejects(
    fetchDepartures(config, config.watched.stops[0], { now: NOW_MS, mono: NOW_MS }),
    GtfsRealtimeDecodeError,
  );
  assert.match(FEED_GONE_MESSAGE.en, /data-hrm\.hub\.arcgis\.com/);
  assert.match(FEED_GONE_MESSAGE.fr, /retiré ou déplacé/);
});
