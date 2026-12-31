// -----------------------------------------------------------------------------
// The periods without any departure on the whole network: a day without service
// (December 25, January 1…), from the last departure of the day before, which may be
// long after midnight, to the first one of the day after.
//
// On such a day the timetable service answers "nothing" at every stop, as it does when
// it has not renewed the timetable (src/api/transitous.js `timetableCovers`). The static
// GTFS tells the two apart: gtfs/quiet.json is generated from it by `npm run
// update-stops`, and says nothing past the last day of that GTFS.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';

/**
 * How long before a quiet period the last departures are looked at: some stops have had
 * their last bus, the one that tells the timetable is known included.
 */
export const QUIET_LEAD_SECONDS = 60 * 60;

/** @typedef {{ from: number, to: number }} QuietPeriod in POSIX seconds */

/** @type {QuietPeriod[] | null} */
let periods = null;

function loadPeriods() {
  if (!periods) {
    const file = new URL('../../gtfs/quiet.json', import.meta.url);
    const seconds = (date) => Date.parse(date) / 1000;
    periods = JSON.parse(readFileSync(file, 'utf8')).periods.map(({ from, to }) => ({
      from: seconds(from),
      to: seconds(to),
    }));
  }
  return periods;
}

/**
 * Other periods than those of the table, or the table again (tests).
 * @param {QuietPeriod[] | null} list
 */
export function setQuietPeriods(list) {
  periods = list;
}

/**
 * The quiet period now is in, or about to start (`QUIET_LEAD_SECONDS`). None when the
 * real-time feed has a run planned in it: buses are running, the table is wrong.
 * @param {number} nowSeconds
 * @param {{ cancelled: boolean, nextScheduled?: number }[]} [runs] every run of the feed
 * @returns {QuietPeriod | null}
 */
export function quietPeriodAt(nowSeconds, runs = []) {
  const period = loadPeriods().find(
    ({ from, to }) => nowSeconds >= from - QUIET_LEAD_SECONDS && nowSeconds < to,
  );
  if (!period) return null;
  const running = runs.some(
    ({ cancelled, nextScheduled }) =>
      !cancelled && nextScheduled > period.from && nextScheduled < period.to,
  );
  return running ? null : period;
}
