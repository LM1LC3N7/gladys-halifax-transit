# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [0.1.3] - 2026-12-31

### Fixed

- A short failure of the network no longer empties the devices, nor makes the scenes forget a bus
  on its approach. The devices show 999 or "Unknown" after about 3 minutes, three failed reads in
  a row at least; it was after three failed reads, one minute when the refresh interval is 30
  seconds. "Departure approaching" and "Departure approaching (choice)" forget the thresholds
  crossed meanwhile only after 5 minutes without a good read.
- "Line status changed" starts, once, for a line that went down or came back while the network was
  not answering, or while its alerts were too old, at the first good read. Such an event was lost
  after three failed reads, or as soon as the alerts were too old.
- Values Gladys refuses (it is restarting) are no longer taken for a failure of the network.

## [0.1.2] - 2026-12-31

### Security

- `ws` 8.23.4 in the lock (GHSA-rx28-c24h-x234, memory exhaustion through retained buffers;
  dependency of the integration SDK).

### Added

- The timetable (Transitous) completes the real time: the departures the municipality does
  not announce yet are listed too, marked "~". A stop no longer says "no departure" (999)
  when a bus is due in twenty minutes: 999 now means no departure, neither tracked nor
  scheduled. Each stop asks Transitous once every half hour.
- Scene trigger "Departure approaching (choice)": the choice of the departures that
  count, tracked live only or also scheduled. The scenes made with "Departure
  approaching" keep working unchanged, for the buses tracked live.
- Scene variables "Tracked live (yes/no)" and "Tracked or scheduled", for both
  triggers and for "Read the next departures", which also gets "Following one tracked
  live".

### Changed

- "Read the next departures", the widget and the devices give a scheduled departure
  when no tracked bus comes before it. The action fails when the list may miss the
  route asked for, instead of answering "0 departure".
- "Departure approaching" starts once per passage of a bus and number of minutes, even
  when the estimate swings (a loop that comes back starts it again); never for a bus
  already gone. An event Gladys refuses is sent once more.

### Fixed

- "No departure" (999) at 8 % of the stops where a bus was due within the hour.
- The ferry stops read "no departure" while the ferries ran: the feed of the municipality
  does not list them. Their timetable shows, marked "~".
- A bus ending its trip at the stop was listed as a departure.
- A timetable that does not answer or does not cover today is said: "(incomplete
  list)", or "departures unknown".
- A bus waiting at a stop, its arrival and its departure listed apart, is shown at the
  time it leaves.
- The logs hold neither the name of the house nor those of the stops.
- One listed departure in five was the double of another, and took the place of the next
  bus: the feed sends the next trips of a bus on a detour behind the name of that trip,
  and a trip taken over by another bus under a second name.
- A late bus could show at its scheduled time: the feed sends some trips again without
  their vehicle, at the schedule.
- A late bus whose trip another one takes over further on stays listed at the stops it
  still serves.
- An alert that says one ferry is back and the other cancelled is read ferry by ferry.
- Ferries: a notice that the service has resumed no longer reads as a disruption, and an
  alert that names neither a route nor a stop counts for the ferry its text names.
- `npm run update-stops`: a platform added to a terminal joins it, whatever its code.

## [0.1.1] - 2026-12-20

### Added

- First version, derived from gladys-london-transit (the code base shared
  with gladys-hamilton-transit, gladys-mississauga-transit, gladys-stm and the
  other Canadian networks).
- Next departures of every bus and ferry stop of Halifax (Nova Scotia), in
  real time, without any key or account (GTFS-Realtime TripUpdates of the
  Halifax Regional Municipality, HTTPS).
- Status of the two harbour ferries (Alderney, Woodside), from the service
  alerts; an alert naming a ferry and one of its terminals counts like an
  alert on the whole ferry (disrupted by its effect, or when its text says
  the crossings are cancelled or suspended); a title giving only a stop
  number ("Stop Closure @ 8823") gives way to the description, on one line.
  An alerts feed over 10 minutes old shows the ferries `Unknown` with the
  cause, and fails from the third read in a row.
- A trip sent twice (the second time with an empty trip descriptor, the trip
  named in its `trip_properties`) is one departure; its headsign comes from
  the feed, its route from the headsign when the feed omits it; a trip
  cancelled (or deleted) in either update is not shown.
- At the 30 s minimum, the feed is read about every 30 s, never a tick served
  the previous read; devices created together share one read.
- A real-time feed not updated for over 30 minutes shows no departure, with a
  message; a night without any trip stays "no departure".
- A feed withdrawn by the municipality (404, 410, a web page or an error
  document in its place, a redirect loop) or refused (401, 403) shows as
  unknown on the devices, never as the last values, and the status line says
  so; from the third read in a row it is read again after 5, 10, 30 minutes,
  then once an hour, until it comes back.
- The attribution of the Open Government Licence – Halifax on the status
  line, in the docs, the README and the notices; no displayed name carries
  the operator's brand.
- The closest stops suggested from the house location; stop search by name
  or number, in the stop list shipped with the image; a terminal stands for
  all its bays.
- Dashboard widgets, scene triggers and scene actions.
- A pause per source after a 429, a 5xx or no answer (1 minute doubling up to
  6 hours, `Retry-After` kept), saved in `/data`; bounded response bodies; the
  configuration read again on `connected` until Gladys answers.

[Unreleased]: https://github.com/LM1LC3N7/gladys-halifax-transit/compare/v0.1.3...HEAD
[0.1.3]: https://github.com/LM1LC3N7/gladys-halifax-transit/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/LM1LC3N7/gladys-halifax-transit/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/LM1LC3N7/gladys-halifax-transit/releases/tag/v0.1.1
