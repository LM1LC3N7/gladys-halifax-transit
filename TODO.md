# TODO

## Decisions

- **Version 0.1.0** set by hand in package.json, the lock, the manifest and
  `docker_image` (first release; the Release workflow takes over after). No
  test pins it (`test/hygiene.test.js` and `test/release.test.js` only check
  that the four agree and that `src/` writes none).
- **Base**: gladys-london-transit (lot 31, published 0.1.2, the latest of the
  family), itself from gladys-mississauga-transit and gladys-hamilton-transit
  (the neighbour named by the lot): `src/app.js` tested outside `index.js`,
  `src/devices/outage.js` (unknown states after 3 failures and 3 minutes), empty
  / headerless / stale alerts never "Normal", growing pause per source after
  429/5xx with `Retry-After` (read on 5xx too), bounded bodies, monotonic clock,
  category `transport`, 30 s floor. Only `src/network.js`, `gtfs/`, the texts,
  the tests' landmarks and the additions below differ. The template's dead code
  (camera, light, plug, motion sensor, switch, weather station, its scenes and
  widgets, their tests) is removed.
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
  (`realtime.routeId`), else Transitous', else none. The headsign of the feed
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

- **The timetable completes the feed** (2026-12-31, from
  gladys-mississauga-transit 785fdd7): `src/api/board.js`, the same file in the sisters,
  the parameters of the network in `src/network.js`.
- **Two triggers for one event**, not a new field on the first one: Gladys only
  compares the fields a scene holds, so a scene made before `tracking` would have
  matched both kinds of event, run twice per bus, and for scheduled ones
  (CLAUDE.md, "The scenes").
- **"Read the next departures" may now give a scheduled departure**, in the scenes made
  before too: it is the next bus. Those that want a tracked one test the output
  "Tracked live (yes/no)". The same for scenes on the minutes of a stop device.
- **The stop Transitous refused the least goes first at the end of a pause**
  (`letsOthersGo`, src/api/transitous.js): after a failure of Transitous of 20 minutes or
  more, a stop refused for good, first in the list, took the end of every pause and left
  the others without a timetable. Simulated over 36 hours with 10 stops (2026-12-31), minutes
  without a timetable for the others: 1 to 7 with 1 to 3 such stops and a failure of up to
  40 minutes; after 240 minutes, 1 with one such stop, 181 with two, 901 with three; after
  600 minutes, 542 to 901 (605 with none: the pause itself).
- **A trip sent in two updates, minutes apart**, keeps its planned time and direction on
  both (`pairCalls`, src/api/board.js), and is remembered until the later one has gone by.
- **One bus under two trip_ids** (2026-12-31). The decoder reads the trip_id of
  `trip_properties` before the `modified_trip` selector: the feed sends the next trip of a
  bus behind the selector of the one on a detour. And "4697607_1" (`originalTrip`): a trip
  taken over by another bus, sent ADDED then DUPLICATED under that name, its own update left
  at the schedule, then cancelled. The second name takes the first one back and replaces its
  update, but where the first bus still runs and the second does not (4702631 on
  2026-12-30: vehicle 3378 for 8 more stops, vehicle 4044 from the next one). A second name
  cancelled replaces nothing. A trip that would call twice at a stop, once with each bus,
  would show the second one only: no trip of this GTFS does.
  Measured on 10 reads of 2026-12-30: 10,793 of the 54,670
  departures listed within the hour were the double of another (same route, same second),
  9 of 53,649 now.
- **A late bus at its time** (2026-12-31, review r1): the feed also sends a trip once or
  twice without its vehicle, at the schedule, and the soonest won: 1,102 of 50,373
  passages of a vehicle within the hour, in 14 reads, were shown too early (up to 8
  minutes). The update with a `vehicle.id` now wins (`withoutCopies`, src/api/board.js).
- **Both ferries in one alert**: each is read from the sentences that name it, or that name
  none (`sentencesFor`, src/api/lines.js). Never seen in the feed.
- **r2 minors done** (2026-12-31): resumption notice, ferry alert without entity, the three
  tests (Woodside by its terminal, "not running", a cancellation by `affected_trip_id`),
  host clock ahead (docs, "Troubleshooting"), gone pause that no longer shortens a pause
  asked for by the server (`src/api/http.js` of the pilot).
- **`update-stops`** keeps the key of every stop of the table, and a platform added to a
  station joins it, with or without a code (tests in `test/stops.test.js`).
- **Direction not compared** when pairing: five of the seven networks read on
  2026-12-30 number it their own way in the feed.

## Known limits

- A restart loses what the scenes were sent and which bus has gone by: a mark may fire
  again, and a bus gone early may come back as "~" until its scheduled time.
- A day without any service at all reads "no departure" when gtfs/quiet.json has it (none
  until 2027-02-21, January 1 included), "unknown" after the end of that GTFS.
- A bus over 30 minutes late when the integration starts has no planned time (the first
  read of the timetable starts 30 minutes back).
- A loop of less than 20 minutes back at its first stop: its arrival is taken for its
  departure when the feed does not list the first one any more.
- A route filter at a stop with more than 400 departures in the next 999 minutes: a
  first departure after them reads "no departure". Bridge
  Terminal has 1,079 a day: 400 are 5.6 hours at the busiest. Filtered on the 50, it said
  so for 218 minutes of a simulated day, with a bus due within 999 minutes.
- A loop when the timetable does not answer: the scene starts for the first passage only
  (nothing tells the second one from a late first one).
- After a long failure of Transitous (10 hours), its pause may last up to 6 hours more
  (after a restart during a failure of an hour, up to an hour and a quarter more):
  the stops show the tracked buses only, "(incomplete list)".
- A feed that dates the trips of after midnight by the calendar, without a start time: a
  cancellation of the night after, sent a day ahead, would hide the bus of tonight.
- A trip neither named, nor dated by its start, nor by a delay is paired with the
  nearest scheduled one of its route within 10 minutes. Not seen here.
- Most times of the timetable have seconds, Transitous gives whole minutes: a "~" may go
  up to a minute early.
- After the last day of the GTFS (2027-02-21), Transitous has nothing until the next one is
  published: only the tracked buses show.

## Open questions for Louis

- None.

## Next

- Mutants: the 412 of `scripts/mutants.json` killed on 2026-12-31; the suite run 20 times
  under `node:22-alpine` without a failure, `gi ci` green. The first 73 (the family's, London's JSON ones kept
  since the code stays, 18 Halifax ones: alert titles and texts, stop
  names, HTTPS, brand, headsign words, ferry names, trip_properties,
  headsign route, web page, 404, attribution; and 23 of review r1). Run them
  again after a change of a guard.
  Across midnight (21 reads five minutes apart, 2026-12-30 23:40 to 01:20 local):
  no stop wrongly empty (4.1 % within the hour in v0.1.1), no double, the header of the
  feed 16 s old at most (72 reads, 19:22 to 01:22).
- Check a ferry alert when one comes, and the ferries in the TripUpdates by
  day (not listed on 2026-12-30 from 19:20 to 23:22, while they ran: 999 in v0.1.1, "~" now).
- Regenerate `gtfs/` when the next GTFS (after 2027-02-21) adds stops.

## Outage after 3 minutes (2026-12-31)

- A failure of about 5 minutes can last 7 for the integration: after an error of the server the
  pauses of `src/api/http.js` are 1, 2, then 4 minutes. The thresholds crossed meanwhile are then
  lost, as before.

## Next patch

Next patch: say in the docs (EN, FR) that after an outage a threshold may start late, and advise {{minutes}} in the message
