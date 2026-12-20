// -----------------------------------------------------------------------------
// Transitous client: departures of a stop code, route labels, descriptions.
// -----------------------------------------------------------------------------

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearTransitousCache,
  describeStop,
  formatRoutes,
  gtfsId,
  knownStop,
  scheduledDepartures,
  stopTimes,
  tidyHeadsign,
  TransitousError,
} from '../src/api/transitous.js';
import { distanceMeters } from '../src/api/stops.js';
import { stopTimesPayload } from './helpers/fixtures.js';
import { NETWORK } from '../src/network.js';
import { restoreFetch, stubFetch } from './helpers/stubFetch.js';

const HOME = { lat: 44.637, lon: -63.5905 };
const NOW = Date.UTC(2026, 9, 11, 16, 0, 0);

beforeEach(() => clearTransitousCache());
afterEach(() => restoreFetch());

test('Transitous ids give back the GTFS ids', () => {
  assert.equal(gtfsId('ca-Halifax-Transit_6087'), '6087');
  assert.equal(gtfsId('20261011_08:32_ca-Halifax-Transit_76051039'), '76051039');
  assert.equal(gtfsId(undefined), '');
});

test('a stop code is asked by its GTFS id, with a User-Agent', async () => {
  const calls = stubFetch({ '/v5/stoptimes': stopTimesPayload(NOW, [{ minutes: 3 }]) });
  await stopTimes('8331');
  assert.match(calls[0].url, /stopId=ca-Halifax-Transit_8331&n=10/);
  assert.match(calls[0].headers['User-Agent'], /^gladys-halifax-transit\/.*github\.com/);
  // A platform is asked for itself.
  await stopTimes('6087');
  assert.match(calls[1].url, /stopId=ca-Halifax-Transit_6087&n=10/);
  await assert.rejects(stopTimes('00000'), TransitousError);
});

test('the departures: route labels from the table, other bays and termini dropped', async () => {
  stubFetch({
    '/v5/stoptimes': stopTimesPayload(NOW, [
      { minutes: 3 },
      {
        minutes: 7,
        routeId: '2',
        shortName: '2',
        headsign: 'Downtown | Macewan',
        delayMinutes: 2,
      },
      // Transitous may answer for a group of stops: the other side of the
      // street is another sign.
      { minutes: 8, stopId: '5833' },
      { minutes: 9, cancelled: true },
      { minutes: 10, pickupType: 'NOT_ALLOWED' },
      // A route the table does not know: the short name, without its zeros.
      {
        minutes: 11,
        routeId: 'new',
        shortName: '0R5',
        headsign: 'Mount Royal U',
        realTime: true,
      },
    ]),
  });
  const departures = await stopTimes('8331');
  assert.deepEqual(
    departures.map(({ route, headsign, delaySeconds, realtime }) => [
      route,
      headsign,
      delaySeconds,
      realtime,
    ]),
    [
      ['29', 'Downtown', 0, false],
      ['2', 'Downtown | Macewan', 120, false],
      ['R5', 'Mount Royal U', 0, true],
    ],
  );
});

test('headsigns lose the route they repeat', () => {
  assert.equal(tidyHeadsign('3 Main/To Marine Dr Station', '3'), 'Main/To Marine Dr Station');
  assert.equal(tidyHeadsign('Canada Line To YVR-Airport', 'Canada Line'), 'YVR-Airport');
  assert.equal(tidyHeadsign('Mount Royal U', '29'), 'Mount Royal U');
  assert.equal(tidyHeadsign('29', '29'), '29');
  assert.equal(tidyHeadsign('Hospital ~ Hôpital', '45'), 'Hospital / Hôpital');
  assert.equal(tidyHeadsign('East - 114 Queens Quay East towards Carlaw', '114'), 'Carlaw');
  // ETS repeats the route: "9 Southgate". Capitals stay (no title casing).
  assert.equal(tidyHeadsign('9 Southgate', '9'), 'Southgate');
  assert.equal(tidyHeadsign('360 Lewis Farms Super Express', '360'), 'Lewis Farms Super Express');
  // Halifax headsigns (2026-12-20), in capitals, the route first.
  assert.equal(
    tidyHeadsign('1 SPRING GARDEN TO MUMFORD TERM', '1'),
    'Spring Garden to Mumford Terminal',
  );
  assert.equal(
    tidyHeadsign('320 DOWNTOWN HFX VIA BRIDGE TERM', '320'),
    'Downtown Halifax via Bridge Terminal',
  );
  assert.equal(tidyHeadsign('10C WESTPHAL VIA MICMAC', '10C'), 'Westphal via Micmac');
  assert.equal(tidyHeadsign('10B MICMAC TERMINAL', '10B'), 'Micmac Terminal');
  assert.equal(tidyHeadsign('Portland Hills', '72'), 'Portland Hills');
  assert.equal(tidyHeadsign('Downtown', '29'), 'Downtown');
});

