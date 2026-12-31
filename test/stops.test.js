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
  buildQuiet,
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

test('a route id of the feed is looked up in the table only', () => {
  assert.equal(routeLabel('constructor'), null);
  assert.equal(routeLabel('toString'), null);
});

test('what a sister network says of its routes', (t) => {
  const own = { routeLabel: NETWORK.routeLabel, keepRouteZeros: NETWORK.keepRouteZeros };
  t.after(() => Object.assign(NETWORK, own));
  // Hamilton, Guelph: the table of the day first, then the one shipped.
  NETWORK.routeLabel = (id) => (id === '5829' ? '10' : null);
  assert.deepEqual(['5829', '29', 'nope'].map(routeLabel), ['10', '29', null]);
  // Rome: "05" and "5" are two lines.
  NETWORK.keepRouteZeros = true;
  assert.equal(normalizeRoute(' 05b '), '05B');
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
  const { stops, shared } = buildStops(rows, (row) => row.stop_name);
  assert.deepEqual(stops, [
    // No common parent: two places, two stops.
    ['0513-X', 'WOODROFFE / STRANDHERD', 45.27, -75.75, ['X'], ['X']],
    ['0513-Y', 'STRANDHERD / WOODROFFE', 45.27, -75.75, ['Y'], ['Y']],
    ['3009', 'RIDEAU', 45.4262, -75.6917, ['S', 'A', 'B'], ['S']],
  ]);
  assert.deepEqual(shared, { '0513': ['0513-X', '0513-Y'] });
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

test('a new GTFS changes no key of the table and drops no stop', () => {
  const header = 'stop_id,stop_code,stop_name,stop_lat,stop_lon,parent_station';
  const first = buildStops(
    parseCsv(
      [
        header,
        '7,100,Alone,45.1,-75.1,',
        '8,200,East,45.2,-75.2,',
        '9,200,West,45.3,-75.3,',
        '10,300,Closed,45.4,-75.4,',
      ].join('\n'),
    ),
    (row) => row.stop_name,
  );
  const rows = parseCsv(
    [
      header,
      // A new code; a new name.
      '7,71000,Alone renamed,45.1,-75.1,',
      // Two descriptions of one stop, the new one first.
      '8_merged_22,72000,East new,45.2,-75.2,',
      '8_merged_11,200,East,45.2,-75.2,',
      // New stops: two with a code of the table, one with its own.
      '11,100,Other,45.5,-75.5,',
      '12,200,Third,45.6,-75.6,',
      '13,73000,New,45.7,-75.7,',
    ].join('\n'),
  );
  const second = buildStops(rows, (row) => row.stop_name, new Set(), first);
  assert.deepEqual(second.stops, [
    ['100', 'Alone renamed', 45.1, -75.1, ['7'], ['7']],
    ['100-11', 'Other', 45.5, -75.5, ['11'], ['11']],
    ['200-8', 'East', 45.2, -75.2, ['8', '8_merged_22', '8_merged_11'], ['8_merged_11']],
    // Not in the GTFS any more: as they were.
    ['200-9', 'West', 45.3, -75.3, ['9'], ['9']],
    ['200-12', 'Third', 45.6, -75.6, ['12'], ['12']],
    ['300', 'Closed', 45.4, -75.4, ['10'], ['10']],
    ['73000', 'New', 45.7, -75.7, ['13'], ['13']],
  ]);
  assert.deepEqual(second.shared, { 100: ['100-11'], 200: ['200-8', '200-9', '200-12'] });
  // The table it starts from is left alone.
  assert.deepEqual(first.shared, { 200: ['200-8', '200-9'] });
  // Run again, nothing moves; with other merged ids, the former ones go.
  const again = (next) => buildStops(next, (row) => row.stop_name, new Set(), second).stops;
  assert.deepEqual(again(rows), second.stops);
  const later = again(parseCsv(`${header}\n8_merged_33,72000,East,45.2,-75.2,`));
  assert.deepEqual(later[2], ['200-8', 'East', 45.2, -75.2, ['8', '8_merged_33'], ['8_merged_33']]);
});

test('a platform added to a station of the table joins it, whatever its code', () => {
  const station = [
    'stop_id,stop_code,stop_name,stop_lat,stop_lon,location_type,parent_station',
    'S,10001,Terminal,44.1,-63.1,1,',
    'A,7601,Bay 1,44.11,-63.1,0,S',
    'B,,Bay 2,44.12,-63.1,0,S',
    'T,10002,Other terminal,44.5,-63.5,1,',
    'C,7701,Other bay,44.51,-63.5,0,T',
    // Two platforms of a parent that has no code.
    'P,4000,Platform 1,45.1,-75.1,0,U',
    'Q,4000,Platform 2,45.1,-75.1,0,U',
  ];
  const build = (lines, known) =>
    buildStops(parseCsv(lines.join('\n')), (row) => row.stop_name, new Set(), known);
  const of = (table) => Object.fromEntries(table.stops.map(([key, , , , ...ids]) => [key, ids]));
  const first = build(station);
  assert.deepEqual(of(first), {
    4000: [['P', 'Q'], ['U']],
    7601: [['A'], ['A']],
    7701: [['C'], ['C']],
    10001: [['S', 'A', 'B'], ['S']],
    10002: [['T', 'C'], ['T']],
  });
  assert.deepEqual(build(station, first), first);

  const second = build(
    [
      ...station,
      // Without a code, with the code of its station, with its own.
      'D,,Bay 3,44.13,-63.1,0,S',
      'E,10001,Bay 4,44.14,-63.1,0,S',
      'F,7605,Bay 5,44.15,-63.1,0,S',
      // The code of the platforms next to it.
      'R,4000,Platform 3,45.1,-75.1,0,U',
      // An entrance is no platform; the code alone does not make a stop a platform.
      'G,,Entrance,44.16,-63.1,2,S',
      'H,10001,Far away,46,-60,0,',
    ],
    first,
  );
  assert.deepEqual(of(second), {
    4000: [['P', 'Q', 'R'], ['U']],
    7601: [['A'], ['A']],
    7605: [['F'], ['F']],
    7701: [['C'], ['C']],
    10001: [['S', 'A', 'B', 'D', 'E', 'F'], ['S']],
    '10001-H': [['H'], ['H']],
    10002: [['T', 'C'], ['T']],
  });
  assert.deepEqual(second.shared, { 10001: ['10001-H'] });
  assert.equal(second.stops.find(([key]) => key === '10001')[1], 'Terminal');

  // A bay given a code later is a stop too; one moved to the other station leaves the
  // first; one closed stays, the feed may still name it.
  const third = of(
    build(
      station
        .filter((line) => !line.startsWith('C,'))
        .map((line) => line.replace('B,,Bay 2', 'B,7602,Bay 2').replace('0,S', '0,T')),
      first,
    ),
  );
  assert.deepEqual(third, {
    4000: [['P', 'Q'], ['U']],
    7601: [['A'], ['A']],
    7602: [['B'], ['B']],
    7701: [['C'], ['C']],
    10001: [['S'], ['S']],
    10002: [['C', 'T', 'A', 'B'], ['T']],
  });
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
  for (const path of ['gtfs/stops.json', 'gtfs/routes.json', 'gtfs/quiet.json']) {
    assert.equal(JSON.parse(read(path)).terms, url, `${path} lacks the terms field`);
  }
  assert.ok(read('scripts/update-stops.mjs').includes('NETWORK.gtfs.termsUrl'));
});

test('the periods without any service, out of the calendar of the GTFS', () => {
  const week = (days) =>
    Object.fromEntries(
      ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map(
        (day, index) => [day, days[index]],
      ),
    );
  const service = (service_id, days, start_date, end_date) => ({
    service_id,
    ...week(days),
    start_date,
    end_date,
  });
  const change = (date, service_id, exception_type) => ({ date, service_id, exception_type });
  const calendar = [
    service('week', '1111100', '20261221', '20270115'),
    service('weekend', '0000011', '20261221', '20270115'),
    // On the calendar, without any trip: no bus.
    service('empty', '1111111', '20261201', '20270131'),
  ];
  const trips = 'route_id,service_id,trip_id\n1,week,A\n1,weekend,B\n1,eve,C\n';
  const stopTimes = [
    '\uFEFFtrip_id,arrival_time,departure_time,stop_id',
    'A,06:10:00,06:11:00,1',
    'A,,,2',
    'A,25:20:00,25:20:00,3',
    'B, 7:00:00,07:00:30,1',
    'B,23:00:00,23:00:00,3',
    'C,05:00:00,05:00:00,1',
    'C,27:26:00,27:25:00,3',
    'UNKNOWN,01:00:00,47:00:00,3',
    '',
  ].join('\r\n');
  const build = (exceptions, more = {}) =>
    buildQuiet({ calendar, exceptions, trips, stopTimes, timeZone: 'America/Toronto', ...more });
  const quiet = build([
    change('20261225', 'week', '2'),
    // The evening before runs late: until 03:26 on January 1.
    change('20261231', 'week', '2'),
    change('20261231', 'eve', '1'),
    change('20270101', 'week', '2'),
    // Two days in a row, and the day before them runs late too.
    change('20270108', 'eve', '1'),
    change('20270109', 'weekend', '2'),
    change('20270110', 'weekend', '2'),
  ]);
  assert.deepEqual(quiet, {
    // What comes after January 15 is not said: no day of it is quiet.
    until: '20270131',
    periods: [
      { days: ['20261225'], from: '2026-12-25T06:20:00.000Z', to: '2026-12-26T12:00:00.000Z' },
      { days: ['20270101'], from: '2027-01-01T08:26:00.000Z', to: '2027-01-02T12:00:00.000Z' },
      {
        days: ['20270109', '20270110'],
        from: '2027-01-09T08:26:00.000Z',
        to: '2027-01-11T11:10:00.000Z',
      },
    ],
  });
  // A GTFS of calendar_dates.txt only, across the night the clocks go forward (March 14).
  const dates = ['20270313', '20270315'].map((date) => change(date, 'week', '1'));
  assert.deepEqual(build(dates, { calendar: [] }), {
    until: '20270315',
    periods: [
      { days: ['20270314'], from: '2027-03-14T06:20:00.000Z', to: '2027-03-15T10:10:00.000Z' },
    ],
  });
  // The times of March 14 count from 12 hours before its noon, 23:00 the day before.
  const spring = build(
    ['20270313', '20270314', '20270316'].map((date) => change(date, 'week', '1')),
    { calendar: [], stopTimes: 'trip_id,arrival_time,departure_time\nA,01:00:00,02:00:00' },
  );
  assert.equal(spring.periods[0].from, '2027-03-14T06:00:00.000Z');
  // Two timetables, a day apart.
  const apart = [
    service('week', '1111111', '20270101', '20270103'),
    service('weekend', '1111111', '20270105', '20270107'),
  ];
  assert.deepEqual(build([], { calendar: apart }).periods, [
    { days: ['20270104'], from: '2027-01-04T06:20:00.000Z', to: '2027-01-05T12:00:00.000Z' },
  ]);
  assert.deepEqual(build([], { calendar: [service('week', '1111111', '20270101', '20270107')] }), {
    until: '20270107',
    periods: [],
  });
});
