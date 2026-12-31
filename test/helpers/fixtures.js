// -----------------------------------------------------------------------------
// Payloads shared by the suites. The Transitous ones follow
// api.transitous.org (trimmed to the fields the integration reads); the
// alerts are GTFS-Realtime, encoded by the test encoder (Alert/Alerts.pb).
//
// Stops are network landmarks of the stop table (gtfs/stops.json, GTFS of
// 2026-11). The stop code on the sign is also the stop_id of the feeds:
//   8331   Spring Garden Rd Before Queen St
//   6108   Barrington St At Scotia Square Bay 4
//   6087   Barrington St After Duke St Bay 1
//   6107   Barrington St Before Duke St Bay 5
//   7144   Lemarchant St Before University Ave   (the test house, Dalhousie)
//   1074   Ferry Stop - Alderney
//   10001  Bridge Terminal (a station: its 16 bays 7601-7616)
// The routes the tests make call there (29, 2, 3, 39, 90…) exist in the
// route table; which stop they call at is synthetic. The lines device holds
// the two ferries: Alderney (route_id FerD) and Woodside (FerW).
// -----------------------------------------------------------------------------

import { NETWORK } from '../../src/network.js';
import { encodeFeed } from './gtfsRealtimeEncoder.js';

// --- Service alerts ------------------------------------------------------------

/** The route_id of a line of NETWORK.lines. */
export const routeOf = (lineId) => NETWORK.lines.find((line) => line.id === lineId).routeIds[0];

/** An alert about a whole route (no stop named). */
export function lineAlert(lineId, text = 'Alderney ferry cancelled due to weather.', extra = {}) {
  return {
    effect: 1, // NO_SERVICE
    severity: 3,
    informedEntities: [{ routeId: routeOf(lineId) }],
    headerText: [{ text, language: 'en' }],
    ...extra,
  };
}

/**
 * An alerts feed, encoded. Dated now by default: a feed older than 10 minutes
 * makes every line unknown (src/api/lines.js).
 */
export function alertsFeed(alerts = [], timestamp = Math.floor(Date.now() / 1000)) {
  return encodeFeed({
    timestamp,
    entities: alerts.map((alert, index) => ({ id: `alert-${index}`, alert })),
  });
}

// --- Transitous ---------------------------------------------------------------

/**
 * /v5/stoptimes for one stop: departures `minutes` from `now` (ms). The
 * default route is the 29, leaving from Spring Garden Rd Before Queen St.
 */
export function stopTimesPayload(now, entries) {
  const iso = (ms) => new Date(ms).toISOString();
  const prefix = NETWORK.transitousPrefix;
  return {
    stopTimes: entries.map(
      (
        {
          minutes,
          routeId = '29',
          shortName = '29',
          headsign = 'Downtown',
          stopId = '8331',
          delayMinutes = 0,
          cancelled = false,
          realTime = false,
          pickupType = 'NORMAL',
          tripId,
          date = '20261011',
          startTime = '04:31',
        },
        index,
      ) => ({
        place: {
          name: 'Spring Garden Rd Before Queen St',
          stopId: `${prefix}${stopId}`,
          departure: iso(now + (minutes + delayMinutes) * 60_000),
          scheduledDeparture: iso(now + minutes * 60_000),
          pickupType,
        },
        realTime,
        headsign,
        tripId: `${date}_${startTime}_${prefix}${tripId ?? `T${index}`}`,
        routeId: `${prefix}${routeId}`,
        routeShortName: shortName,
        cancelled,
        tripCancelled: false,
      }),
    ),
  };
}
