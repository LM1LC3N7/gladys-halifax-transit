# TODO

## Decisions

- **Version 0.1.0** set by hand in package.json, the lock, the manifest and
  `docker_image` (first release; the Release workflow takes over after). No
  test pins it (`test/hygiene.test.js` and `test/release.test.js` only check
  that the four agree and that `src/` writes none).
- **Base**: gladys-london-transit (lot 31, published 0.1.2, the latest of the
  family), itself from gladys-mississauga-transit and gladys-hamilton-transit
  (the neighbour named by the lot): `src/app.js` tested outside `index.js`,
  `src/devices/outage.js` (unknown states after 3 failures or 5 minutes),
  empty / headerless / stale alerts never "Normal", growing pause per source
  after 429/5xx with `Retry-After` (read on 5xx too), bounded bodies,
  monotonic clock, category `transport`, 30 s floor. Only `src/network.js`,
  `gtfs/`, the texts, the tests' landmarks and the additions below differ.
  The template's dead code (camera, light, plug, motion sensor, switch,
  weather station, its scenes and widgets, their tests) is removed.
- **Access and licence re-checked 2026-12-20**: the four feeds (static GTFS,
  TripUpdates, Alerts, VehiclePositions) answer 200 without key, account or
  form, in HTTPS. The Open Government Licence – Halifax v1.0 read in full (hub
  page `data-hrm.hub.arcgis.com/pages/open-data-licence`, through the ArcGIS
  API): worldwide, royalty-free, perpetual, commercial use allowed;
  attribution required ("Contains information licenced under the Open
  Government Licence—Halifax." + link: the provider gives no statement of its
  own); exempted: names, crests, logos, official marks; no endorsement; "as
  is"; the municipality "may add, delete, or modify datasets without notice".
  Not GPL/AGPL/LGPL; no code of a third party is used.
- **Attribution** on the status line (connected and "ready" messages,
  `NETWORK.attribution`, in English as the licence writes it, both languages),
  in README.md, docs/en.md, docs/fr.md, THIRD_PARTY_NOTICES.md and as a link
  of the configuration page. Tested.
- **No logo, cover without logo**: the licence excludes the names, crests,
  logos and official marks of the provider; the cover is the generated bus
  card of the sisters, in colours of its own (harbour navy, sea-green
  stripe). Trademark notice ("Halifax Transit is or may be a name and mark of
  the Halifax Regional Municipality; unofficial, not affiliated nor endorsed":
  the licence excludes official marks without saying this name is one) in
  README, docs/en.md, docs/fr.md and THIRD_PARTY_NOTICES.md.
- **Name** "Halifax Bus & Ferry" in the store (19 characters): descriptive,
  no brand. No displayed name carries "Halifax Transit", "HRM" or the
  municipality's name: device prefix "Halifax – ", `NETWORK.operator`
  "Halifax" (the city), manifest, widgets and labels neutral; a test forbids
  the brand there and checks the notice and the attribution in the docs.
- **Repository name** `gladys-halifax-transit` kept (decision of the lot: a
  city name plus a generic word, like gladys-london-transit).
- **Lines device** "Halifax – Ferries": the two harbour ferries, ids
  `alderney` (route_id `FerD`) and `woodside` (`FerW`), forever. Chosen over
  the bus corridors: the ferries are the lines whose status people watch
  (weather), and two features stay readable. Not verified: a ferry alert (none
  in the feed on 2026-12-20) and the ferries in the TripUpdates by day.
