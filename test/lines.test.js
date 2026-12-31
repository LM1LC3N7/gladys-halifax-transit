// -----------------------------------------------------------------------------
// The ferry status, from the GTFS-Realtime service alerts (Alert/Alerts.pb).
// -----------------------------------------------------------------------------

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearLineStatusMemory,
  classifyAlert,
  fetchLineStatus,
  boundMessage,
  isActive,
  MAX_MESSAGE,
  LINE_STATUS,
  parseAlerts,
  pickText,
} from '../src/api/lines.js';
import { clearRealtimeCache } from '../src/api/realtime.js';
import { decodeAlerts } from '../src/api/gtfsRealtime.js';
import { normalizeConfig } from '../src/config.js';
import { NETWORK } from '../src/network.js';
import { alertsFeed, lineAlert, routeOf } from './helpers/fixtures.js';
import { restoreFetch, stubFetch } from './helpers/stubFetch.js';

const NOW_MS = 1_760_100_000_000;
const NOW = NOW_MS / 1000;
const ALERTS = new URL(NETWORK.realtime.alertsUrl).pathname;

const feedAt = (alerts) => alertsFeed(alerts, NOW);
const statuses = (status) => Object.fromEntries(status.lines.map((line) => [line.id, line.status]));
const read = (alerts, language = 'en') =>
  parseAlerts(decodeAlerts(alertsFeed(alerts)), { language, now: NOW_MS });

beforeEach(() => {
  clearRealtimeCache();
  clearLineStatusMemory();
});
afterEach(() => restoreFetch());

test('no alert: every line runs normally', () => {
  const status = read([]);
  assert.ok(status.lines.every((line) => line.status === LINE_STATUS.NORMAL && !line.message));
  assert.deepEqual(
    status.lines.map((line) => line.id),
    NETWORK.lines.map((line) => line.id),
  );
});

test('a line alert disrupts its line only, with its message', () => {
  const status = read([lineAlert('alderney')], 'fr');
  assert.equal(statuses(status).alderney, LINE_STATUS.DISRUPTED);
  assert.equal(statuses(status).woodside, LINE_STATUS.NORMAL);
  // No French text: the English one rather than nothing.
  assert.equal(
    status.lines.find((line) => line.id === 'alderney').message,
    'Alderney ferry cancelled due to weather.',
  );
});

test('accessibility and future alerts leave the line running', () => {
  const status = read([
    // An elevator: an accessibility issue.
    lineAlert('woodside', 'Elevator out of service', { effect: 11 }),
    // Next weekend's closure, announced today.
    lineAlert('alderney', 'Weekend closure', {
      activePeriods: [{ start: NOW + 86_400 * 5, end: NOW + 86_400 * 6 }],
    }),
  ]);
  assert.ok(status.lines.every((line) => line.status === LINE_STATUS.NORMAL));
});

test('a ferry alert naming a terminal is read by its effect and words (review r1, M2)', () => {
  // Every live alert of the feed names a route AND a stop, with OTHER_EFFECT
  // (7). A ferry's stops are its terminals: a terminal out of service is the
  // crossing out of service.
  const closed = lineAlert('woodside', 'Ferry Stop - Woodside closed for construction.', {
    effect: 7, // OTHER_EFFECT
    severity: 3,
    informedEntities: [{ routeId: routeOf('woodside'), stopId: '1075' }],
  });
  const status = read([closed]);
  assert.equal(statuses(status).woodside, LINE_STATUS.NOTICE);
  assert.equal(
    status.lines.find((line) => line.id === 'woodside').message,
    'Ferry Stop - Woodside closed for construction.',
  );
  assert.equal(statuses(status).alderney, LINE_STATUS.NORMAL);
  // NO_SERVICE at the terminal: the ferry is disrupted (the review's case).
  const noService = lineAlert('alderney', 'No service at Alderney terminal.', {
    effect: 1,
    severity: 3,
    informedEntities: [{ routeId: 'FerD', stopId: '1074' }],
  });
  assert.equal(statuses(read([noService])).alderney, LINE_STATUS.DISRUPTED);
  // OTHER_EFFECT, but the words say the crossings are cancelled.
  for (const text of [
    'Alderney ferry cancelled due to weather',
    'Woodside Ferry: 7:15 crossing canceled',
    'Ferry service suspended (high winds)',
    'Cancellations on the Alderney ferry',
    'The Alderney ferry is not running',
    'No service on the Alderney ferry',
  ]) {
    const alert = lineAlert('alderney', text, {
      effect: 7,
      severity: 3,
      informedEntities: [{ routeId: 'FerD', stopId: '1073' }],
    });
    assert.equal(statuses(read([alert])).alderney, LINE_STATUS.DISRUPTED, text);
  }
  // A route-wide alert of the same line still wins over the stop notice.
  const both = read([closed, lineAlert('woodside', 'No Woodside ferry today.')]);
  assert.equal(statuses(both).woodside, LINE_STATUS.DISRUPTED);
  assert.equal(
    both.lines.find((line) => line.id === 'woodside').message,
    'No Woodside ferry today.',
  );
  // The words never disrupt a ferry an alert does not name.
  const bus = lineAlert('woodside', 'Route 10 trips cancelled', {
    effect: 7,
    informedEntities: [{ routeId: '10', stopId: '1075' }],
  });
  assert.equal(statuses(read([bus])).woodside, LINE_STATUS.NORMAL);
  // The sisters' rule, kept in the code: a stop alert leaves the line alone.
  const sisters = parseAlerts(decodeAlerts(alertsFeed([closed])), {
    language: 'en',
    now: NOW_MS,
    stopAlertsAsNotices: false,
  });
  assert.equal(statuses(sisters).woodside, LINE_STATUS.NORMAL);
});

