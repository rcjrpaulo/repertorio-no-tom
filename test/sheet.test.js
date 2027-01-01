import test from 'node:test';
import assert from 'node:assert/strict';
import { toChordPro, toText } from '../src/domain/export.js';
import {
  chordsOf,
  cleanSheet,
  parseDirective,
  parseSheet,
  snapToWords,
  transposeSheet,
  wordsOf,
  MAX_SHEET,
} from '../src/domain/sheet.js';

const names = line => line.chords.map(({ name }) => name);
const song = { title: 'Teste', artist: '', bpm: 0, beats: 4, seconds: 0 };
/** The chord over each syllable: [[chord, text that follows it]]. */
const over = ({ text, chords }) => chords.map(({ at, name }, i) => [name, text.slice(at, chords[i + 1]?.at)]);

test('a row of chords joins the words below it, by column', () => {
  const [line] = parseSheet('G        D/F#\nA janela aberta');
  //                         0123456789        column 9 is the "a" of "aberta"
  assert.equal(line.kind, 'lyrics');
  assert.deepEqual(over(line), [
    ['G', 'A janela '],
    ['D/F#', 'aberta'],
  ]);
});

test('"A", "E" and "Em" are words when the line has other words, and chords when it does not', () => {
  const lines = parseSheet('E a noite vem\nEm casa de Ana\nA rua\nA    E\nE a rua espera');
  assert.deepEqual(
    lines.map(line => [line.text, names(line)]),
    [
      ['E a noite vem', []],
      ['Em casa de Ana', []],
      ['A rua', []],
      ['E a rua espera', ['A', 'E']],
    ]
  );
});

test('ChordPro, sections, comments and tablature', () => {
  const lines = parseSheet(
    '{title: X}\n[Refrão]\n[C]Um [G7]dia\n{c: devagar}\n{soc}\n{sov: Parte 2}\n{chorus}\n{sob label="Meio"}\nE|--3--2--|\n{sot}\nqualquer coisa\n{eot}\nRefrão:\n[D] [*2x]\n[nada] aqui\n{c}'
  );
  assert.deepEqual(
    lines.map(line => [line.kind, line.text]),
    [
      ['section', 'Refrão'],
      ['lyrics', 'Um dia'],
      ['comment', 'devagar'],
      ['section', 'Refrão'],
      ['section', 'Parte 2'],
      ['section', 'Refrão'],
      ['section', 'Meio'],
      ['tab', 'E|--3--2--|'],
      ['tab', 'qualquer coisa'],
      ['section', 'Refrão'],
      ['chords', undefined],
      ['lyrics', '[nada] aqui'],
    ]
  );
  assert.deepEqual(lines[1].chords, [
    { at: 0, name: 'C', chord: true },
    { at: 3, name: 'G7', chord: true },
  ]);
  assert.deepEqual(lines[10].chords[1], { at: 1, name: '2x', chord: false });
  assert.equal(parseDirective('{ Title : Bom dia }').value, 'Bom dia');
  assert.equal(parseDirective('{}'), null);
});

test('introductions, bars and repeats stay in their own row', () => {
  const lines = parseSheet('Intro: G  D\n[Solo] Em C\n| G | D | 2x\nA lua subiu\n(G) D7* N.C.\nVai');
  assert.deepEqual(
    lines.map(line => [line.kind, names(line)]),
    [
      ['chords', ['Intro:', 'G', 'D']],
      ['chords', ['[Solo]', 'Em', 'C']],
      ['chords', ['|', 'G', '|', 'D', '|', '2x']],
      ['lyrics', []],
      ['lyrics', ['(G)', 'D7*', 'N.C.']],
    ]
  );
  // the marks around a chord survive, and only real chords count
  assert.deepEqual(names(transposeSheet(lines, { semitones: 2, shape: 'A' })[4]), ['(A)', 'E7*', 'N.C.']);
  assert.deepEqual(chordsOf(lines), ['G', 'D', 'Em', 'C', 'G', 'D', 'G', 'D7', 'N.C.']);
});

test('parentheses of the chord are not confused with the ones around it', () => {
  const [line] = parseSheet('(C7(9)) (Am');
  assert.deepEqual(names(transposeSheet([line], { semitones: 2, shape: 'D' })[0]), ['(D7(9))', '(Bm']);
});