- **Alerts from `Alerts.pb`**, not the JSON form: both carry the same
  Last-Modified as the TripUpdates. `stopAlertsAsNotices` kept (most alerts
  name a route AND a stop). A title giving only a stop number ("Stop Closure @
  8823") gives way to the description, flattened; any other title is kept.
- **Twin trip updates**: the feed repeats some trips of a vehicle with an
  empty trip descriptor and the trip named in `trip_properties` (field 6,
  read by the decoder: trip_id, trip_headsign capped at 200 characters); a
  trip also comes as ADDED and again as DUPLICATED. One departure per
  trip_id (the sisters' rule); the route of a trip without route_id is the
  first word of its headsign when the route table knows it
  (`routeOfHeadsign`), else Transitous', else none. The headsign of the feed
  is shown (title-cased, route dropped, "Term"/"Hfx"/"Dart" spelled out).
- **Stop ids of the real time matched against the table** (2026-12-20, night):
  1,349 of 1,364 stop time updates; the 15 others are on stop_ids absent from
  the static GTFS, which nobody can watch. Some are named by "closed for
  construction" alerts (8195, 8196), not all: 2220 (route 6C, between 2219
  and 2221) is named by none (review r1, night of 2026-12-20; the 15 were not
  all reviewed). A terminal (GTFS station, 10000-10010) stands for its bays.
- **Withdrawn feed** (the licence page warns of it): HTTP 404 or 410, or a
  web page (`text/html`) in place of a feed, is `FEED_GONE_MESSAGE` (status
  line: the feed is gone, with the hub link); after 3 reads the devices show
  999 / `Unknown`, never the last values (tested).
- **Rhythm**: TripUpdates rebuilt every 15 s (Last-Modified 04:46:31,
  04:46:46, 04:47:01 UTC): read once a minute by default, about every 30 s
  at the 30 s minimum (never under 26 s); alerts every 2 minutes.
- **Review r1** (2026-12-20, refused: 1 important, 9 minor), each decision:
  - I1 cadence: the poll tolerance is a tenth of the interval capped at 5 s
    (`readFloorMs`: 30 s -> 27 s, 60 s -> 55 s, 300 s -> 295 s) and the
    TripUpdates cache lasts 1 s less (`feedMaxAgeMs`: 26 s, 54 s), the
    correction of gladys-adelaide-metro I2: a tick let through always reads
    the network, at 30 s no read is doubled to 60 s (tested at 30, 33, 45
    and 60 s with jitter and a second trigger at four offsets, and a tick at
    29.9 s). The feed may be read every ~27 s at worst, still slower than
    its 15 s rebuild.
  - M1 feed gone: 404, 410, a web page (`text/html`), a body that is a
    document whatever its Content-Type (`<!doctype`, `<html`, `<?xml`, `<Tag`,
    `{"key":` at the start; a protobuf feed never starts so), a redirect
    loop (3 hops followed by hand, `redirect: 'manual'`; another origin gets
    only User-Agent and Accept) and a 401/403 of the open feed
    (`FEED_REFUSED_MESSAGE`, never about a key) count as "gone". From the
    third in a row the source is paused 5, 10, 30, then 60 min (cap 1 h),
    kept in /data with its count and reason, lifted by a feed served again;
    the paused read says the same message. Not counted: "Maintenance" or any
    other bytes that fail to decode (the last good read may stand in 5 min,
    then the 3-failure outage applies), the 1st and 2nd gone reads across a
    restart (not saved).
  - M2 ferries: lines flagged `terminalsOnly` (both ferries: their only
    stops are the terminals 1073-1075) read an alert naming the route and a
    stop like a route alert: disrupted by effect 1-3, severity 4, or the
    words "cancelled/canceled/cancellations/suspended/no (ferry) service/not
    running" in the title or description (the calgary-transit way: every
    live alert had OTHER_EFFECT). Bus routes are not lines here, so no bus
    alert is touched. To recheck at the first real ferry alert.
  - M3: the decoder lists the trips cancelled or DELETED (7) in any entity,
    watched stop or not; their twins are dropped, whichever comes first.
  - M4: a TripUpdates header over 30 min old fails the read with a message
    (`DEAD_FEED_SECONDS`), as gladys-adelaide-metro. A feed without any trip
    (the night) keeps its fresh header and is "no departure", never an
    error. An alerts header over 10 min old or 5 min ahead gives `Unknown`
    with the cause as the line message, and fails the read from the 3rd in
    a row (outage, status line).
  - M5: the cache keeps the feed bytes; a new set of stops decodes them
    again (three devices created together: one read).
  - M6: `routeLabel` reads the table with `Object.hasOwn`; the ferry names of
    `update-stops` come from a Map: "toString", "constructor"… are no routes.
  - M7: tests with the literal `FerD`/`FerW` and literal alert ages (9 and
    11 min); the two survivors are in `scripts/mutants.json` and killed.
  - M8: the "absent = closed for construction" claim narrowed (above).
  - M9: trademark notice worded "is or may be" (Rome's wording).
  - The real-clock test keeps wide upper bounds (2.5 s gaps, 15 s deadline)
    for a loaded VM.
- **Tests**: no real response is committed; fixtures are synthetic
  (`test/helpers/gtfsRealtimeEncoder.js`, which now writes `trip_properties`
  too). The live feeds were read from the VM (results in CLAUDE.md "Data
  sources").
- **Workflows**: the template's `.github/` is kept as created; nothing
  changed by hand.
- **Dockerfile**: the neighbour's (copies `gtfs/`, `LICENSE` and
  `THIRD_PARTY_NOTICES.md`).
- **No `keywords`** in the manifest; `countries: ["CA"]` with
  `gladys_version: ">=5.3.0"`.
- **`ws`**: the template's lock pinned 8.21.1 (audit high); `npm audit fix`
  moved it to 8.23.2 in the lock only.

## Open questions for Louis

- None.

## Next

- Mutants: `scripts/mutants.json` (73: the family's, London's JSON ones kept
  since the code stays, 18 Halifax ones: alert titles and texts, stop
  names, HTTPS, brand, headsign words, ferry names, trip_properties,
  headsign route, web page, 404, attribution; and 23 of review r1). Run them
  again after a change of a guard.
- Measure the night window (02:00-04:30 Halifax time): the TripUpdates
  header must keep moving with zero trips, or `DEAD_FEED_SECONDS` would fail
  the stops every night. Seen at 01:38 (2026-12-20): 239 bytes, header 2 s old.
- Check a ferry alert when one comes, and the ferries in the TripUpdates by
  day.
- Regenerate `gtfs/` when the next GTFS (after 2027-02-21) adds stops.

## Next patch

Next patch: r2 minors (cancellation keyword on resumption notice, ferry alert without entity, 3 missing tests, host clock ahead, gone-pause override).
