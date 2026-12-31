# CLAUDE.md

Guidance for Claude Code (and any other contributor) working in this repository.

## What this project is

An **external Gladys Assistant integration** for the buses and the two
harbour ferries of Halifax (Nova Scotia), from the open data of the Halifax
Regional Municipality. It runs as a Docker container next to a Gladys
instance, talks to Gladys through the official SDK
(`@gladysassistant/integration-sdk`, v0.16), and publishes **read-only**
devices: one per watched stop, one for the status of the two ferries
(Alderney, Woodside).

Unofficial: not affiliated with nor endorsed by Halifax Transit or the
municipality. Data: the static GTFS (shipped as a stop table in `gtfs/`), the
GTFS-Realtime TripUpdates and service alerts (keyless, HTTPS), under the Open
Government Licence – Halifax, and Transitous (timetable, directions,
stop descriptions).
**No key anywhere. No logo, no brand in any displayed name** (the licence
grants no right to the names, crests, logos or official marks of the
provider): "Halifax" is the city; "Halifax Transit" stays in the trademark
notice and the data attribution only (a test forbids it elsewhere). The
attribution statement of the licence is on the status line
(`NETWORK.attribution`), in the docs, the README and the notices.

**Inactive shared code.** No docked bike share here (`NETWORK.bike` is null):
`src/api/bikes.js` and `src/devices/bikeStation.js` stay, unused, to keep the
code identical to the sister repositories, and so do the `stopFeed` and
`lineAlerts` paths of the TTC, the `scheduleOnly` timetable path, the
`stopCodeDigits` padding of MiWay and the JSON alerts of London
(`alertsFormat: 'json'`, `decodeAlertsJson`). `NETWORK.realtime.keyless`
hides every key setting, button and message.

**Design goal: usable by somebody who is not technical.** Nothing to type to
start: the house location (`location: true`) gives the suggested stops, there
is no key, and the connection status line (`src/status.js`) says what to do
next. Keep it that way: every new setting needs a default that works, and
every failure a message that says what to do.

**Sister integrations.** `gladys-london-transit` (London, ON, the base of this
one), `gladys-hamilton-transit`, `gladys-mississauga-transit`,
`gladys-translink`, `gladys-octranspo`, `gladys-rtc-quebec`, `gladys-ttc`,
`gladys-calgary-transit`, `gladys-edmonton-transit`,
`gladys-york-region-transit` share this code base, derived from `gladys-stm`
(Montréal). Everything that names the network lives in `src/network.js`, its
data in `gtfs/`, its texts in the manifest and the docs. Added here, for the
sisters too: the TripProperties of a TripUpdate (`trip_id`, `trip_headsign`)
read by the decoder, `realtime.routeId` (the route of a trip the feed sends
without its route_id), and a feed gone (404, 410, a web page in its place)
said as such (`FEED_GONE_MESSAGE`).

## Commands

```bash
npm ci
npm test               # node --test --test-timeout=60000, no network access
npm run lint           # eslint
npm run format         # prettier --write .
npm run format:check   # what CI checks
npm run update-stops   # regenerate gtfs/ from the static GTFS (network)
node scripts/mutants.mjs   # mutants of scripts/mutants.json: each must fail the suite
npx github:GladysAssistant/integration-store .   # store admission checks
```

Run `npm test`, `npm run lint` and `npm run format:check` before every commit:
CI (`.github/workflows/ci.yml`) runs the three. The CI minutes are counted:
batch the pushes (one push a day at most, unless asked otherwise).

## Layout