test('pasted text is cleaned without moving any column', () => {
  // a tab goes to the next multiple of 8; the no-break space becomes a plain one
  assert.equal(cleanSheet('G\tD\nA\u00a0lua'), 'G       D\nA lua');
  assert.equal(cleanSheet('\r\n\n   C♯m  B♭  CΔ7\r\nfim  \n\n'), '   C#m  Bb  C7M\nfim');
  assert.equal(cleanSheet('a\u200bb\u0007c'), 'abc');
  assert.equal(cleanSheet(5), '');
  assert.equal(cleanSheet('x'.repeat(MAX_SHEET + 10)).length, MAX_SHEET);
});

test('transposing keeps every chord over the same syllable, in the text too', () => {
  const lines = parseSheet('E   B7\nVem cantar');
  const moved = transposeSheet(lines, { semitones: 1, shape: 'F' });
  assert.deepEqual(over(moved[0]), [
    ['F', 'Vem '],
    ['C7', 'cantar'],
  ]);
  assert.deepEqual(parseSheet(toText(song, { shape: 'F', capo: 0 }, moved)).at(-1), moved[0]);
});

test('a chord that grew opens the words instead of sitting over the wrong syllable', () => {
  // C7M(9) has 6 letters and the next chord was 3 columns after: the words need 4 more spaces (6 + 1 - 3)
  const between = parseSheet('[C7M(9)]Eu [G]vou');
  assert.equal(toText(song, { shape: 'C', capo: 0 }, between), 'Título: Teste\nTom: C\n\nC7M(9) G\nEu     vou\n');
  // in the middle of a word the gap becomes a dash, as in printed songbooks
  const inside = parseSheet('[C7M(9)]can[G]ção');
  assert.match(toText(song, { shape: 'C', capo: 0 }, inside), /C7M\(9\) G\ncan----ção\n$/);
});

test('a row without words keeps a space between names that grew', () => {
  const lines = transposeSheet(parseSheet('| E | A |'), { semitones: 6, shape: 'Bb' });
  // E+6 = Bb, A+6 = Eb: each one takes a column more
  assert.match(toText(song, { shape: 'Bb', capo: 0 }, lines), /\n\| Bb \| Eb \|\n$/);
});

test('ChordPro export comes back identical', () => {
  const source = '[Refrão]\n[C]Um [G7]dia\n(baixo)\n\n| C | G |\ne|---1---|\ne|---2---|\nsem acorde\nC        G\nfim';
  const lines = parseSheet(source);
  const file = toChordPro({ ...song, artist: 'A', bpm: 90, beats: 6, seconds: 225 }, { shape: 'C', capo: 2 }, lines);
  assert.match(
    file,
    /^\{title: Teste\}\n\{artist: A\}\n\{key: C\}\n\{capo: 2\}\n\{tempo: 90\}\n\{time: 6\/8\}\n\{duration: 3:45\}\n\n\{comment: Refrão\}\n\[C\]Um \[G7\]dia\n/
  );
  assert.match(file, /\{start_of_tab\}\ne\|---1---\|\ne\|---2---\|\n\{end_of_tab\}\n/);
  assert.match(file, /\[C\]fim {6}\[G\]\n$/); // the chord after the last word
  const again = parseSheet(file).filter(({ kind }) => kind === 'lyrics' || kind === 'tab');
  assert.deepEqual(
    again.map(line => [line.text, line.chords?.length]),
    [
      ['Um dia', 2],
      ['(baixo)', 0],
      ['e|---1---|', undefined],
      ['e|---2---|', undefined],
      ['sem acorde', 0],
      ['fim      ', 2],
    ]
  );
  const comment = toText(song, { shape: '', capo: 0 }, parseSheet('{c: x}\n\ny'));
  assert.equal(comment, 'Título: Teste\n\n(x)\n\ny\n');
});

test('words are cut in cells that start at each chord', () => {
  const [line] = parseSheet('[C]ca[G]sa [D]azul');
  assert.deepEqual(wordsOf(line), [
    [
      { chord: 'C', text: 'ca', room: 2 },
      { chord: 'G', text: 'sa ', room: 3 },
    ],
    [{ chord: 'D', text: 'azul', room: Infinity }],
  ]);
  const plain = wordsOf({ text: 'um  dois', chords: [] });
  assert.deepEqual(
    plain.map(word => word.map(({ text }) => text)),
    [['um  '], ['dois']]
  );
});

test('for drawing, a chord over the blank before a word starts with the word', () => {
  const columns = text => snapToWords(parseSheet(text)[0]).chords.map(({ at }) => at);
  assert.deepEqual(columns('  G\nEu vou'), [3]); // the blank at column 2 belongs to "vou"
  assert.deepEqual(columns('Eu[G] [D]vou'), [2, 3]); // there is already a chord on the word
  assert.deepEqual(columns('Eu vou  [G]'), [8]); // after the last word it stays where it is
});
