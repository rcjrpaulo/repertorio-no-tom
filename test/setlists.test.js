import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arrange,
  describeArrangement,
  easyShapes,
  originalKey,
  shapeKey,
  singerChoice,
  soundingKey,
} from '../src/domain/arrangement.js';
import { arrangeItem, duplicateSetlist, moveItem, songsOf, sortSetlists, timing } from '../src/domain/setlists.js';
import { formatDuration, formatTotal, parseDuration } from '../src/domain/time.js';

const makeSong = (id, changes = {}) => ({ id, title: id, key: 'G', capo: 0, seconds: 0, keys: [], ...changes });
const counter = () => {
  let n = 0;
  return () => `new${++n}`;
};

test('capo: the hand plays a lower shape and the song sounds higher', () => {
  // shape of G with the capo on fret 2 sounds A (G, G#, A)
  assert.equal(soundingKey('G', 2), 'A');
  // to sound Bb with the capo on fret 3 the hand plays G (Bb, A, Ab, G)
  assert.equal(shapeKey('Bb', 3), 'G');
  assert.equal(originalKey(makeSong('a', { capo: 2 })), 'A');
  assert.equal(originalKey(makeSong('a', { key: '' })), '');
});

test('as written, nothing moves', () => {
  assert.deepEqual(arrange(makeSong('a', { capo: 2 })), { key: 'A', capo: 2, shape: 'G', semitones: 0 });
});

test('another key moves the chords to the shape the hand plays', () => {
  const song = makeSong('a');
  // G to Bb: 3 semitones up
  assert.deepEqual(arrange(song, { key: 'Bb' }), { key: 'Bb', capo: 0, shape: 'Bb', semitones: 3 });
  // Bb with the capo on fret 3: the written chords serve
  assert.deepEqual(arrange(song, { key: 'Bb', capo: 3 }), { key: 'Bb', capo: 3, shape: 'G', semitones: 0 });
  // same sound, capo on fret 5: shape of D, 7 semitones above G
  assert.deepEqual(arrange(song, { capo: 5 }), { key: 'G', capo: 5, shape: 'D', semitones: 7 });
});

test('the name the person chose stays, and without a key nothing is transposed', () => {
  assert.equal(arrange(makeSong('a', { key: 'Gb' }), { key: 'F#' }).shape, 'Gb');
  assert.deepEqual(arrange(makeSong('a', { key: '', capo: 1 }), { key: 'C' }), {
    key: '',
    capo: 1,
    shape: '',
    semitones: 0,
  });
});

test('capo suggestions use open-chord shapes up to fret 7', () => {
  // Bb: A on fret 1, G on fret 3, E on fret 6; C would be fret 10 and D fret 8
  assert.deepEqual(easyShapes('Bb'), [
    { shape: 'A', capo: 1 },
    { shape: 'G', capo: 3 },
    { shape: 'E', capo: 6 },
  ]);
  // Cm: Am on fret 3; Em would be fret 8 and Dm fret 10
  assert.deepEqual(easyShapes('Cm'), [{ shape: 'Am', capo: 3 }]);
  assert.deepEqual(easyShapes(''), []);
  assert.equal(describeArrangement({ key: 'Bb', capo: 3, shape: 'G' }), 'tom Bb, capotraste na 3ª casa (forma de G)');
  assert.equal(describeArrangement({ key: 'G', capo: 0, shape: 'G' }), 'tom G');
  assert.equal(describeArrangement({ key: '', capo: 0, shape: '' }), 'sem tom definido');
});

test('in a setlist the key of the night comes before the key of the singer', () => {
  const song = makeSong('a', { keys: [{ personId: 'ana', key: 'Bb', capo: 3 }] });
  assert.equal(arrangeItem(song, { key: 'C', capo: 0, personId: 'ana' }).key, 'C');
  assert.deepEqual(arrangeItem(song, { key: '', capo: 0, personId: 'ana' }), arrange(song, { key: 'Bb', capo: 3 }));
  assert.equal(arrangeItem(song, { key: '', capo: 0, personId: 'beto' }).key, 'G');
  assert.equal(singerChoice(song, 'beto'), null);
});

