# Halifax Bus & Ferry for Gladys

External integration for [Gladys Assistant](https://gladysassistant.com) that
brings the buses and the harbour ferries of Halifax (Nova Scotia) into your
smart home, from the open data of the Halifax Regional Municipality:

- **next bus and ferry departures in real time** for every stop, completed with
  the timetable for those the municipality does not announce yet;
- **status of the two ferries** (Alderney and Woodside), from the service
  alerts.

**Nothing to configure, no key, no account:** the integration reads the
location of the house from Gladys and offers the closest stops in the
Discover tab, named the way people know them ("Halifax – Lemarchant St Before
University Ave (10A → …)").

**Contains information licenced under the Open Government Licence—Halifax**
([licence](https://data-hrm.hub.arcgis.com/pages/open-data-licence)).

**Unofficial**: not affiliated with, nor endorsed by, Halifax Transit or the
Halifax Regional Municipality. Halifax Transit is or may be a name and mark of
the Halifax Regional Municipality; no logo of theirs is used, and no displayed name
carries the brand (the licence grants no right to the names, crests, logos or
official marks of the information provider). "Halifax" in the names is the
city.

User documentation: [français](docs/fr.md) · [English](docs/en.md).

## What you get in Gladys

| Kind                  | Content                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| Devices               | one per stop (minutes to wait, route, summary), one for the ferries (status + message)                |
| Dashboard widgets     | departures board, ferry status                                                                        |
| Scene triggers        | departure approaching (1–15 min), tracked live or also scheduled, ferry disrupted / restored / notice |
| Scene actions         | read the next departures of a stop, read the status of a ferry                                        |
| Configuration buttons | find a stop by name                                                                                   |

Requires Gladys **5.3.0** or later.

## How it works

- **The stop table** (`gtfs/stops.json`, `gtfs/routes.json`, and the days without any
  service, `gtfs/quiet.json`) is generated
  from the static GTFS (`gtfs.halifax.ca/static/google_transit.zip`) by
  `npm run update-stops` and ships with the image. It answers the stop search
  and the "near my home" suggestions without any request. The stop code on
  the sign ("8331") is also the stop_id of the feeds; a terminal (a GTFS
  station, "10001" Bridge Terminal) stands for all its bays.
- **Departures**: the GTFS-Realtime TripUpdates
  (`gtfs.halifax.ca/realtime/TripUpdate/TripUpdates.pb`, open, no key, HTTPS),
  read once a minute for every watched stop at once (at the 30 s minimum,
  about every 30 s, never under 26 s). Same
  stop, trip and route ids as the static GTFS. Some trips come twice, the
  second time with an empty trip descriptor and the trip named only in its
  `trip_properties`: they are one departure, whose route is read from the
  headsign when the feed omits it.
  The ferries are not in it (10 reads, 2026-12-30 from 19:20 to 23:22): only the
  timetable has them.
- **The timetable** completes them (`src/api/board.js`), marked "~": one bus is one
  departure, paired by trip_id. It comes from
  [Transitous](https://transitous.org/sources/), one request per watched stop every
  half hour (48 a day; twice as many for the 11 terminals with several bays, asked again
  around when the station itself has nothing; up to four times that for a rare route
  filtered at a busy terminal). Not answering, or not covering today: the list is said incomplete, and
  an empty one unknown, never "no departure". 999 means no departure, neither
  tracked nor scheduled, in the next 999 minutes.
- **Ferry status**: the GTFS-Realtime service alerts
  (`gtfs.halifax.ca/realtime/Alert/Alerts.pb`) every 2 minutes. A header
  older than 10 minutes makes every ferry `Unknown`, with the cause as its
  message (a failed read from the third in a row). A ferry's stops are its
  terminals: an alert naming the route and a terminal is read by its effect
  (no service, reduced service, major delays) or its words ("cancelled",
  "suspended") like a route alert.
- **Stopped feed**: a TripUpdates header over 30 minutes old fails the read
  with a message (no stale board). A night without any trip shows the
  timetable, not an error.
- **Withdrawn feeds**: the municipality may remove a data set without notice. A 404, a
  410, a web page or an error document in place of a feed (whatever its Content-Type), a
  redirect loop, or an open feed refused (401, 403) shows as unknown on the devices after
  3 reads and 3 minutes (never the last values) and the status line says so; the feed is
  then read again after 5 minutes, 10, 30, then every hour, until it comes back.
- **Directions and stop descriptions**: the headsigns of the feed and the same timetable, kept for a day.
- **Politeness**: a User-Agent naming the integration, one read of each feed
  per interval whatever the number of stops, bodies bounded (8 MB), and a
  pause per source after a 429, a 5xx or no answer (1 minute doubling up to
  6 hours, `Retry-After` kept; requests that fail together count once), saved in
  `/data/pauses.json`.

## Development

```bash
npm install
npm test               # node --test, no network access
npm run lint           # ESLint
npm run format:check   # Prettier, as the CI runs it
npm run update-stops   # regenerate gtfs/ from the static GTFS
node scripts/mutants.mjs   # the mutants of scripts/mutants.json, each must fail a test
npx github:GladysAssistant/integration-store .   # store admission checks
```

The project follows the official
[integration template](https://github.com/GladysAssistant/integration-template-js):
Node 22+, ES modules, the Gladys SDK as the only runtime dependency, a Docker
image published to GHCR by the Release workflow. It shares its code with
[gladys-london-transit](https://github.com/LM1LC3N7/gladys-london-transit),
[gladys-hamilton-transit](https://github.com/LM1LC3N7/gladys-hamilton-transit),
[gladys-mississauga-transit](https://github.com/LM1LC3N7/gladys-mississauga-transit),
[gladys-stm](https://github.com/LM1LC3N7/gladys-stm) and the other Canadian
networks: the network lives in `src/network.js`. See [CLAUDE.md](CLAUDE.md)
for the architecture and the conventions.

### Publishing a version

1. In GitHub: **Actions → Release → Run workflow**. It bumps the version
   everywhere, rolls the changelog, tags, builds the multi-arch image
   (`linux/amd64`, `linux/arm64`) and creates the GitHub Release.
2. The first time only: make the GHCR package **public**
   (`github.com/LM1LC3N7/gladys-halifax-transit/pkgs/container/gladys-halifax-transit`
   → Package settings → Change visibility). The store refuses an image it
   cannot pull.
3. Add the topic `gladys-assistant-integration` to the repository: the store
   indexer picks the integration up within the hour.

## Data and licences

- Stop list, real time and alerts: published by the Halifax Regional
  Municipality on its
  [open data hub](https://data-hrm.hub.arcgis.com/pages/open-data-downloads#halifax_transit)
  ("Transit Static Scheduling Data", "Transit Real-Time Scheduling Data").
  Contains information licenced under the Open Government Licence—Halifax:
  https://data-hrm.hub.arcgis.com/pages/open-data-licence (version 1.0,
  based on the Open Government Licence – Canada 2.0: worldwide, royalty-free,
  perpetual, non-exclusive licence to copy, modify, publish and distribute,
  commercial use included; attribution required; no right to the names,
  crests, logos or official marks of the provider; no endorsement implied;
  provided "as is"; data sets may be added, deleted or modified without
  notice).
- Timetable, directions and stop descriptions:
  [Transitous](https://transitous.org/sources/) (free community service; the
  integration sends a User-Agent naming it, keeps a timetable half an hour and a
  description a day).

- Code: Apache License 2.0. Parts of `src/devices/` are adapted from
  [prohand/gladys-transport-commun-lyonnais](https://github.com/prohand/gladys-transport-commun-lyonnais)
  (Apache-2.0), see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