test('the ferries are the GTFS routes FerD and FerW (review r1, M7)', () => {
  // Literal ids, read in the static GTFS of 2026-11 (route_type 4): a typo in
  // src/network.js would leave the ferries "Normal" forever.
  assert.deepEqual(
    NETWORK.lines.map((line) => [line.id, line.routeIds]),
    [
      ['alderney', ['FerD']],
      ['woodside', ['FerW']],
    ],
  );
  const status = read([
    {
      effect: 1,
      informedEntities: [{ routeId: 'FerD' }],
      headerText: [{ text: 'No Alderney ferry', language: 'en' }],
    },
    {
      effect: 6,
      informedEntities: [{ routeId: 'FerW' }],
      headerText: [{ text: 'Woodside on a holiday schedule', language: 'en' }],
    },
  ]);
  assert.deepEqual(statuses(status), {
    alderney: LINE_STATUS.DISRUPTED,
    woodside: LINE_STATUS.NOTICE,
  });
  // Nothing of the network's own fields leaks into a published line.
  assert.ok(
    status.lines.every(
      (line) => !('terminalsOnly' in line) && !('routeIds' in line) && !('words' in line),
    ),
  );
});

test('a detour is a notice, the worst status wins, messages of that status only', () => {
  const status = read([
    lineAlert('alderney', 'Ferries run on a modified schedule.', { effect: 6 }),
    lineAlert('woodside', 'Woodside ferry: reduced service.', { effect: 4 }),
    lineAlert('woodside', 'No Woodside ferry after 18:00.'),
  ]);
  assert.equal(statuses(status).alderney, LINE_STATUS.NOTICE);
  const ferry = status.lines.find((line) => line.id === 'woodside');
  assert.equal(ferry.status, LINE_STATUS.DISRUPTED);
  assert.equal(ferry.message, 'No Woodside ferry after 18:00.');
});

test('helpers: texts, periods, effects', () => {
  const texts = [
    { text: 'Hello', language: 'en-CA' },
    { text: 'Bonjour', language: 'fr' },
  ];
  assert.equal(pickText(texts, 'fr'), 'Bonjour');
  assert.equal(pickText(texts, 'en'), 'Hello');
  assert.equal(pickText([{ text: 'Only' }], 'fr'), 'Only');
  assert.equal(pickText(undefined, 'fr'), '');
  assert.equal(isActive({ activePeriods: [] }, NOW), true);
  assert.equal(isActive({ activePeriods: [{ start: NOW - 10 }] }, NOW), true);
  assert.equal(isActive({ activePeriods: [{ end: NOW - 10 }] }, NOW), false);
  assert.equal(classifyAlert({ effect: 3 }), LINE_STATUS.DISRUPTED);
  assert.equal(classifyAlert({ effect: 7, severity: 4 }), LINE_STATUS.DISRUPTED);
  assert.equal(classifyAlert({ effect: 7 }), LINE_STATUS.NOTICE);
});

test('a title giving only a stop number gives way to the description, on one line', async () => {
  const described = (lineId, title, description, stopId) =>
    lineAlert(lineId, title, {
      effect: 7, // OTHER_EFFECT, as the feed writes its closures
      informedEntities: [{ routeId: routeOf(lineId), ...(stopId ? { stopId } : {}) }],
      descriptionText: description === null ? [] : [{ text: description, language: 'en' }],
    });
  stubFetch({
    [ALERTS]: feedAt([
      described(
        'woodside',
        'Stop Closure @ 1075',
        'Stop Closure for Stops Ferry Stop - Woodside (1075)\nDate Effective: Immediate\n',
        '1075',
      ),
      // A title saying more is kept, flattened.
      described('alderney', 'Alderney ferry\non a holiday schedule', 'Long text.'),
    ]),
  });
  const status = await fetchLineStatus(normalizeConfig(), { now: NOW_MS });
  const message = (id) => status.lines.find((line) => line.id === id).message;
  assert.equal(
    message('woodside'),
    'Stop Closure for Stops Ferry Stop - Woodside (1075) Date Effective: Immediate',
  );
  assert.equal(message('alderney'), 'Alderney ferry on a holiday schedule');
  assert.equal(statuses(status).woodside, LINE_STATUS.NOTICE);
});

