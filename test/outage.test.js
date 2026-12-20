// -----------------------------------------------------------------------------
// What the devices show when the feeds go wrong: an alerts feed that cannot be
// told from "no alert" (empty, no header, stale) is never "Normal", and a
// source that keeps failing leaves "Unknown" / 999 on screen, not the last
// values (review r1, I1 and I2).
// -----------------------------------------------------------------------------

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from './helpers/fakeGladys.js';
import { restoreFetch, stubFetch } from './helpers/stubFetch.js';
import { alertsFeed, lineAlert } from './helpers/fixtures.js';
import { encodeFeed } from './helpers/gtfsRealtimeEncoder.js';
import { normalizeConfig } from '../src/config.js';
import { pollDevice } from '../src/devices/index.js';
import { clearPollSchedule } from '../src/devices/pollSchedule.js';
import { clearStateCache } from '../src/devices/stateCache.js';
import { clearReadings } from '../src/devices/readings.js';
import {
  clearOutages,
  OUTAGE_AFTER_FAILURES,
  OUTAGE_AFTER_MS,
  recordReadFailure,
  recordReadSuccess,
  setOutageListener,
} from '../src/devices/outage.js';
import { NO_DATA_SUMMARY, NO_DEPARTURE_MINUTES } from '../src/devices/stop.js';
import { clearSceneMemory } from '../src/scenes/triggers.js';
import { clearRealtimeCache, RealtimeApiError, STALE_FEED_SECONDS } from '../src/api/realtime.js';
import { GtfsRealtimeDecodeError } from '../src/api/gtfsRealtime.js';
import { clearPauses } from '../src/api/http.js';
import { clearLineStatusMemory, fetchLineStatus, LINE_STATUS } from '../src/api/lines.js';
import { describeStatus } from '../src/status.js';
import { NETWORK } from '../src/network.js';

const TRIPS = new URL(NETWORK.realtime.tripUpdatesUrl).pathname;
const ALERTS = new URL(NETWORK.realtime.alertsUrl).pathname;
const LINES_ID = 'transit-lines:network';
const STOP_ID = 'transit-stop:8331';

const config = normalizeConfig({ stops: '8331', language: 'fr', max_departures: 2 });

function createdGladys() {
  const gladys = createFakeGladys();
  gladys.devices = [
    { external_id: LINES_ID, name: 'Halifax – Ferries', params: [] },
    {
      external_id: STOP_ID,
      name: 'Bus stop',
      params: [
        { name: 'stop_code', value: '8331' },
        { name: 'routes', value: '' },
      ],
    },
  ];
  return gladys;
}

const lastText = (gladys, feature) =>
  gladys.published.filter((entry) => entry.featureExternalId === feature).at(-1)?.text;
const lastState = (gladys, feature) =>
  gladys.published.filter((entry) => entry.featureExternalId === feature).at(-1)?.state;

/** Poll a device as if its interval had elapsed. */
async function poll(gladys, externalId) {
  clearPollSchedule();
  return pollDevice(gladys, { external_id: externalId }, config).then(
    () => 'ok',
    (err) => err,
  );
}

beforeEach(() => {
  clearPollSchedule();
  clearStateCache();
  clearReadings();
  clearSceneMemory();
  clearRealtimeCache();
  clearLineStatusMemory();
  clearOutages();
  setOutageListener(null);
});
afterEach(() => {
  restoreFetch();
  setOutageListener(null);
});

// --- I1: an alerts feed that says nothing is not "Normal" ---------------------

test('an empty alerts body is refused, never read as "no alert"', async () => {
  stubFetch({ [ALERTS]: new Uint8Array(0) });
  await assert.rejects(fetchLineStatus(config), (err) => {
    assert.ok(err instanceof GtfsRealtimeDecodeError);
    assert.match(err.message, /empty/);
    return true;
  });
});

test('an alerts feed without a header timestamp is refused', async () => {
  stubFetch({ [ALERTS]: alertsFeed([], 0) });
  await assert.rejects(fetchLineStatus(config), /header timestamp/);
});

