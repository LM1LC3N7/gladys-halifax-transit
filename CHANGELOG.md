# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

### Added

- First version, derived from gladys-london-transit (the code base shared
  with gladys-hamilton-transit, gladys-mississauga-transit, gladys-stm and the
  other Canadian networks).
- Next departures of every bus and ferry stop of Halifax (Nova Scotia), in
  real time, without any key or account (GTFS-Realtime TripUpdates of the
  Halifax Regional Municipality, HTTPS).
- Status of the two harbour ferries (Alderney, Woodside), from the service
  alerts; an alert naming a stop of a route is a notice, never a disruption; a
  title giving only a stop number ("Stop Closure @ 8823") gives way to the
  description, on one line.
- A trip sent twice (the second time with an empty trip descriptor, the trip
  named in its `trip_properties`) is one departure; its headsign comes from
  the feed, its route from the headsign when the feed omits it.
- A feed withdrawn by the municipality (404, 410, a web page in its place)
  shows as unknown on the devices, never as the last values, and the status
  line says it is gone.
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

[Unreleased]: https://github.com/LM1LC3N7/gladys-halifax-transit/commits/main