test('the status is read from the open alerts feed, without a key', async () => {
  const calls = stubFetch({ [ALERTS]: feedAt([lineAlert('alderney')]) });
  const status = await fetchLineStatus(normalizeConfig(), { now: NOW_MS });
  assert.equal(statuses(status).alderney, LINE_STATUS.DISRUPTED);
  assert.equal(calls[0].url, NETWORK.realtime.alertsUrl);
  // Some operators refuse a strict protobuf Accept header (HTTP 406): */* is kept.
  assert.match(calls[0].headers.Accept, /\*\/\*/);
  // The protobuf feed, as fresh as the TripUpdates (src/network.js).
  assert.match(calls[0].url, /Alerts\.pb$/);
});

test('only the generic titles give way, and only when every title is one', () => {
  const tidy = (titles, description = 'What happens.') =>
    NETWORK.realtime.tidyAlerts({
      timestamp: 1,
      alerts: [
        {
          headerText: titles.map((text) => ({ text, language: 'en' })),
          descriptionText: [{ text: description, language: 'en' }],
        },
      ],
    }).alerts[0].headerText[0].text;
  assert.equal(tidy(['Stop Closure @ 8823']), 'What happens.');
  assert.equal(tidy(['STOP CLOSURE @8823']), 'What happens.');
  assert.equal(tidy(['detour']), 'What happens.');
  // A title saying more is kept, as written.
  assert.equal(
    tidy(['Stop closure Coburg Rd Before Lilac St (6451) is closed for construction']),
    'Stop closure Coburg Rd Before Lilac St (6451) is closed for construction',
  );
  assert.equal(
    tidy(['4 Universities Outbound is on detour']),
    '4 Universities Outbound is on detour',
  );
  // A mix keeps its titles.
  assert.equal(tidy(['Detour', 'Detour on Robie St']), 'Detour');
  // A blank description does not replace a title.
  assert.equal(tidy(['Stop Closure @ 8823'], ' \r\n '), 'Stop Closure @ 8823');
  // A huge text is cut before the regular expressions run.
  assert.ok(tidy(['DETOUR'], 'x '.repeat(100_000)).length <= 2_000);
});

test('the messages of one line are told apart, not run together', () => {
  const status = read([
    lineAlert('alderney', 'The following stops will be closed: A'),
    lineAlert('alderney', 'The following stops will be closed: B'),
  ]);
  assert.equal(
    status.lines.find((line) => line.id === 'alderney').message,
    'The following stops will be closed: A · The following stops will be closed: B',
  );
});

