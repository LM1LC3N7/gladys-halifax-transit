# Third-party notices

Halifax Bus & Ferry for Gladys (gladys-halifax-transit)
Copyright 2026 the gladys-halifax-transit contributors, Apache License 2.0
(see LICENSE).

## Code

This product includes software adapted from:

- gladys-transport-commun-lyonnais
  (https://github.com/prohand/gladys-transport-commun-lyonnais), licensed
  under the Apache License 2.0: src/devices/pollSchedule.js, stateCache.js,
  readings.js, featureRange.js, publish.js, refreshLoop.js, and the
  structure of index.js, src/devices/index.js, src/scenes/ and src/widgets/.
- integration-template-js
  (https://github.com/GladysAssistant/integration-template-js), licensed
  under the Apache License 2.0: the GitHub workflows, the release script, the
  Dockerfile and the lint configuration.
- gladys-london-transit (https://github.com/LM1LC3N7/gladys-london-transit),
  gladys-hamilton-transit, gladys-mississauga-transit, gladys-stm and their
  sister integrations, licensed under the Apache License 2.0: the rest of the
  code.

The only runtime dependency, @gladysassistant/integration-sdk, is licensed
under the Apache License 2.0.

## Data

Contains information licenced under the Open Government Licence—Halifax.
https://data-hrm.hub.arcgis.com/pages/open-data-licence

This product includes data derived from the static GTFS of Halifax Transit
(gtfs/stops.json, gtfs/routes.json, gtfs/quiet.json), published by the Halifax Regional
Municipality ("Transit Static Scheduling Data") under the Open Government
Licence—Halifax, version 1.0.

The information is licenced "as is", without warranty. Its use here does not
suggest any official status, nor that the Halifax Regional Municipality
endorses this software. No name, crest, logo or other official mark of the
information provider is used beyond naming the source of the data. The
municipality may add, delete or modify its data sets without notice.

Data sources (not distributed with this software), listed on the open data
hub (https://data-hrm.hub.arcgis.com/pages/open-data-downloads#halifax_transit):

- static GTFS (https://gtfs.halifax.ca/static/google_transit.zip);
- GTFS-Realtime trip updates and service alerts
  (https://gtfs.halifax.ca/realtime/TripUpdate/TripUpdates.pb,
  https://gtfs.halifax.ca/realtime/Alert/Alerts.pb), under the same licence;
- Transitous (https://transitous.org/sources/), community routing service
  built on the Halifax Transit timetables and OpenStreetMap
  (© OpenStreetMap contributors, ODbL).

## Trademarks

Halifax Transit is or may be a name and mark of the Halifax Regional Municipality; this
integration is unofficial, not affiliated with nor endorsed by Halifax Transit
or the Halifax Regional Municipality.
