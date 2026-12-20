// -----------------------------------------------------------------------------
// The stop table (gtfs/) and the script that generates it.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import {
  fold,
  normalizeRoute,
  routeLabel,
  searchStops,
  stopByCode,
  stopsNear,
} from '../src/api/stops.js';
import {
  buildRoutes,
  buildStops,
  parseCsv,
  routeLabel as gtfsRouteLabel,
  zipEntries,
} from '../scripts/update-stops.mjs';
import { NETWORK, stopNameOf, tidyName } from '../src/network.js';

test('a stop code gives its name, its position and its GTFS stop_ids', () => {
  const stop = stopByCode('8331');
  assert.equal(stop.name, 'Spring Garden Rd Before Queen St');
  assert.deepEqual(stop.ids, ['8331']);
  assert.deepEqual(stop.query, ['8331']);
  assert.equal(stop.scheduleOnly, false);
  // The stop numbers have four digits, never padded.
  assert.equal(stopByCode('7144').name, 'Lemarchant St Before University Ave');
  assert.equal(stopByCode(' 7144 '), stopByCode('7144'));
  assert.equal(stopByCode('07144'), null);
  assert.equal(stopByCode('12a'), null);
  assert.equal(stopByCode('00000'), null);
  // The ferry stops are in the table.
  assert.equal(stopByCode('1074').name, 'Ferry Stop - Alderney');
  // A terminal (a GTFS station) stands for its bays: Bridge Terminal, 16 bays.
  const bridge = stopByCode('10001');
  assert.equal(bridge.name, 'Bridge Terminal');
  assert.equal(bridge.ids.length, 17);
  assert.ok(bridge.ids.includes('7601') && bridge.ids.includes('7616'));
  assert.deepEqual(bridge.query, ['10001']);
});

test('route ids become the labels riders use', () => {
  assert.equal(routeLabel('29'), '29');
  assert.equal(routeLabel('10A'), '10A');
  assert.equal(routeLabel('320'), '320');
  // The two ferries have ids of their own in the GTFS.
  assert.equal(routeLabel('FerD'), 'Alderney Ferry');
  assert.equal(routeLabel('FerW'), 'Woodside Ferry');
  assert.equal(routeLabel('nope'), null);
  assert.equal(routeLabel(''), null);
  assert.equal(normalizeRoute(' 029 '), '29');
  assert.equal(normalizeRoute('0'), '0');
  assert.equal(normalizeRoute('45a'), '45A');
});

test('the stops near a point come closest first, within the radius', () => {
  // Lemarchant St Before University Ave.
  const near = stopsNear({ lat: 44.637, lon: -63.5905 }, 350);
  assert.ok(near.length > 1);
  assert.ok(near.every((stop) => stop.distance <= 350));
  assert.deepEqual(
    near.map((stop) => stop.distance),
    [...near.map((stop) => stop.distance)].sort((a, b) => a - b),
  );
  assert.equal(near[0].code, '7144');
});

test('the search matches every word of the query, or the code itself', () => {
  // Two stops of a crossing share a name, not a code.
  const codes = searchStops('quinpool beech').map((stop) => stop.code);
  assert.ok(codes.includes('8133') && codes.includes('8134'), codes.join());
  assert.equal(searchStops('8331')[0].code, '8331');
  assert.deepEqual(searchStops('   '), []);
  assert.equal(fold('Côte-des-Neiges'), 'cote des neiges');
});

test('the feed names, in capitals, read in mixed case; acronyms stay', () => {
  assert.equal(tidyName('ROBIE ST / CEDAR ST'), 'Robie St / Cedar St');
  // A name already in mixed case is the operator's choice (every one is).
  assert.equal(tidyName('Akerley Blvd At Civic 75'), 'Akerley Blvd At Civic 75');
  // The names end with the stop number, dropped (the device shows it apart);
  // a double space inside is one; a number inside the name stays.
  assert.equal(stopNameOf('Akerley Blvd At Civic 75 (6001)'), 'Akerley Blvd At Civic 75');
  assert.equal(stopNameOf('Ferry Stop -  Alderney (1074)'), 'Ferry Stop - Alderney');
  assert.equal(stopNameOf('Mumford Terminal'), 'Mumford Terminal');
  assert.equal(stopNameOf('Bridge Terminal Bay 1 (7601)'), 'Bridge Terminal Bay 1');
  assert.equal(stopByCode('6001').name, 'Akerley Blvd At Civic 75');
  // The ferries get their names; the buses keep their numbers.
  assert.equal(
    gtfsRouteLabel({
      route_id: 'FerW',
      route_short_name: 'FerW',
      route_long_name: 'Woodside Ferry',
    }),
    'Woodside Ferry',
  );
  assert.equal(
    gtfsRouteLabel({ route_id: '10A', route_short_name: '10A', route_long_name: 'Dalhousie' }),
    '10A',
  );
});