test('a header alone (the real empty feed) is "every line normal"', async () => {
  stubFetch({ [ALERTS]: alertsFeed([]) });
  const status = await fetchLineStatus(config);
  assert.ok(status.lines.every((line) => line.status === LINE_STATUS.NORMAL));
});

test('an alerts feed older than 10 minutes makes every line unknown, with the cause', async () => {
  const nowMs = Date.UTC(2026, 11, 8, 12);
  const nowSeconds = nowMs / 1000;
  // Literal ages (review r1, M7): 11 minutes is stale, 9 minutes is not.
  assert.equal(STALE_FEED_SECONDS, 10 * 60);
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('alderney')], nowSeconds - 11 * 60) });
  const stale = await fetchLineStatus({ ...config, language: 'fr' }, { now: nowMs });
  assert.ok(stale.lines.every((line) => line.status === LINE_STATUS.UNKNOWN));
  assert.ok(
    stale.lines.every((line) => /n’est plus mis à jour depuis 11 min/.test(line.message)),
    stale.lines[0].message,
  );

  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('alderney')], nowSeconds - 9 * 60) });
  const fresh = await fetchLineStatus(config, { now: nowMs });
  assert.equal(fresh.lines.find((line) => line.id === 'alderney').status, LINE_STATUS.DISRUPTED);
});

test('an untrusted alerts header 3 reads in a row fails the read (review r1, M4)', async () => {
  const nowMs = Date.UTC(2026, 11, 8, 12);
  const nowSeconds = nowMs / 1000;
  stubFetch({ [ALERTS]: alertsFeed([], nowSeconds - 11 * 60) });
  for (let read = 1; read <= 2; read += 1) {
    const status = await fetchLineStatus(config, { now: nowMs });
    assert.ok(status.lines.every((line) => line.status === LINE_STATUS.UNKNOWN));
    assert.match(status.lines[0].message, /n’est plus mis à jour depuis 11 min/);
  }
  await assert.rejects(fetchLineStatus(config, { now: nowMs }), (err) => {
    assert.ok(err instanceof RealtimeApiError);
    assert.match(err.userMessage.en, /not been updated for 11 min/);
    return true;
  });
  // A trusted header resets the count; an hour ahead counts too.
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([], nowSeconds) });
  await fetchLineStatus(config, { now: nowMs });
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([], nowSeconds + 3600) });
  for (let read = 1; read <= 2; read += 1) {
    const status = await fetchLineStatus(config, { now: nowMs });
    assert.match(status.lines[0].message, /daté de 60 min dans le futur/);
  }
  await assert.rejects(fetchLineStatus(config, { now: nowMs }), RealtimeApiError);
});

test('an alerts header dated far in the future is not believed either', async () => {
  const nowMs = Date.UTC(2026, 11, 8, 12);
  const nowSeconds = nowMs / 1000;
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('alderney')], nowSeconds + 365 * 86_400) });
  const future = await fetchLineStatus(config, { now: nowMs });
  assert.ok(future.lines.every((line) => line.status === LINE_STATUS.UNKNOWN));

  // A small skew of the clocks is tolerated.
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('alderney')], nowSeconds + 60) });
  const skewed = await fetchLineStatus(config, { now: nowMs });
  assert.equal(skewed.lines.find((line) => line.id === 'alderney').status, LINE_STATUS.DISRUPTED);
});

test('disrupted, then an empty body: no "Normal" published, no "restored" scene', async () => {
  const gladys = createdGladys();
  const blue = `${LINES_ID}:line_alderney_status`;
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('alderney')]) });
  assert.equal(await poll(gladys, LINES_ID), 'ok');
  assert.equal(lastText(gladys, blue), 'Perturbé');

  restoreFetch();
  stubFetch({ [ALERTS]: new Uint8Array(0) });
  assert.ok((await poll(gladys, LINES_ID)) instanceof GtfsRealtimeDecodeError);
  assert.equal(lastText(gladys, blue), 'Perturbé');
  assert.deepEqual(gladys.sceneEvents, []);
});