const songs = [makeSong('a', { seconds: 180 }), makeSong('b', { seconds: 240 }), makeSong('c')];
const list = {
  id: 's',
  title: 'Show',
  date: '2027-01-10',
  gapSeconds: 30,
  items: [
    { id: '1', type: 'block', title: 'Um' },
    { id: '2', type: 'song', songId: 'a', key: '', capo: 0, personId: '' },
    { id: '3', type: 'song', songId: 'b', key: '', capo: 0, personId: '' },
    { id: '4', type: 'break', minutes: 15 },
    { id: '5', type: 'song', songId: 'a', key: 'A', capo: 0, personId: '' },
    { id: '6', type: 'block', title: 'Dois' },
    { id: '7', type: 'song', songId: 'c', key: '', capo: 0, personId: '' },
  ],
};

test('the time of the show adds songs, gaps and breaks', () => {
  // music 180 + 240 + 180 = 600; one gap (between the first two) = 30; break 15 x 60 = 900; total 1530
  assert.deepEqual(timing(list, songs), {
    music: 600,
    breaks: 900,
    gaps: 30,
    songs: 4,
    untimed: 1,
    blocks: [
      { id: '1', seconds: 450 }, // 180 + 30 + 240
      { id: '6', seconds: 0 },
    ],
    total: 1530,
  });
});

test('songs are numbered in order, without counting sets and breaks', () => {
  assert.deepEqual(
    songsOf(list, songs).map(({ number, song, arrangement }) => [number, song.id, arrangement.key]),
    [
      [1, 'a', 'G'],
      [2, 'b', 'G'],
      [3, 'a', 'A'],
      [4, 'c', 'G'],
    ]
  );
});

test('each song knows the sets and breaks right above it', () => {
  assert.deepEqual(
    songsOf(list, songs).map(({ before }) => before),
    [['Um'], [], ['Intervalo de 15 min'], ['Dois']]
  );
});

test('moving an item keeps all the others in order', () => {
  const order = items => items.map(({ id }) => id).join('');
  assert.equal(order(moveItem(list.items, '2', 3)), '1342567');
  assert.equal(order(moveItem(list.items, '7', 0)), '7123456');
  assert.equal(order(moveItem(list.items, '1', 99)), '2345671');
  assert.equal(order(moveItem(list.items, '3', -4)), '3124567');
  assert.equal(moveItem(list.items, 'x', 0), list.items);
});

test('the copy has other ids and no date, and does not touch the original', () => {
  const copy = duplicateSetlist(list, counter());
  assert.equal(copy.title, 'Show (cópia)');
  assert.equal(copy.date, '');
  assert.equal(copy.items.length, 7);
  assert.ok(copy.items.every((item, index) => item.id.startsWith('new') && item.songId === list.items[index].songId));
  copy.items[0].title = 'Outro';
  assert.equal(list.items[0].title, 'Um');
});

test('next shows first, then the ones without a date, then the past', () => {
  const dates = ['2026-12-01', '', '2027-02-01', '2027-01-01', '2026-12-31'];
  const sorted = sortSetlists(
    dates.map(date => ({ date, title: 'x' })),
    '2027-01-01'
  );
  assert.deepEqual(
    sorted.map(({ date }) => date),
    ['2027-01-01', '2027-02-01', '', '2026-12-31', '2026-12-01']
  );
});

test('durations are read as people write them', () => {
  // 3 x 60 + 45 = 225
  for (const text of ['3:45', "3'45", '3min45', '3m45s', ' 3:45 ']) assert.equal(parseDuration(text), 225, text);
  assert.equal(parseDuration('4'), 240);
  assert.equal(parseDuration('60'), 3600);
  assert.equal(parseDuration(''), 0);
  for (const text of ['3:75', '61', 'x', '-3', '1:2:3']) assert.equal(parseDuration(text), null, text);
  assert.equal(formatDuration(225), '3:45');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(0), '');
});

test('the total is shown in hours and minutes', () => {
  assert.equal(formatTotal(0), '0 min');
  assert.equal(formatTotal(20), '1 min');
  assert.equal(formatTotal(2700), '45 min');
  assert.equal(formatTotal(5400), '1h30');
  assert.equal(formatTotal(3899), '1h05'); // 64.98 min
});
