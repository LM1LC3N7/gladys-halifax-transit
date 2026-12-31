// -----------------------------------------------------------------------------
// The transit network this integration serves: the buses and the two harbour
// ferries of Halifax (Nova Scotia), from the open data of the Halifax Regional
// Municipality.
//
// Everything that names the operator, its feeds or its lines lives here, so
// the rest of the code reads "the network", "the bike share", "the lines" —
// and the sister integrations (TransLink, OC Transpo, RTC Québec, TTC,
// Calgary Transit, ETS Edmonton, YRT, MiWay, London, Hamilton) differ from this one by
// this file, their gtfs/ folder and their texts, not by their logic.
//
// No displayed name carries the operator's brand: the Open Government Licence
// – Halifax grants no right to the names, crests, logos or official marks of
// the information provider. "Halifax" here is the city.
// -----------------------------------------------------------------------------

/**
 * The real-time server of the municipality: open GTFS-Realtime feeds, no key,
 * HTTPS (checked 2026-12-20).
 */
const FEEDS = 'https://gtfs.halifax.ca/realtime';

/**
 * A name of the feed, written in capitals ("ROBIE ST / CEDAR ST"), as riders
 * read it on the signs: "Robie St / Cedar St". A name already in mixed case
 * (every stop name of the 2026-11 GTFS) is kept.
 * @param {string} text
 */