test('disrupted, then a stale feed: "Inconnu" published, no "restored" scene after it', async () => {
  const gladys = createdGladys();
  const blue = `${LINES_ID}:line_alderney_status`;
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('alderney')]) });
  await poll(gladys, LINES_ID);

  const twoDaysAgo = Math.floor(Date.now() / 1000) - 2 * 86_400;
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([], twoDaysAgo) });
  assert.equal(await poll(gladys, LINES_ID), 'ok');
  assert.equal(lastText(gladys, blue), 'Inconnu');

  // Back to a fresh feed without the alert: the hole hides when it ended.
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([]) });
  await poll(gladys, LINES_ID);
  assert.equal(lastText(gladys, blue), 'Normal');
  assert.deepEqual(gladys.sceneEvents, []);
});

// --- I2: a source that keeps failing -------------------------------------------

test('an outage starts at the third failure in a row, or 5 minutes after the first', () => {
  assert.equal(OUTAGE_AFTER_FAILURES, 3);
  assert.deepEqual(recordReadFailure('a', null, 0), { entered: false, inOutage: false });
  assert.deepEqual(recordReadFailure('a', null, 1), { entered: false, inOutage: false });
  assert.deepEqual(recordReadFailure('a', null, 2), { entered: true, inOutage: true });
  assert.deepEqual(recordReadFailure('a', null, 3), { entered: false, inOutage: true });

  recordReadFailure('b', null, 0);
  assert.equal(recordReadFailure('b', null, OUTAGE_AFTER_MS - 1).entered, false);
  recordReadSuccess('b');
  recordReadFailure('b', null, OUTAGE_AFTER_MS);
  // A success in between starts the count again.
  assert.equal(recordReadFailure('b', null, OUTAGE_AFTER_MS + 1).inOutage, false);

  recordReadFailure('c', null, 0);
  assert.equal(recordReadFailure('c', null, OUTAGE_AFTER_MS).entered, true);
});

test('a stop whose feed keeps failing shows 999, no route and "no data", then recovers', async () => {
  const gladys = createdGladys();
  let reports = 0;
  setOutageListener(() => {
    reports += 1;
  });
  const now = Math.floor(Date.now() / 1000);
  const trips = encodeFeed({
    timestamp: now,
    entities: [
      {
        tripUpdate: {
          trip: { tripId: 'T1', routeId: '29' },
          stopTimeUpdates: [{ stopId: '8331', departure: { time: now + 125 } }],
        },
      },
    ],
  });
  stubFetch({ [TRIPS]: trips });
  assert.equal(await poll(gladys, STOP_ID), 'ok');
  assert.equal(lastState(gladys, `${STOP_ID}:departure_1`), 2);
  assert.equal(lastText(gladys, `${STOP_ID}:departure_1_route`), '29');

  restoreFetch();
  const calls = stubFetch({ [TRIPS]: { status: 503, body: 'down' } });
  clearRealtimeCache();
  // Two failures: the last values stand (one timeout must not blank a board).
  await poll(gladys, STOP_ID);
  await poll(gladys, STOP_ID);
  assert.equal(lastState(gladys, `${STOP_ID}:departure_1`), 2);
  assert.equal(reports, 0);
  // The third: unknown everywhere, and the status line told.
  const err = await poll(gladys, STOP_ID);
  assert.ok(err instanceof Error);
  assert.equal(calls.length, 1, 'the paused source is not asked again');
  assert.equal(lastState(gladys, `${STOP_ID}:departure_1`), NO_DEPARTURE_MINUTES);
  assert.equal(lastState(gladys, `${STOP_ID}:departure_2`), NO_DEPARTURE_MINUTES);
  assert.equal(lastText(gladys, `${STOP_ID}:departure_1_route`), '');
  assert.equal(lastText(gladys, `${STOP_ID}:departures`), NO_DATA_SUMMARY.fr);
  assert.equal(reports, 1);
  const published = gladys.published.length;
  await poll(gladys, STOP_ID);
  assert.equal(gladys.published.length, published, 'the unknown states are published once');

  // The status line names it; every created device down is not "connected".
  const status = describeStatus(gladys, config);
  assert.equal(status.connected, true, 'the lines device still reads');
  assert.match(status.message.fr, /prochain essai/);
  assert.match(status.message.fr, /1 appareil/);

  // Back: real values again, and the status line told.
  restoreFetch();
  stubFetch({ [TRIPS]: trips });
  clearPauses();
  assert.equal(await poll(gladys, STOP_ID), 'ok');
  assert.equal(lastState(gladys, `${STOP_ID}:departure_1`), 2);
  assert.equal(reports, 2);
  assert.doesNotMatch(describeStatus(gladys, config).message.fr, /prochain essai/);
});

