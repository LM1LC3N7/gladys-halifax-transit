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
  stripe). Trademark notice ("Halifax Transit is a name and mark of the
  Halifax Regional Municipality; unofficial, not affiliated nor endorsed") in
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
  1,349 of 1,364 stop time updates; the 15 others are stops closed for
  construction and absent from the static GTFS (named by the alerts), which
  nobody can watch. A terminal (GTFS station, 10000-10010) stands for its bays.
- **Withdrawn feed** (the licence page warns of it): HTTP 404 or 410, or a
  web page (`text/html`) in place of a feed, is `FEED_GONE_MESSAGE` (status
  line: the feed is gone, with the hub link); after 3 reads the devices show
  999 / `Unknown`, never the last values (tested). A 404 does not pause the
  source: it is read again once a minute, a cheap request.
- **Rhythm**: TripUpdates rebuilt every 15 s (Last-Modified 04:46:31,
  04:46:46, 04:47:01 UTC): read once a minute by default, never under 30 s;
  alerts every 2 minutes.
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

- Mutants: `scripts/mutants.json` (50: the family's, London's JSON ones kept
  since the code stays, and 18 Halifax ones: alert titles and texts, stop
  names, HTTPS, brand, headsign words, ferry names, trip_properties,
  headsign route, web page, 404, attribution). Run them again after a change
  of a guard.
- Check a ferry alert when one comes, and the ferries in the TripUpdates by
  day.
- Regenerate `gtfs/` when the next GTFS (after 2027-02-21) adds stops.
