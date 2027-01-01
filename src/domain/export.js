// The song as a text file: chords above the words (.txt) or ChordPro (.cho).
import { formatDuration } from './time.js';
import { wordsOf } from './sheet.js';

/** Two rows: chords and words. When a chord is wider than its syllable, the words open up instead of losing alignment. */
function twoRows(line) {
  let above = '';
  let below = '';
  const cells = wordsOf(line).flat();
  cells.forEach(({ chord, text }, index) => {
    above = above.padEnd(below.length) + chord;
    below += text;
    const isLast = index === cells.length - 1;
    const missing = above.length + 1 - below.length;
    if (isLast || !cells[index + 1].chord || missing <= 0) return;
    below = below.padEnd(below.length + missing, text.endsWith(' ') ? ' ' : '-');
  });
  return [above.trimEnd(), below.trimEnd()];
}

/** Keeps the columns; a name that grew pushes the next one, always with a space between them. */
const rowOf = chords =>
  chords.reduce((row, { at, name }) => (row && row.length >= at ? `${row} ` : row.padEnd(at)) + name, '');

const AS_TEXT = {
  empty: () => [''],
  section: ({ text }) => [`[${text}]`],
  comment: ({ text }) => [`(${text})`],
  tab: ({ text }) => [text],
  chords: ({ chords }) => [rowOf(chords)],
  lyrics: line => (line.chords.length ? twoRows(line) : [line.text]),
};

/** What comes before the song in a .txt: one "Campo: valor" per line, which the import reads back. */
const textHeader = ({ title, artist, bpm, seconds }, { shape, capo }) =>
  [
    ['Título', title],
    ['Artista', artist],
    ['Tom', shape],
    ['Capotraste', capo || ''],
    ['BPM', bpm || ''],
    ['Duração', formatDuration(seconds)],
  ]
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`);

export const toText = (song, arrangement, lines) =>
  [...textHeader(song, arrangement), '', ...lines.flatMap(line => AS_TEXT[line.kind](line))].join('\n') + '\n';

const bracket = ({ name, chord }) => (chord ? `[${name}]` : `[*${name}]`);

function inline({ text, chords }) {
  const width = Math.max(0, ...chords.map(({ at }) => at));
  let result = '';
  let last = 0;
  const padded = text.padEnd(width);
  for (const token of chords) {
    result += padded.slice(last, token.at) + bracket(token);
    last = token.at;
  }
  return result + padded.slice(last);
}

const AS_CHORDPRO = {
  empty: () => '',
  section: ({ text }) => `{comment: ${text}}`,
  comment: ({ text }) => `{comment: ${text}}`,
  chords: ({ chords }) => chords.map(bracket).join(' '),
  lyrics: inline,
};

/** ChordPro. `{key}` is the key of the written chords and `{capo}` raises it, as the format defines. */
export function toChordPro(song, { shape, capo }, lines) {
  const head = [
    ['title', song.title],
    ['artist', song.artist],
    ['key', shape],
    ['capo', capo || ''],
    ['tempo', song.bpm || ''],
    ['time', `${song.beats}/${song.beats === 6 ? 8 : 4}`],
    ['duration', formatDuration(song.seconds)],
  ]
    .filter(([, value]) => value)
    .map(([name, value]) => `{${name}: ${value}}`);
  const body = [];
  lines.forEach((line, index) => {
    if (line.kind !== 'tab') return body.push(AS_CHORDPRO[line.kind](line));
    if (lines[index - 1]?.kind !== 'tab') body.push('{start_of_tab}');
    body.push(line.text);
    if (lines[index + 1]?.kind !== 'tab') body.push('{end_of_tab}');
  });
  return [...head, '', ...body].join('\n') + '\n';
}
