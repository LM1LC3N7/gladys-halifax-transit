# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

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

[Unreleased]: https://github.com/LM1LC3N7/gladys-halifax-transit/compare/v0.1.1...HEAD
[0.1.1]: https://github.com/LM1LC3N7/gladys-halifax-transit/releases/tag/v0.1.1