test('the real-time feeds are read in HTTPS from the municipal server', async () => {
  assert.match(NETWORK.realtime.alertsUrl, /^https:\/\/gtfs\.halifax\.ca\/realtime\//);
  assert.match(NETWORK.realtime.tripUpdatesUrl, /^https:\/\/gtfs\.halifax\.ca\/realtime\//);
  const calls = stubFetch({ [ALERTS]: feedAt([]) });
  await fetchLineStatus(normalizeConfig(), { now: NOW_MS });
  assert.equal(new URL(calls[0].url).protocol, 'https:');
});

test('the message of a line is bounded, cut at a word', () => {
  const long = Array.from({ length: 4000 }, (_, index) => `word${index}`).join(' ');
  const status = read([lineAlert('alderney', long)]);
  const message = status.lines.find((line) => line.id === 'alderney').message;
  assert.ok(message.length <= MAX_MESSAGE, `length ${message.length}`);
  assert.ok(message.length > MAX_MESSAGE - 20);
  assert.ok(message.endsWith('…'));
  assert.match(message.slice(0, -1), /word\d+$/);
  assert.equal(boundMessage('short'), 'short');
  assert.equal(boundMessage('x'.repeat(MAX_MESSAGE)), 'x'.repeat(MAX_MESSAGE));
  assert.equal(boundMessage('x'.repeat(MAX_MESSAGE + 1)).length, MAX_MESSAGE);
});

const words = (id, header, description = '', informedEntities = undefined) =>
  lineAlert(id, header, {
    effect: 7,
    severity: 3,
    descriptionText: [{ text: description, language: 'en' }],
    informedEntities: informedEntities ?? [{ routeId: routeOf(id), stopId: '1075' }],
  });

test('the Woodside ferry too: an alert at its terminal that stops it is a disruption', () => {
  const status = statuses(read([words('woodside', 'Woodside ferry: service suspended')]));
  assert.deepEqual(status, { alderney: LINE_STATUS.NORMAL, woodside: LINE_STATUS.DISRUPTED });
});

test('a notice of the service back is a notice, whatever was cancelled before', () => {
  for (const [header, description] of [
    ['Alderney ferry service has resumed', 'The 7:15 crossing was cancelled.'],
    ['Ferry service resumed', 'Earlier cancellations are over.'],
    ['Alderney ferry back to normal after the wind', 'Cancelled crossings: 7:15, 7:30.'],
    ['Alderney ferry: back in service', 'It was suspended due to high winds.'],
    ['Alderney ferry is no longer suspended', ''],
    ['Ferry update', 'Cancelled trips earlier today. Service has now been restored.'],
  ]) {
    const status = statuses(read([words('alderney', header, description)]));
    assert.equal(status.alderney, LINE_STATUS.NOTICE, header);
  }
  // Still to come: stopped for now.
  for (const [header, description] of [
    ['Alderney ferry suspended', 'No crossing until service has resumed.'],
    ['Alderney ferry cancelled', 'We will let you know once service has been restored.'],
    ['Alderney ferry not running', 'It is expected back in service at 5 pm.'],
  ]) {
    const status = statuses(read([words('alderney', header, description)]));
    assert.equal(status.alderney, LINE_STATUS.DISRUPTED, header);
  }
});

test('an alert that names no route nor stop reaches the ferry its words name', () => {
  const of = (header, entities = []) =>
    Object.values(statuses(read([words('alderney', header, '', entities)])));
  const { NORMAL, NOTICE, DISRUPTED } = LINE_STATUS;
  assert.deepEqual(of('Alderney ferry: holiday schedule'), [NOTICE, NORMAL]);
  assert.deepEqual(of('Woodside Ferry cancelled due to fog'), [NORMAL, DISRUPTED]);
  assert.deepEqual(of('Ferries: holiday schedule', [{ agencyId: 'HT' }]), [NOTICE, NOTICE]);
  assert.deepEqual(of('Ferry service cancelled'), [DISRUPTED, DISRUPTED]);
  // Not about a ferry, or about something the entities name.
  assert.deepEqual(of('Holiday schedule'), [NORMAL, NORMAL]);
  assert.deepEqual(of('Detour near Alderney Dr'), [NORMAL, NORMAL]);
  assert.deepEqual(of('Bay closed at Woodside Ferry', [{ stopId: '6087' }]), [NORMAL, NORMAL]);
  assert.deepEqual(of('Detour at Woodside Ferry', [{ routeId: '60' }]), [NORMAL, NORMAL]);
});

test('an alert about both ferries tells one from the other', () => {
  const { NOTICE, DISRUPTED } = LINE_STATUS;
  const both = [{ routeId: 'FerD' }, { routeId: 'FerW' }];
  for (const [header, description, expected] of [
    ['Alderney has resumed. Woodside is cancelled.', '', [NOTICE, DISRUPTED]],
    ['Woodside ferry suspended', 'Alderney service has resumed.', [NOTICE, DISRUPTED]],
    ['Ferry update', 'Alderney is cancelled; Woodside is back in service', [DISRUPTED, NOTICE]],
    ['Alderney has resumed and Woodside is cancelled', '', [NOTICE, DISRUPTED]],
    ['Alderney ferry not running, but Woodside has resumed', '', [DISRUPTED, NOTICE]],
    ['Alderney and Woodside ferries cancelled', '', [DISRUPTED, DISRUPTED]],
    ['Alderney and Woodside ferries: service has resumed', 'Cancelled at 7:15.', [NOTICE, NOTICE]],
    // What names neither is about both.
    ['Alderney and Woodside ferries', 'Service suspended.', [DISRUPTED, DISRUPTED]],
    ['Alderney ferry: holiday schedule', 'Woodside is cancelled.', [NOTICE, DISRUPTED]],
  ]) {
    const status = statuses(read([words('alderney', header, description, both)]));
    assert.deepEqual([status.alderney, status.woodside], expected, `${header} ${description}`);
  }
  // The entities name a ferry its words do not: they are about it all the same.
  const one = words('alderney', 'Woodside Ferry: 7:15 crossing cancelled');
  assert.equal(statuses(read([one])).alderney, DISRUPTED);
});
