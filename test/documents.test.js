import test from 'node:test';
import assert from 'node:assert/strict';
import { textWidth } from '../src/core/pdf.js';
import { layoutLine, listRows, pdfName, setlistPdf, sheetsPdf } from '../src/domain/documents.js';
import { arrange } from '../src/domain/arrangement.js';
import { parseSheet } from '../src/domain/sheet.js';

const read = bytes => Buffer.from(bytes).toString('latin1');
const pagesOf = pdf => Number(/\/Count (\d+)/.exec(pdf)[1]);
/** Texts of the file with their size in points: [[size, text]]. */
const textsOf = pdf =>
  [...pdf.matchAll(/\/F\d ([\d.]+) Tf .*? Tm \((.*?)\) Tj/g)].map(([, size, text]) => [Number(size), text]);
const makeSong = (id, changes = {}) => ({
  id,
  title: `Música ${id}`,
  artist: '',
  key: 'G',
  capo: 0,
  bpm: 0,
  seconds: 0,
  keys: [],
  text: '',
  ...changes,
});
const makeList = items => ({ id: 's', title: 'Show', date: '2027-01-10', gapSeconds: 0, items });
const songItem = (songId, changes = {}) => ({
  id: songId,
  type: 'song',
  songId,
  key: '',
  capo: 0,
  personId: '',
  note: '',
  ...changes,
});

test('the list has number, title, key, capo and note, with sets and breaks', () => {
  const songs = [makeSong('a'), makeSong('b', { key: '' })];
  const items = [
    { id: 'x', type: 'block', title: 'Um' },
    songItem('a', { key: 'Bb', capo: 3, note: 'só voz' }),
    { id: 'y', type: 'break', minutes: 15 },
    songItem('b'),
  ];
  assert.deepEqual(listRows(makeList(items), songs), [
    { kind: 'block', text: 'Um' },
    { kind: 'song', text: '1. Música a', right: 'Bb', note: 'capo 3 · só voz' },
    { kind: 'break', text: 'Intervalo de 15 min' },
    { kind: 'song', text: '2. Música b', right: '', note: '' },
  ]);
  const pdf = read(setlistPdf(makeList(items), songs, { bandName: 'Banda' }));
  assert.equal(pagesOf(pdf), 1);
  const texts = textsOf(pdf);
  assert.ok(
    texts.some(([size, text]) => size === 44 && text === '1. Música a'),
    'few songs: the biggest letter'
  );
  assert.ok(texts.some(([, text]) => text === 'Banda · Show · 10/01/2027'));
});

test('the letter shrinks to keep the list on one page, and a huge list goes on in others', () => {
  const build = count => {
    const songs = Array.from({ length: count }, (_, i) => makeSong(`m${i}`, { seconds: i ? 240 : 0 }));
    return read(setlistPdf(makeList(songs.map(({ id }) => songItem(id))), songs));
  };
  const thirty = build(30);
  assert.equal(pagesOf(thirty), 1);
  const size = textsOf(thirty).find(([, text]) => text.startsWith('1. '))[0];
  assert.ok(size < 44 && size >= 18, String(size));
  // 29 songs x 4 min = 116 min; one has no duration, so the total is a minimum
  assert.match(thirty, /1h56 ou mais/);
  const long = build(90);
  assert.ok(pagesOf(long) > 1);
  assert.ok(textsOf(long).some(([, text]) => text.startsWith('90. ')));
  assert.equal(pagesOf(read(setlistPdf(makeList([]), []))), 1);
});

test('in the PDF the chord starts at the same point as its syllable', () => {
  const [line] = parseSheet('[C]Um dia [G]claro');
  const [row] = layoutLine(line, 178, 12);
  const chord = row.find(cell => cell.chord === 'G');
  assert.equal(chord.text, 'claro');
  assert.ok(Math.abs(chord.left - textWidth('Um dia ', 12)) < 0.001);
});

test('two chords never overlap: the words open up', () => {
  const [line] = parseSheet('[C7M(9)]a [G]b');
  const [row] = layoutLine(line, 178, 12);
  const next = row.find(cell => cell.chord === 'G');
  assert.ok(next.left >= textWidth('C7M(9)', 12, true));
});

test('a long line breaks between words and never leaves the page', () => {
  const [line] = parseSheet(`[C]${'palavra '.repeat(40)}[G]fim[D7(9)]`);
  const rows = layoutLine(line, 100, 12);
  assert.ok(rows.length > 2);
  for (const row of rows) {
    assert.equal(row[0].left, 0);
    for (const { left, text, chord } of row)
      assert.ok(left + Math.max(textWidth(text.trimEnd(), 12), textWidth(chord, 12, true)) <= 100.001);
  }
  assert.equal(
    rows
      .flat()
      .map(({ text }) => text)
      .join('')
      .trimEnd(),
    line.text.trimEnd()
  );
});

test('each song starts on its own page, already in the key chosen', () => {
  const song = makeSong('a', {
    artist: 'Eu',
    bpm: 90,
    text: 'Intro: G  D\n\n[Refrão]\nG     Cmaj7\nAlgum dia\n{c: devagar}\nsem acorde\ne|--1--|',
  });
  const entries = [
    { song, arrangement: arrange(song, { key: 'A' }), note: 'começar baixo' },
    { song: makeSong('b', { text: 'x\n'.repeat(120) }), arrangement: arrange(song) },
  ];
  const pdf = read(sheetsPdf('Show', entries, { notation: 'br' }));
  const texts = textsOf(pdf).map(([, text]) => text);
  assert.ok(pagesOf(pdf) >= 3); // one page + 120 lines, which do not fit in one
  for (const text of [
    'Eu · tom A · 90 BPM',
    'começar baixo',
    'Intro:   A   E',
    'Refrão',
    'A',
    'D7M',
    'devagar',
    'acorde',
    '|',
  ])
    assert.ok(texts.includes(text), text);
  assert.ok(!texts.includes('G'));
  assert.equal(pdfName('Show', 'Ônibus 3'), 'show-onibus-3.pdf');
});