```
index.js                      builds the SDK object, starts src/app.js
src/app.js                    SDK wiring: handlers, lifecycle, status (tested on a fake Gladys)
src/network.js                the network: operator, feeds, lines, attribution, bike share
src/config.js                 defaults, type coercion, watch-list mini-syntax, request estimate
src/configLoader.js           getConfig() on `connected`, tried again until it answers
src/api/http.js               fetch with timeout, User-Agent, pause per source (/data), bounded bodies
src/api/stops.js              the stop table (gtfs/): code → stop_ids, search, nearby, route labels
src/api/gtfsRealtime.js       minimal GTFS-Realtime decoder (watched stops only; alerts)
src/api/board.js              the board of a stop: the feed completed with the timetable
src/api/realtime.js           operator feeds (key or open): reads, caches, dead feeds, errors
src/api/lines.js              line status from the service alerts (GTFS-RT or translated JSON)
src/api/bikes.js              bike share GBFS client, per-cycle cache, station search
src/api/transitous.js         Transitous: timetable of a stop code (30 min cache), descriptions
src/status.js                 the connection status line: what the user must do next
src/devices/index.js          device registry (typed + suggested + created) + manifest actions
src/devices/suggestions.js    the stops and bike stations closest to the house
src/devices/stop.js           one device per watched stop
src/devices/lineStatus.js     the line status device
src/devices/bikeStation.js    one device per watched bike station
src/devices/pollSchedule.js   drops the poll ticks inside the configured interval
src/devices/stateCache.js     drops the states that did not move since the last read
src/devices/publish.js        publishes only to the features the created device has
src/devices/readings.js       last reading per device, shared with the widgets
src/devices/refreshLoop.js    the container's own ticker over the created devices
src/devices/outage.js         reads failing in a row: unknown states once, status line
src/scenes/triggers.js        scene events, computed between two polls of a device
src/scenes/actions.js         scene actions: a fresh read handed to the scene
src/widgets/index.js          dashboard widgets
src/api/quietDays.js          the days without any bus (gtfs/quiet.json), "no departure" for sure
scripts/update-stops.mjs      generates gtfs/ from the static GTFS (ZIP + CSV, no dependency)
gtfs/                         the stop table, shipped with the image
test/                         node:test suites; helpers: fake SDK, fetch stub, GTFS-RT encoder, fixtures
docs/en.md, docs/fr.md        user documentation (re-hosted by Gladys)
gladys-assistant-integration.json   the store manifest
```

Keep the separation: `index.js` holds no transit logic, `src/api/` only reads
the sources, `src/devices/` only turns a reading into features, `src/scenes/`
and `src/widgets/` only turn a blueprint's `read` into events, outputs and
cards.

## Data sources: what is known and how

- **Licence**: Open Government Licence – Halifax v1.0
  (`data-hrm.hub.arcgis.com/pages/open-data-licence`, read 2026-12-20 through
  the ArcGIS API, item `f8c920e2ecf64ae49f525c89648a275d`, owner
  `opendata_HRM`): based on OGL-Canada 2.0; worldwide, royalty-free,
  perpetual; commercial use allowed; attribution "Contains information
  licenced under the Open Government Licence—Halifax." with a link; no right
  to the provider's names, crests, logos, official marks; no endorsement;
  "as is". Its page also warns that the municipality "may add, delete, or
  modify datasets without notice". The hub items "Transit Real-Time
  Scheduling Data" (`704246ec…`) and "Transit Static Scheduling Data"
  (`7f30bf29…`) point to this licence.
- **Static GTFS**: `gtfs.halifax.ca/static/google_transit.zip` (7.6 MB,
  feed_version `2026_11_November_20261118`, valid 2026-11-30 to
  2027-02-21): 2,371 stops, every `stop_code` equal to its `stop_id`
  (four digits, "6001"); 11 stations (location_type 1, codes 10000-10010,
  "Bridge Terminal") whose bays are platforms ("Bridge Terminal Bay 1",
  7601). Names end with " (6001)", dropped by `stopNameOf`. 81 routes:
  short names "1", "10A", "320"…, the ferries `FerD` (Alderney) and `FerW`
  (Woodside), named by `NETWORK.gtfs.routeLabel`.
- **Real time**: `https://gtfs.halifax.ca/realtime/TripUpdate/TripUpdates.pb`,
  keyless, HTTPS, `application/protocol-buffer`, Last-Modified moving by
  15 s steps (04:46:31, 04:46:46, 04:47:01 UTC). Checked 2026-12-20 at 00:30 local time (night): 53
  entities, 1,349 of 1,364 stop time updates on a stop of the table; the 15
  others on stop_ids absent from the static GTFS (2390, 6875, 8634, 8823…,
  some named by "closed for construction" alerts). Not all: on the review's
  night (01:07-01:20), 8195 and 8196 were named by such alerts, 2220 (route
  6C, between 2219 and 2221) by none — nobody can watch it either way, since
  the stop list does not have it. Quirks: 11 entities
  repeat a trip of the same vehicle with an empty trip descriptor (no
  trip_id, no route_id) and the trip named in `trip_properties` (TripUpdate
  field 6: trip_id = 1, trip_headsign = 5, trip_short_name = 6, checked on
  the raw protobuf); a trip comes as ADDED and again as DUPLICATED (6) with
  the same trip_id; cancelled trips with route_id "ecs"/"ecrl" carry no stop.
  Measured on 2026-12-31: `start_date` is the day of service ("24:03" dated the day
  before); a bus is announced with the trips it runs next, under the selector of the one
  on a detour, the properties alone naming them; the two ferries are never listed
  (10 reads from 19:20 to 23:22), only the timetable has them; nine trips in ten are listed 20
  minutes before they start, one in seven an hour before.
  The board keeps one departure per trip_id. Each feed also exists
  as `.json`.