test('scheduled departures have the shape of the real-time board', async () => {
  stubFetch({
    '/v5/stoptimes': stopTimesPayload(NOW, [
      { minutes: -5 },
      { minutes: 4, routeId: '2', shortName: '2', headsign: 'Downtown | Macewan' },
      { minutes: 2 },
    ]),
  });
  const board = await scheduledDepartures({ id: '8331', routes: [] }, { now: NOW });
  assert.deepEqual(
    board.map(({ route, minutes, realtime, headsign }) => [route, minutes, realtime, headsign]),
    [
      ['29', 2, false, 'Downtown'],
      ['2', 4, false, 'Downtown | Macewan'],
    ],
  );
  const filtered = await scheduledDepartures({ id: '8331', routes: ['2'] }, { now: NOW });
  assert.deepEqual(
    filtered.map((departure) => departure.route),
    ['2'],
  );
});

test('a stop description is cached for a day, and survives a failed refresh', async () => {
  const calls = stubFetch({
    '/v5/stoptimes': stopTimesPayload(NOW, [
      { minutes: 1, routeId: '2', shortName: '2', headsign: 'Downtown | Macewan' },
      { minutes: 2 },
      { minutes: 3 },
    ]),
  });
  const description = await describeStop('8331', { mono: 1000 });
  assert.equal(formatRoutes(description), '2 → Downtown | Macewan, 29 → Downtown');
  assert.equal(description.name, 'Spring Garden Rd Before Queen St');
  // The trips seen at the stop name the route of a bare real-time prediction.
  assert.deepEqual(description.trips.get('T0'), { route: '2', headsign: 'Downtown | Macewan' });
  await describeStop('8331', { mono: 1000 + 3_600_000 });
  assert.equal(calls.length, 1);
  assert.equal(knownStop('8331'), description);

  restoreFetch();
  stubFetch({ '/v5/stoptimes': { status: 503, body: 'down' } });
  const stale = await describeStop('8331', { mono: 1000 + 2 * 86_400_000 });
  assert.equal(stale, description);
  assert.equal(await describeStop('00000', { mono: 1000 }), null);
});

test('a route serving both directions lists both', async () => {
  stubFetch({
    '/v5/stoptimes': stopTimesPayload(NOW, [
      { minutes: 1, headsign: 'West' },
      { minutes: 2, headsign: 'East' },
      { minutes: 3, headsign: 'West' },
    ]),
  });
  assert.equal(formatRoutes(await describeStop('8331', { mono: 1000 })), '29 → West/East');
});

test('distances', () => {
  assert.equal(distanceMeters(HOME, HOME), 0);
  const oneKmNorth = { lat: HOME.lat + 1 / 111.2, lon: HOME.lon };
  assert.ok(Math.abs(distanceMeters(HOME, oneKmNorth) - 1000) < 5);
});

test('the Halifax headsign hook only spells out the short words', () => {
  assert.equal(typeof NETWORK.tidyHeadsign, 'function');
  assert.equal(NETWORK.tidyHeadsign('Woodside Ferry Term'), 'Woodside Ferry Terminal');
  assert.equal(NETWORK.tidyHeadsign('Dart Crossing'), 'Dartmouth Crossing');
  assert.equal(NETWORK.tidyHeadsign('Terminal Rd'), 'Terminal Rd');
  assert.equal(NETWORK.tidyHeadsign('Main/To Marine'), 'Main/To Marine');
  assert.equal(tidyHeadsign('W Mall', ''), 'W Mall');
  assert.equal(tidyHeadsign('', '10'), '');
});

test('a hostile headsign is cut and read in linear time', () => {
  const hostile = `a${' '.repeat(80_000)}b`;
  const started = performance.now();
  const value = tidyHeadsign(hostile, '10');
  assert.ok(performance.now() - started < 300, 'quadratic regex');
  assert.ok(value.length <= 200);
  assert.equal(tidyHeadsign(`x${' '.repeat(1000)}~ y`, '').length <= 200, true);
});

test('the stop description ages on the monotonic clock, never on the wall clock', async (t) => {
  const calls = stubFetch({ '/v5/stoptimes': stopTimesPayload(NOW, [{ minutes: 1 }]) });
  await describeStop('8331', { mono: 5_000_000 });
  // A wall clock jumping a day ahead ages nothing.
  t.mock.method(Date, 'now', () => NOW + 86_400_000 * 3);
  await describeStop('8331', { mono: 5_000_000 + 1000 });
  assert.equal(calls.length, 1);
  // A time before the recorded one is stale, never fresh.
  await describeStop('8331', { mono: 4_000_000 });
  assert.equal(calls.length, 2);
  await describeStop('8331', { mono: 4_000_000 + 2000 });
  assert.equal(calls.length, 2);
});
