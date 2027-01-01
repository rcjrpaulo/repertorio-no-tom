import test from 'node:test';
import assert from 'node:assert/strict';
import { addExample } from '../src/domain/example.js';
import { readSongFile } from '../src/domain/import.js';
import { allTags, parseTags, searchSongs, setSingerKey, suggestKey } from '../src/domain/songs.js';
import { beatsBetween, elapsedAt, scrollAt, stageAction } from '../src/domain/stage.js';
import { parseState } from '../src/domain/state.js';

const counter = () => {
  let n = 0;
  return () => `new${++n}`;
};
const EMPTY = {
  songs: [],
  people: [],
  setlists: [],
  settings: { notation: 'written', stageSize: 2, metronome: 'off', bandName: '' },
};

test('garbage becomes an empty and valid state', () => {
  for (const raw of [null, undefined, 5, 'x', [], {}, { songs: 'x', people: {}, setlists: 3, settings: [] }])
    assert.deepEqual(parseState(raw), EMPTY);
});

test('a bad record does not take the good ones with it', () => {
  const state = parseState(
    {
      people: [{ id: 'p', name: ' Ana ' }, { id: 'q', name: '' }, null],
      songs: [
        null,
        'x',
        { id: 'vazia' },
        {
          id: 'a',
          title: 'Boa',
          key: 'X',
          capo: 99,
          bpm: 1e9,
          beats: 5,
          seconds: -1,
          tags: 'Samba, samba, BAR',
          text: 5,
          keys: 'x',
          hacked: 1,
        },
        { id: 'a', text: '  G\nsó texto' },
      ],
      setlists: [null, [], { id: 's' }],
    },
    counter()
  );
  assert.deepEqual(state.people, [{ id: 'p', name: 'Ana' }]);
  assert.deepEqual(state.songs[0], {
    id: 'a',
    title: 'Boa',
    artist: '',
    key: '',
    capo: 0,
    bpm: 0,
    beats: 4,
    seconds: 0,
    tags: ['samba', 'bar'],
    notes: '',
    text: '',
    keys: [],
  });
  // repeated id: the second song gets another, instead of hiding behind the first. The leading spaces stay
  assert.deepEqual(
    [state.songs.length, state.songs[1].id, state.songs[1].title, state.songs[1].text],
    [2, 'new1', 'Sem título', '  G\nsó texto']
  );
  assert.deepEqual(state.setlists, [
    { id: 's', title: 'Sem nome', date: '', notes: '', targetMinutes: 0, gapSeconds: 20, items: [] },
  ]);
});

test('broken references disappear and the rest of the setlist stays', () => {
  const { setlists, songs } = parseState(
    {
      people: [{ id: 'p', name: 'Ana' }],
      songs: [
        {
          id: 'a',
          title: 'A',
          keys: [
            { personId: 'p', key: 'Bb', capo: 3 },
            { personId: 'sumiu', key: 'C' },
            { personId: 'p', key: 'x' },
            null,
          ],
        },
      ],
      setlists: [
        {
          id: 's',
          title: 'Show',
          date: '2027-02-30',
          targetMinutes: 90,
          gapSeconds: 9999,
          items: [
            { id: 'i', type: 'song', songId: 'a', key: 'C', capo: 2, personId: 'sumiu', note: 'n' },
            { id: 'i', type: 'song', songId: 'sumiu' },
            { id: 'i', type: 'block' },
            { type: 'break', minutes: 0 },
            { type: 'constructor' },
            null,
          ],
        },
      ],
    },
    counter()
  );
  assert.deepEqual(songs[0].keys, [{ personId: 'p', key: 'Bb', capo: 3 }]);
  assert.deepEqual(setlists[0], {
    id: 's',
    title: 'Show',
    date: '',
    notes: '',
    targetMinutes: 90,
    gapSeconds: 20,
    items: [
      { id: 'i', type: 'song', songId: 'a', key: 'C', capo: 2, personId: '', note: 'n' },
      { id: 'new1', type: 'block', title: 'Bloco' },
      { id: 'new2', type: 'break', minutes: 15 },
    ],
  });
});

test('settings out of range go back to the default', () => {
  assert.deepEqual(
    parseState({ settings: { notation: 'br', stageSize: 4, metronome: 'sound', bandName: 'B' } }).settings,
    { notation: 'br', stageSize: 4, metronome: 'sound', bandName: 'B' }
  );
  assert.deepEqual(
    parseState({ settings: { notation: 'toString', stageSize: 99, metronome: 1 } }).settings,
    EMPTY.settings
  );
  assert.equal(parseState({ settings: { notation: ['br'] } }).settings.notation, 'written');
});

test('the saved format of version 1 opens the same after going through the disk', () => {
  const state = { people: [], songs: [], setlists: [] };
  addExample(state, { today: '2027-01-01', makeId: counter() });
  const saved = JSON.parse(JSON.stringify(parseState(state)));
  assert.deepEqual(parseState(saved), saved);
  assert.deepEqual(Object.keys(saved.songs[0]), [
    'id',
    'title',
    'artist',
    'key',
    'capo',
    'bpm',
    'beats',
    'seconds',
    'tags',
    'notes',
    'text',
    'keys',
  ]);
  assert.equal(saved.setlists[0].date, '2027-01-08');
  assert.equal(saved.setlists[0].items.length, 7);
  // every example says in the notes where it comes from
  assert.ok(saved.songs.every(({ notes }) => /escritos para este (?:app|exemplo)/.test(notes)));
});