- **Line status**: `https://gtfs.halifax.ca/realtime/Alert/Alerts.pb`, same
  Last-Modified as the TripUpdates (unlike London's stale `.pb`). 30 alerts on
  2026-12-20, all effect OTHER_EFFECT (7), severity WARNING (3); informed
  entities route + stop (stop closures, detours), two alerts with none (left
  out); titles "Stop Closure @ 8823" (only a number: the description wins)
  or descriptive ("4 Universities Outbound is on detour"); descriptions in
  lines (LF). No ferry alert seen: how a ferry cancelled for the weather is
  announced is not known yet (route-wide alert expected).
- **Headsigns**: in capitals with the route first ("1 SPRING GARDEN TO
  MUMFORD TERM", "320 DOWNTOWN HFX VIA BRIDGE TERM"), in the feed's
  trip_properties and at Transitous: title-cased (`titleCaseHeadsigns`), the
  route dropped, "Term"/"Hfx"/"Dart" spelled out (`NETWORK.tidyHeadsign`).
- **The decoder** (`src/api/gtfsRealtime.js`) is the sisters' one,
  cross-checked against `gtfs-realtime-bindings` 2.2.0; the TripProperties
  read is new here. Re-run such a check if you touch the wire-format code.
- **Transitous**: ids are `ca-Halifax-Transit_<stop_id>`
  (`ca-Halifax-Transit_10001`), real time included (left aside). Its trip ids
  (`20261230_23:57_ca-Halifax-Transit_4700484`) hold the day of service, the start of the
  trip and the trip_id of the feed; a station answers with the stop_ids of its bays. Usage policy:
  open-source non-commercial, User-Agent with a contact, stay light — keep
  the caches.
- **Politeness** (`src/api/http.js`): every request names the integration;
  a 429, a 5xx or no answer pauses that source (origin + path) for 1 minute
  doubling to 6 hours, never shorter than `Retry-After` (capped at 6 h);
  pauses run on the monotonic clock and are saved in `/data/pauses.json`
  dated on the wall clock; bodies are read up to 8 MB (errors 64 KB). Requests
  that fail together count once. All the stops share the pause of Transitous: a read it
  held back is made as soon as it ends, a stop refused waits 5, 10, 20 then 30 minutes
  and lets those refused less often go first (`retryAfter` in `src/api/transitous.js`). A feed
  "gone" (404, 410, a web page or an error document in its place whatever
  its Content-Type, a redirect loop past 3 hops, 401/403 of the open feed)
  pauses its source from the third read in a row: 5, 10, 30, then 60 min,
  kept in `/data` with its count, lifted when a feed is served again
  (`recordGone` / `recordHealthy`).
- **Cadence** (`src/devices/pollSchedule.js`, `feedMaxAgeMs`): a tick within
  a tenth of the interval, at most 5 s, is due (`readFloorMs`: 30 s -> 27 s);
  the TripUpdates cache lasts 1 s less (26 s at 30 s), so a tick let through
  always reads the network (no 60 s gap at the 30 s minimum).

## The board of a stop (`src/api/board.js`)

The feed alone said "no departure" at 8 % of the stops where a bus was due within the
hour (10 reads, evening of 2026-12-30). What holds the two sources together:

- **One bus, one departure.** `pairCalls` pairs each call of the feed with a call of
  the timetable: trip_id and day of service, then, for a trip_id the timetable does not
  have, the start time of the trip, the planned minute (when the feed gives `delay`), the
  nearest one of the route within 10 minutes. The calls of a loop are paired in order. A
  trip of after midnight dated by the calendar ("00:22" of the 31st for the "24:22" of the
  30th) is the same run (`sameDay`). `run` is the timetable's name of the bus,
  whichever source shows it, `planned` which of its calls: the scenes follow both.
- **A scheduled departure is hidden** when its run is cancelled, followed past the
  stop, or was given here a time that is now over (`lastSeen`).
- **A vehicle knows better than its copy** (`withoutCopies`): some feeds send a trip by its
  vehicle, late, and again at the schedule, without a `vehicle.id`. For the same trip, stop
  and `stop_sequence`, the update with a vehicle is the one shown.
- **The last stop a trip lists is its terminus**, unless the timetable has the trip
  leave from there. First and last are read by `stop_sequence`, not by the order of the feed.
- **A day without any bus** (`src/api/quietDays.js`): the timetable then says "nothing", as
  one not renewed. The periods without any departure of the whole network, out of
  `calendar.txt`, `calendar_dates.txt` and the times (`npm run update-stops`), tell them
  apart, up to the end of that GTFS only. When the 999 minutes reach into the next day,
  the timetable must know that day; a run of the feed planned in the period makes it void.
- **What is unknown is said** (`incomplete`, or an error with a `userMessage`), never
  "no departure": timetable down, run out, not covering today
  (`NETWORK.timetableLandmark` tells it from a quiet stop; not read, it tells nothing),
  route without a number.
- **The sisters share this code.** What differs is in `src/network.js`. Used here:
  `timetableLandmark`, `realtime.deadFeedSeconds` (30 min) and `realtime.routeId(stopTime)`
  (a trip sent without its route: the first word of its headsign).
- **One bus, one trip_id** (`realtime.originalTrip`, `withoutTakenOver` in
  `src/api/realtime.js`): a trip another bus takes over comes as "4697607_1" next to
  "4697607", left at the schedule, then cancelled.

## The scenes "departure approaching"

Gladys compares an event only with the fields **stored in the scene**
(`server/lib/scene/scene.triggers.js`): a field added to a trigger later matches every
value in the scenes made before, `required` or not. So `departure_approaching` never
gets a new field that splits its events: it stays "tracked live", and the choice is on
`departure_approaching_tracking`. `test/approaching.test.js` checks both against the
rule of the core.

## Conventions

- ES modules, Node >= 22, no runtime dependency besides the SDK. Do not add
  one without a strong reason (the 256 MB sandbox is why the GTFS-RT decoder is
  hand-written).
- Prettier decides formatting; ESLint decides the rest.
- Comments explain **why**, in full sentences, in English.
- Every user-visible string in the manifest, actions and widgets is bilingual
  (`{ en, fr }`); text features follow the `language` setting.
- **External ids, feature keys, manifest keys are forever**: Gladys keys the
  devices, their history, the scenes and the dashboards on them. The line ids
  of `src/network.js` (`alderney`, `woodside`) are feature keys.
- **Features follow the core model.** Every feature has a numeric `min` and
  `max` (0/0 for text, `src/devices/featureRange.js`), `read_only` and
  `has_feedback`: Gladys answers HTTP 422 otherwise
  (`test/helpers/coreFeature.js` checks every device kind). Every device
  carries `poll_frequency` and `should_poll: true`: Gladys 5.3 polls them,
  and `src/devices/refreshLoop.js` covers the devices created before.
- **Created devices** are rebuilt from their params (`stop_code`, `routes`,
  `station_id`): never rename those params.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json` / the manifest, nor the `docker_image` tag, by hand.
- **Changelog**: every user-visible change adds a line under
  `## [Unreleased]` in `CHANGELOG.md`.
- **Never commit a personal stop**: use network landmarks in examples and
  tests (Spring Garden Rd Before Queen St 8331, Barrington St At Scotia
  Square Bay 4 6108, Bridge Terminal 10001, Ferry Stop - Alderney 1074,
  Lemarchant St Before University Ave 7144 at Dalhousie, the test house).
- Tests never touch the network: `test/helpers/stubFetch.js` routes `fetch`.
  They do read the real `gtfs/` table: a regeneration that drops a landmark
  shows there.

## Roadmap ideas

- Vehicle positions (`gtfs.halifax.ca/realtime/Vehicle/VehiclePositions.pb`),
  if a "where is my bus" feature is wanted.
- Check a ferry alert when one comes (none on 2026-12-20) and whether the
  ferries are in the TripUpdates by day (not seen at night).
- Ask the Transitous team for an explicit OK before the integration gets many
  users (their policy asks to be contacted for heavy use).
- Screenshots in the user documentation.
