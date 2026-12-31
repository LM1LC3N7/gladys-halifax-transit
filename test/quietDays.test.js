// -----------------------------------------------------------------------------
// The days without any bus: "no departure" on such a day, never on another one.
// -----------------------------------------------------------------------------

import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TIMETABLE_MISSING, TIMETABLE_OUTDATED } from '../src/api/board.js';
import { QUIET_LEAD_SECONDS, quietPeriodAt, setQuietPeriods } from '../src/api/quietDays.js';
import { stopByCode } from '../src/api/stops.js';
import { NETWORK } from '../src/network.js';
import { boardAt, call, forget, lines, NOW, NOW_MS, trip } from './helpers/board.js';
import { stopTimesPayload } from './helpers/fixtures.js';
import { restoreFetch } from './helpers/stubFetch.js';

const OTHER = '6029';
const LANDMARK = NETWORK.timetableLandmark;
const [LANDMARK_ID] = stopByCode(LANDMARK).ids;
const MINUTE = 60;
const HOUR = 60 * MINUTE;

// A quiet day of 26 hours, from an hour after NOW: the last bus of the network leaves 59
// minutes after midnight, say.
const FROM = NOW + HOUR;
const TO = FROM + 26 * HOUR;

beforeEach(() => {
  forget();
  setQuietPeriods([{ from: FROM, to: TO }]);
});
afterEach(() => {
  restoreFetch();
  setQuietPeriods(null);
});

/**
 * What a stop without any departure says, `at` seconds after NOW: "none", or the reason
 * it is unknown. `busy`: the departures of the landmark, in minutes from NOW.
 */
async function quietStop(at, busy, entities = []) {
  forget();
  // As Transitous does: the departures from the time asked for (30 minutes back).
  const ahead = busy.filter((minutes) => minutes * MINUTE >= at - HOUR / 2);
  const answer = (url) =>
    stopTimesPayload(
      NOW_MS,
      url.includes(`_${LANDMARK_ID}&`)
        ? ahead.map((minutes) => ({ minutes, stopId: LANDMARK_ID }))
        : [],
    );
  try {
    const board = await boardAt(entities, answer, { at, stop: OTHER });
    assert.equal(board.incomplete, null);
    return lines(board).join() || 'none';
  } catch (err) {
    if (err.userMessage === TIMETABLE_OUTDATED.nothing) return 'outdated';
    if (err.userMessage === TIMETABLE_MISSING.nothing) return 'missing';
    throw err;
  }
}

/** Minutes from NOW of a moment `hours` after the quiet period ends. */
const nextDay = (hours) => (TO - NOW) / MINUTE + hours * 60;

test('a day without any bus says "no departure", from its last bus to its end', async () => {
  // The hours ahead stay within the quiet day: the GTFS is enough.
  assert.equal(await quietStop(HOUR, []), 'none');
  assert.equal(await quietStop(5 * HOUR, []), 'none');
  assert.equal(await quietStop(TO - NOW - 999 * MINUTE, []), 'none');
  // They reach into the next day, which the timetable must know: a bus of its morning
  // tells, further than 999 minutes from now.
  const morning = [nextDay(2)];
  assert.equal(await quietStop(TO - NOW - 998 * MINUTE, morning), 'none');
  assert.equal(await quietStop(TO - NOW - 1, morning), 'none');
  // Not renewed for the next day: nobody knows.
  assert.equal(await quietStop(TO - NOW - 998 * MINUTE, []), 'outdated');
  assert.equal(await quietStop(TO - NOW - 998 * MINUTE, [nextDay(17)]), 'outdated');
});

test('just before the quiet day, the last buses of the evening tell', async () => {
  // The landmark had its last bus 20 minutes ago, the network has some left.
  assert.equal(await quietStop(40 * MINUTE, [20]), 'none');
  assert.equal(await quietStop(HOUR - 1, [31]), 'none');
  // Nothing in the evening either: a timetable not renewed.
  assert.equal(await quietStop(40 * MINUTE, []), 'outdated');
  assert.equal(await quietStop(HOUR - 1, []), 'outdated');
});

test('"no departure" is never said of a day with buses', async () => {
  // Before the quiet day, and after it.
  assert.equal(await quietStop(-1, []), 'outdated');
  assert.equal(await quietStop(TO - NOW, []), 'outdated');
  assert.equal(await quietStop(TO - NOW, [nextDay(-1)]), 'outdated');
  assert.deepEqual(quietPeriodAt(TO - 1), { from: FROM, to: TO });
  assert.equal(quietPeriodAt(TO), null);
  // The days the table says nothing of.
  setQuietPeriods([]);
  assert.equal(await quietStop(5 * HOUR, []), 'outdated');
  // Known from the next day on only, on a day with buses.
  assert.equal(await quietStop(5 * HOUR, [nextDay(2)]), 'outdated');
});

test('a bus running on a day said without service: the table is wrong', async () => {
  const at = 5 * HOUR;
  const elsewhere = (minutes, options) =>
    trip('A', [call(minutes, { stopId: 'ELSEWHERE' })], options);
  assert.equal(await quietStop(at, [], [elsewhere(6 * 60)]), 'outdated');
  // Cancelled, late from the evening before, or of the next day.
  assert.equal(await quietStop(at, [], [elsewhere(6 * 60, { scheduleRelationship: 3 })]), 'none');
  assert.equal(await quietStop(at, [], [elsewhere(50)]), 'none');
  assert.equal(await quietStop(at, [], [elsewhere(nextDay(0))]), 'none');
  // Tracked at the stop itself, it shows, and the rest is not known.
  const here = trip('A', [call(6 * 60, { stopId: stopByCode(OTHER).ids[0] })]);
  forget();
  const board = await boardAt([here], () => stopTimesPayload(NOW_MS, []), { at, stop: OTHER });
  assert.deepEqual([lines(board), board.incomplete], [['A 60'], TIMETABLE_OUTDATED.partial]);
});

test('a timetable service that fails stays unknown on a day without any bus', async () => {
  const down = { status: 503, body: 'down' };
  await assert.rejects(boardAt([], down, { at: 5 * HOUR, stop: OTHER }), (err) => {
    assert.equal(err.userMessage, TIMETABLE_MISSING.nothing);
    return true;
  });
});

test('the quiet periods come from gtfs/quiet.json', () => {
  setQuietPeriods(null);
  const table = JSON.parse(readFileSync(new URL('../gtfs/quiet.json', import.meta.url), 'utf8'));
  assert.match(table.until, /^\d{8}$/);
  for (const { from, to, days } of table.periods) {
    const [start, end] = [from, to].map((date) => Date.parse(date) / 1000);
    assert.ok(end - start > 20 * HOUR, `${days}: a night is not a quiet day`);
    assert.ok(days.at(-1) < table.until);
    assert.equal(quietPeriodAt(start - QUIET_LEAD_SECONDS - 1), null);
    for (const at of [start - QUIET_LEAD_SECONDS, start, end - 1]) {
      assert.deepEqual(quietPeriodAt(at), { from: start, to: end });
    }
    assert.equal(quietPeriodAt(end), null);
  }
  // There are buses every day until 2027-02-21, January 1 included.
  assert.deepEqual(table.periods, []);
});