test('search ignores accents and order, and looks at title, artist and tags', () => {
  const songs = [
    { title: 'Ônibus', artist: 'Zé', tags: ['samba'] },
    { title: 'Água', artist: 'Ana', tags: ['bar', 'samba'] },
  ];
  const titles = options => searchSongs(songs, options).map(({ title }) => title);
  assert.deepEqual(titles(), ['Água', 'Ônibus']);
  assert.deepEqual(titles({ query: 'ze onibus' }), ['Ônibus']);
  assert.deepEqual(titles({ query: 'samba', tag: 'bar' }), ['Água']);
  assert.deepEqual(titles({ query: 'nada' }), []);
  assert.deepEqual(allTags(songs), ['bar', 'samba']);
  assert.deepEqual(parseTags(['A', 3, null, 'a']), ['a', '3']);
});

test('the key of a singer is replaced or removed', () => {
  const song = { keys: [{ personId: 'p', key: 'C', capo: 0 }] };
  setSingerKey(song, 'p', { key: 'D', capo: 2 });
  setSingerKey(song, 'q', { key: 'E' });
  assert.deepEqual(song.keys, [
    { personId: 'p', key: 'D', capo: 2 },
    { personId: 'q', key: 'E', capo: 0 },
  ]);
  setSingerKey(song, 'p', { key: '' });
  assert.deepEqual(
    song.keys.map(({ personId }) => personId),
    ['q']
  );
});

test('a .txt with a header fills the fields; without it, the file name is the title', () => {
  const [song] = readSongFile(
    'Título: Manhã\nArtista: Eu\nTom: Bb\nCapotraste: 2\nBPM: 90\nDuração: 3:45\n\nRefrão: depois\nBb\nOi',
    'x.txt'
  );
  assert.deepEqual(song, {
    title: 'Manhã',
    artist: 'Eu',
    key: 'Bb',
    capo: 2,
    bpm: 90,
    seconds: 225,
    text: 'Refrão: depois\nBb\nOi',
  });
  const [plain] = readSongFile('   G   D  G\nA casa caiu', 'minha_musica-nova.txt');
  assert.deepEqual(plain, { title: 'minha musica nova', artist: '', key: 'G', text: '   G   D  G\nA casa caiu' });
  assert.deepEqual(readSongFile('\n\n', 'vazio.txt'), []);
  assert.equal(readSongFile('oi', '.txt')[0].title, 'Sem título');
});

test('ChordPro files: directives, notes of the editor and several songs in one file', () => {
  const songs = readSongFile(
    '\ufeff# nota\r\n{t: Um}\r\n{st: Alguém}\r\n{key: A menor}\r\n{tempo: 9999}\r\n{time: 3/4}\r\n{duration: 268}\r\n[Am]Oi\r\n{new_song}\r\n{title: Dois}\r\n{time: 7/8}\r\n{duration: x}\r\n{capo: 40}\r\n{x_custom: 1}\r\n{key: ?}\r\n{ns}\r\n',
    'a.cho'
  );
  assert.deepEqual(
    songs,
    [
      { title: 'Um', artist: 'Alguém', key: '', bpm: 0, beats: 3, seconds: 268, text: '[Am]Oi' },
      { title: 'Dois', artist: '', beats: 4, seconds: 0, capo: 0, key: '', text: '{x_custom: 1}' },
    ].map((song, i) => (i ? song : { ...song, key: 'Am' }))
  );
  assert.equal(suggestKey('G D Em C G'), 'G');
});

test('the stage scroll keeps the sung line in view', () => {
  // content 2000 px, screen 500 px, 200 s: 10 px of content per second, reading point at 0.35 x 500 = 175 px
  const page = { content: 2000, view: 500, seconds: 200 };
  assert.equal(scrollAt(0, page), 0);
  assert.equal(scrollAt(10, page), 0); // 100 - 175: still waiting
  assert.equal(scrollAt(50, page), 325); // 500 - 175
  assert.equal(scrollAt(200, page), 1500); // the end: 2000 - 500
  assert.equal(elapsedAt(325, page), 50);
  assert.equal(elapsedAt(0, page), 0);
  assert.equal(elapsedAt(100, { ...page, content: 0 }), 0);
  assert.equal(scrollAt(30, { content: 300, view: 500, seconds: 60 }), 0); // fits in the screen
});

test('the metronome never repeats nor skips a beat between two windows', () => {
  // 120 BPM = one beat each 0.5 s, accent every 3
  const options = { start: 10, bpm: 120, beats: 3 };
  assert.deepEqual(beatsBetween(10, 11, options), [
    { time: 10, accent: true },
    { time: 10.5, accent: false },
  ]);
  assert.deepEqual(beatsBetween(11, 12, options), [
    { time: 11, accent: false },
    { time: 11.5, accent: true },
  ]);
  assert.deepEqual(beatsBetween(0, 5, options), []);
  const all = [];
  for (let i = 0; i < 400; i++)
    all.push(...beatsBetween(10 + i * 0.1, 10 + (i + 1) * 0.1, { start: 10, bpm: 97, beats: 4 }));
  assert.equal(all.length, 65); // 40 s x 97 / 60 = 64.67, plus the beat of the start
});

test('pedals type arrows and page keys', () => {
  assert.deepEqual(
    ['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Escape', 'a', 'constructor'].map(
      stageAction
    ),
    ['next', 'previous', 'forward', 'back', 'forward', 'back', 'leave', null, null]
  );
});