test('the CSV parser handles quotes, commas in fields and a byte order mark', () => {
  const rows = parseCsv('﻿stop_id,stop_name\r\n1,"Main St, ""North"""\n2,Plain\n');
  assert.deepEqual(rows, [
    { stop_id: '1', stop_name: 'Main St, "North"' },
    { stop_id: '2', stop_name: 'Plain' },
  ]);
});

test('the stop table groups the platforms of a station under its code', () => {
  const rows = parseCsv(
    [
      'stop_id,stop_code,stop_name,stop_lat,stop_lon,location_type,parent_station',
      'S,3009,RIDEAU,45.4262,-75.6917,1,',
      'A,3009,RIDEAU A,45.4261,-75.6916,0,S',
      'B,3009,RIDEAU B,45.4263,-75.6918,0,S',
      'E,,RIDEAU ENTRANCE,45.4263,-75.6918,2,S',
      'X,0513,WOODROFFE / STRANDHERD,45.27,-75.75,0,',
      'Y,0513,STRANDHERD / WOODROFFE,45.27,-75.75,0,',
      'Z,,NO CODE,45,-75,0,',
    ].join('\n'),
  );
  const stops = buildStops(rows, (row) => row.stop_name);
  assert.deepEqual(stops, [
    ['0513', 'WOODROFFE / STRANDHERD', 45.27, -75.75, ['X', 'Y'], ['X', 'Y']],
    ['3009', 'RIDEAU', 45.4262, -75.6917, ['S', 'A', 'B'], ['S']],
  ]);
  assert.equal(gtfsRouteLabel({ route_id: '1', route_short_name: '099' }), '99');
  // A network versioning its route_ids (ETS): the short name maps too.
  assert.deepEqual(
    buildRoutes([
      { route_id: '201-20786', route_short_name: '201' },
      { route_id: '201-20801', route_short_name: '201' },
      { route_id: '7', route_short_name: '7' },
    ]),
    { 7: '7', 201: '201', '201-20786': '201', '201-20801': '201' },
  );
  assert.equal(
    gtfsRouteLabel({ route_id: '2', route_short_name: '', route_long_name: 'Expo Line' }),
    'Expo Line',
  );
});

test('the ZIP reader finds a deflated file in an archive', () => {
  const name = Buffer.from('stops.txt');
  const content = Buffer.from('stop_id\n1\n');
  const data = deflateRawSync(content);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(content.length, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(content.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42);
  const centralOffset = local.length + name.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12);
  end.writeUInt32LE(centralOffset, 16);
  const zip = Buffer.concat([local, name, data, central, name, end]);
  const entries = zipEntries(zip);
  assert.equal(entries.get('stops.txt')().toString(), 'stop_id\n1\n');
  assert.throws(() => zipEntries(Buffer.alloc(40)), /Not a ZIP/);
});

test('the Open Government Licence – Halifax travels with the data and every text', async () => {
  const { readFileSync } = await import('node:fs');
  const url = NETWORK.gtfs.termsUrl;
  assert.equal(url, 'https://data-hrm.hub.arcgis.com/pages/open-data-licence');
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  for (const path of ['README.md', 'docs/en.md', 'docs/fr.md', 'THIRD_PARTY_NOTICES.md']) {
    assert.ok(read(path).includes(url), `${path} lacks the terms URL`);
  }
  for (const path of ['gtfs/stops.json', 'gtfs/routes.json']) {
    assert.equal(JSON.parse(read(path)).terms, url, `${path} lacks the terms field`);
  }
  assert.ok(read('scripts/update-stops.mjs').includes('NETWORK.gtfs.termsUrl'));
});