export function tidyName(text) {
  const value = String(text ?? '').trim();
  if (/[a-z]/.test(value)) return value;
  return value
    .toLowerCase()
    .replace(/(^|[\s/(&-])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase());
}

/**
 * The stop names of the feed end with the stop number ("Akerley Blvd At Civic
 * 75 (6001)"); the device shows the number apart, the name goes without it.
 * @param {string} text
 */
export function stopNameOf(text) {
  return tidyName(
    String(text ?? '')
      .replace(/\s*\(\s*\d+\s*\)\s*$/, '')
      .replace(/\s+/g, ' '),
  );
}

/** The longest alert text read before tidying: the message is cut at 500 anyway. */
const MAX_ALERT_TEXT = 2_000;

/**
 * An alert text of the feed: lines joined by LF ("Stop Closure Notice\nRoutes:
 * 4 Universities Inbound\nDate Effective: …"), read as one line.
 * @param {unknown} text
 */
export function flattenAlertText(text) {
  return String(text ?? '')
    .slice(0, MAX_ALERT_TEXT)
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The titles that only give a stop number ("Stop Closure @ 8823"): the
 * description names the stop ("Stop Closure for Stops Hollis St After
 * Sackville St (8823)").
 */
const GENERIC_TITLE = /^(stop closure|detour|service notice|notice)(\s*@\s*\d+)?$/i;

/**
 * The words of a headsign written in capitals that read better whole:
 * "8 SACKVILLE TERMINAL", "320 DOWNTOWN HFX VIA BRIDGE TERM".
 */
const HEADSIGN_WORDS = new Map([
  ['Term', 'Terminal'],
  ['Hfx', 'Halifax'],
  ['Dart', 'Dartmouth'],
]);

export const NETWORK = {
  /** The city, as riders call the network (never the operator's brand). */
  operator: 'Halifax',
  /** The device names start with it: "Halifax – Spring Garden Rd Before Queen St". */
  stopPrefix: 'Halifax – ',
  /** The language of the texts when the user did not choose one. */
  defaultLanguage: 'en',
  /** Stop numbers have four digits ("6001", "8823"), never padded. */
  stopCodeDigits: null,
  /** Headsigns come in capitals ("SPRING GARDEN TO MUMFORD TERM"). */
  titleCaseHeadsigns: true,
  /**
   * "Spring Garden To Mumford Term" → "Spring Garden to Mumford Terminal".
   * @param {string} value
   */
  tidyHeadsign: (value) =>
    value
      .replace(
        /\b(Term|Hfx|Dart)\b\.?/g,
        (word) => HEADSIGN_WORDS.get(word.replace('.', '')) ?? word,
      )
      .replace(/ (To|Via) /g, (word) => word.toLowerCase()),

  /**
   * The static GTFS the stop table (gtfs/stops.json, gtfs/routes.json) is
   * generated from, by `npm run update-stops`: the municipality's own archive,
   * listed on its open data hub ("Transit Static Scheduling Data"), under the
   * Open Government Licence – Halifax (worldwide, royalty-free, perpetual,
   * redistribution allowed with the attribution).
   */
  gtfs: {
    url: 'https://gtfs.halifax.ca/static/google_transit.zip',
    // The licence the redistributed stop table stays under; written into gtfs/*.json.
    termsUrl: 'https://data-hrm.hub.arcgis.com/pages/open-data-licence',
    // "Akerley Blvd At Civic 75 (6001)": the number goes, the name stays.
    stopName: (row) => stopNameOf(row.stop_name),
    // Every stop of the feed is a stop of the network.
    keepStop: () => true,
    // Every route is in the TripUpdates.
    scheduleOnlyRoutes: [],
    // The short names are the numbers riders read ("10A", "320"); the two
    // ferries are "FerD" and "FerW" in the GTFS.
    routeLabel: (route) =>
      new Map([
        ['FerD', 'Alderney Ferry'],
        ['FerW', 'Woodside Ferry'],
      ]).get(route.route_id) ?? null,
  },

  /** Transitous ids are the GTFS ids behind this prefix: `ca-Halifax-Transit_7285`. */
  transitousPrefix: 'ca-Halifax-Transit_',

  /**
   * A stop served every day, holidays included, never more than 317 minutes without a
   * departure in the whole GTFS (2026-11-30 to 2027-02-21): when it has none either,
   * the timetable does not cover today (src/api/transitous.js `timetableCovers`).
   */
  timetableLandmark: '8331',

  /**
   * The real time, open: no key, no account. The GTFS-Realtime TripUpdates
   * use the stop_ids, trip_ids and route_ids of the static GTFS; the service
   * alerts come from `Alerts.pb`, rebuilt with the TripUpdates (same
   * Last-Modified on 2026-12-20).
   *
   * The municipality "may add, delete, or modify datasets without notice, and
   * may cancel or restrict access": a feed withdrawn (404, 410, a web page in
   * its place) shows on the devices as unknown, never as old values.
   */
  realtime: {
    keyless: true,
    keyLabel: null,
    portal: 'https://data-hrm.hub.arcgis.com/pages/open-data-downloads#halifax_transit',
    tripUpdatesUrl: `${FEEDS}/TripUpdate/TripUpdates.pb`,
    alertsUrl: `${FEEDS}/Alert/Alerts.pb`,
    /**
     * The shortest refresh interval of the TripUpdates. Halifax rebuilds them about
     * every 15 s (Last-Modified 04:46:31, 04:46:46, 04:47:01 UTC on 2026-12-20): at
     * 30 s the feed is read about every 30 s (never under 26 s, `feedMaxAgeMs`),
     * still slower than the data.
     */
    rebuildMs: 30_000,
    /** The feed is refused when its header is older than this (as since 0.1.0). */
    deadFeedSeconds: 30 * 60,
    /**
     * The route_id of a stop time. Halifax sends a second update of some trips with an
     * empty trip descriptor: its route is the first word of its headsign ("10C WESTPHAL
     * VIA MICMAC" is the 10C), when the route table knows it.
     * @param {{ routeId?: string, headsign?: string }} stopTime
     */
    routeId: ({ routeId, headsign }) =>
      routeId ?? /^(\S{1,8})\s/.exec(String(headsign ?? '').slice(0, 16))?.[1],
    /**
     * The trip behind a second trip_id. A trip another bus takes over (or one put
     * back after a cancellation) comes again as "4697607_1", ADDED then DUPLICATED,
     * while "4697607" stays in the feed, at its schedule, then cancelled: one bus
     * (2026-12-31, 4 trips of 10 reads; no trip_id of the GTFS is written so).
     * @param {string | undefined} tripId
     */
    originalTrip: (tripId) => /^(\d+)_\d+$/.exec(tripId ?? '')?.[1],
    /**
     * Most alerts of the feed name a route AND a stop (stop closures, the
     * detours too): an alert naming a stop of a watched line counts as a
     * notice for the line, never as a disruption (a closed stop is not a line
     * out of service).
     */
    stopAlertsAsNotices: true,
    /**
     * The request of one feed: nothing to add.
     * @param {string} url
     */
    authorize: (url) => ({ url, headers: {} }),
    /**
     * A title that only gives a stop number ("Stop Closure @ 8823") gives way
     * to the description, flattened to one line; any other title is kept,
     * flattened.
     * @param {{ timestamp: number, alerts: object[] }} feed
     */
    tidyAlerts: (feed) => ({
      ...feed,
      alerts: feed.alerts.map((alert) => {
        const titles = alert.headerText ?? [];
        const generic =
          titles.length > 0 &&
          titles.every((entry) => GENERIC_TITLE.test(flattenAlertText(entry?.text)));
        const description = (alert.descriptionText ?? [])
          .map((entry) => ({ ...entry, text: flattenAlertText(entry?.text) }))
          .filter((entry) => entry.text);
        if (generic && description.length > 0) return { ...alert, headerText: description };
        return {
          ...alert,
          headerText: titles.map((entry) => ({ ...entry, text: flattenAlertText(entry?.text) })),
        };
      }),
    }),
  },

  /**
   * The two harbour ferries, whose alerts make the "lines" device. `routeIds`
   * are the GTFS route_id values. `terminalsOnly`: every stop of the route is
   * one of its two terminals (1073-1075), so an alert naming the route and a
   * stop is read like a route alert — a ferry terminal out of service is the
   * crossing out of service (src/api/lines.js). `words`: what names the line in an
   * alert that names no route nor stop. The `id` keys are forever: Gladys keys the
   * features, the history and the scenes on them.
   */
  lines: [
    {
      id: 'alderney',
      routeIds: ['FerD'],
      terminalsOnly: true,
      words: /\balderney\b/i,
      name: { en: 'Alderney ferry', fr: 'Ferry Alderney' },
    },
    {
      id: 'woodside',
      routeIds: ['FerW'],
      terminalsOnly: true,
      words: /\bwoodside\b/i,
      name: { en: 'Woodside ferry', fr: 'Ferry Woodside' },
    },
  ],
  /** "Ferries" in the device and widget names. */
  linesName: { en: 'Ferries', fr: 'Ferries' },

  /**
   * The attribution statement the Open Government Licence – Halifax asks for
   * (clause 4: the provider gives no statement of its own), in English as the
   * licence writes it, with the link to the licence: shown on the status line
   * whenever the data is, and in the docs, the README and the notices.
   */
  attribution: {
    en: 'Contains information licenced under the Open Government Licence—Halifax (https://data-hrm.hub.arcgis.com/pages/open-data-licence).',
    fr: 'Contains information licenced under the Open Government Licence—Halifax (https://data-hrm.hub.arcgis.com/pages/open-data-licence).',
  },

  /** No docked bike share in this integration. */
  bike: null,

  /** The search example of the "Find a stop" answers: a network landmark. */
  examples: { search: 'Spring Garden' },
};