test('a feed withdrawn by the municipality: unknown states, and the status says it is gone', async () => {
  const gladys = createdGladys();
  const now = Math.floor(Date.now() / 1000);
  stubFetch({
    [TRIPS]: encodeFeed({
      timestamp: now,
      entities: [
        {
          tripUpdate: {
            trip: { tripId: 'T1', routeId: '29' },
            stopTimeUpdates: [{ stopId: '8331', departure: { time: now + 125 } }],
          },
        },
      ],
    }),
  });
  assert.equal(await poll(gladys, STOP_ID), 'ok');
  assert.equal(lastState(gladys, `${STOP_ID}:departure_1`), 2);

  restoreFetch();
  const calls = stubFetch({ [TRIPS]: { status: 404, body: 'Not Found' } });
  clearRealtimeCache();
  for (let attempt = 0; attempt < 3; attempt += 1) await poll(gladys, STOP_ID);
  // Paused from the third (review r1, M1): no more requests, the same message.
  await poll(gladys, STOP_ID);
  await poll(gladys, STOP_ID);
  assert.equal(calls.length, 3);
  // No old value stands: the board is unknown, never the last departures.
  assert.equal(lastState(gladys, `${STOP_ID}:departure_1`), NO_DEPARTURE_MINUTES);
  assert.equal(lastText(gladys, `${STOP_ID}:departure_1_route`), '');
  assert.equal(lastText(gladys, `${STOP_ID}:departures`), NO_DATA_SUMMARY.fr);
  assert.match(describeStatus(gladys, config).message.fr, /a disparu \(retiré ou déplacé\)/);
});

test('every created device in outage: the integration is not "connected"', async () => {
  const gladys = createdGladys();
  stubFetch({ [TRIPS]: { status: 503, body: 'down' }, [ALERTS]: { status: 503, body: 'down' } });
  for (let i = 0; i < OUTAGE_AFTER_FAILURES; i += 1) {
    await poll(gladys, STOP_ID);
    await poll(gladys, LINES_ID);
  }
  assert.equal(lastText(gladys, `${LINES_ID}:line_alderney_status`), 'Inconnu');
  assert.equal(lastText(gladys, `${LINES_ID}:line_alderney_message`), '');
  const status = describeStatus(gladys, config);
  assert.equal(status.connected, false);
  assert.match(status.message.en, /Every device shows/);
});

test('a line outage drops the scene memory: no event across the hole', async () => {
  const gladys = createdGladys();
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('alderney')]) });
  await poll(gladys, LINES_ID);
  restoreFetch();
  stubFetch({ [ALERTS]: { status: 503, body: 'down' } });
  for (let i = 0; i < OUTAGE_AFTER_FAILURES; i += 1) await poll(gladys, LINES_ID);
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([]) });
  clearPauses();
  assert.equal(await poll(gladys, LINES_ID), 'ok');
  assert.equal(lastText(gladys, `${LINES_ID}:line_alderney_status`), 'Normal');
  assert.deepEqual(gladys.sceneEvents, []);
});
