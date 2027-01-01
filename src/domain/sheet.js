// Reads the text of a song: chords above the words, ChordPro ("[C]palavra") or both in the same text.
//
// Every line becomes { kind, ... }:
//   lyrics  { text, chords: [{ at, name, chord }] }  `at` is the column of the syllable; `chord` is false for "(2x)", "|"
//   chords  { chords }                               a row with no words below, such as an introduction
//   section { text }, comment { text }, tab { text }, empty {}
import { inNotation, isNoChord, parseChord, transposeChord } from './chords.js';

export const MAX_SHEET = 20_000;

/** Prepares pasted text without moving any column: tabs become spaces, odd spaces and signs become the plain ones. */
export function cleanSheet(value) {
  if (typeof value !== 'string') return '';
  return value
    .slice(0, MAX_SHEET)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => {
      let result = '';
      for (const char of line) result += char === '\t' ? ' '.repeat(8 - (result.length % 8)) : char;
      return result.trimEnd();
    })
    .join('\n')
    .replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/[Δ∆]7?/g, '7M')
    .replace(/[^\P{Cc}\n]/gu, '')
    .replace(/^\n+/, '')
    .trimEnd();
}

/** Marks that go along with chords and are not chords: bars, repeats, dashes. */
const MARK = /^(?:[|:\-–—%/.,*]+|\(?\d{1,2}x\)?|\(?x\d{1,2}\)?)$/i;

/** "(G7)*" -> { before: '(', name: 'G7', after: ')*' }; null when there is no chord inside. */
function unwrap(token) {
  if (parseChord(token) || isNoChord(token)) return { before: '', name: token, after: '' };
  const before = token.startsWith('(') ? '(' : '';
  const decorated = token.length - /[),.;:*]*$/.exec(token).index;
  for (let cut = 0; cut <= decorated; cut++) {
    const name = token.slice(before.length, token.length - cut);
    if (parseChord(name)) return { before, name, after: token.slice(token.length - cut) };
  }
  return null;
}

const tokensOf = line => [...line.matchAll(/\S+/g)].map(match => ({ at: match.index, name: match[0] }));

/** Chords of a row, or null when the line has any word. "A" and "E" are words too, so one real word settles it. */
function chordRow(line) {
  const tokens = tokensOf(line).map(token => ({ ...token, chord: unwrap(token.name) !== null }));
  const isRow = tokens.some(token => token.chord) && tokens.every(({ chord, name }) => chord || MARK.test(name));
  return isRow ? tokens : null;
}

/** "Intro: G D Em" or "[Solo] G D" -> row with the label as a mark. */
function labelledRow(line) {
  const match = /^(\s*(?:[\p{L}\d ]{2,24}:|\[[^[\]]{2,24}\])\s*)(\S.*)$/u.exec(line);
  const row = match && chordRow(match[2]);
  if (!row) return null;
  const moved = row.map(token => ({ ...token, at: token.at + match[1].length }));
  return [{ at: 0, name: match[1].trim(), chord: false }, ...moved];
}

const isTab = line => /^\s*(?:[A-Ga-g][#b]?\s*)?\|.*-{2}/.test(line);

/** "[C]Um [G]dia" -> words without the brackets and the column of each chord. null when no bracket holds a chord. */
function inlineChords(line) {
  const chords = [];
  let text = '';
  let last = 0;
  for (const match of line.matchAll(/\[([^[\]]+)\]/g)) {
    const inside = match[1].trim();
    const isAnnotation = inside.startsWith('*');
    if (!isAnnotation && !unwrap(inside)) continue;
    text += line.slice(last, match.index);
    chords.push({ at: text.length, name: isAnnotation ? inside.slice(1) : inside, chord: !isAnnotation });
    last = match.index + match[0].length;
  }
  if (!chords.length) return null;
  text += line.slice(last);
  return text.trim() ? { kind: 'lyrics', text, chords } : { kind: 'chords', chords };
}

const ENVIRONMENTS = { chorus: 'Refrão', verse: 'Verso', bridge: 'Ponte' };
const SHORT = {
  soc: 'start_of_chorus',
  sov: 'start_of_verse',
  sob: 'start_of_bridge',
  sot: 'start_of_tab',
  eot: 'end_of_tab',
  c: 'comment',
  ci: 'comment',
  cb: 'comment',
  comment_italic: 'comment',
  comment_box: 'comment',
};

/** "{soc: Refrão}" -> { name: 'start_of_chorus', value: 'Refrão' }; null when the line is not a directive. */
export function parseDirective(line) {
  const match = /^\s*\{\s*([a-z_]+)\s*(?:[:\s]\s*(.*?))?\s*\}\s*$/i.exec(line);
  if (!match) return null;
  const name = match[1].toLowerCase();
  const value = /^label="(.*)"$/.exec(match[2] ?? '')?.[1] ?? match[2] ?? '';
  return { name: SHORT[name] ?? name, value };
}

function directiveLine({ name, value }) {
  if (name === 'comment') return value ? { kind: 'comment', text: value } : null;
  if (name === 'chorus') return { kind: 'section', text: value || ENVIRONMENTS.chorus };
  const environment = /^start_of_(chorus|verse|bridge)$/.exec(name)?.[1];
  return environment ? { kind: 'section', text: value || ENVIRONMENTS[environment] } : null;
}

const SECTION_WORD =
  /^(?:intro(?:dução)?|refrão|coro|estrofe|verso|ponte|solo|final|pré[- ]refrão|interlúdio|parte)(?: [\p{L}\d]{1,10})?:?$/iu;

/** "[Refrão]" or "Refrão:" alone in the line -> "Refrão" */
function sectionName(line) {
  const text = line.trim();
  const bracket = /^\[([^[\]]{1,40})\]$/.exec(text)?.[1];
  if (bracket) return bracket.trim();
  return SECTION_WORD.test(text) ? text.replace(/:$/, '') : '';
}

/** What a line is by itself, without looking at the next one. */
function classify(line) {
  if (!line.trim()) return { kind: 'empty' };
  const directive = parseDirective(line);
  if (directive) return directiveLine(directive);
  if (isTab(line)) return { kind: 'tab', text: line };
  const inline = inlineChords(line);
  if (inline) return inline;
  const section = sectionName(line);
  if (section) return { kind: 'section', text: section };
  const row = chordRow(line);
  // A row with bars ("| G | D |") is an introduction or a solo: it never belongs to the words below.
  if (row) return { kind: 'chords', chords: row, above: !line.includes('|') };
  const labelled = labelledRow(line);
  return labelled ? { kind: 'chords', chords: labelled } : { kind: 'lyrics', text: line, chords: [] };
}

/** The whole song as lines. A row of chords joins the words right below it. */
export function parseSheet(text) {
  const lines = [];
  let insideTab = false;
  for (const line of cleanSheet(text).split('\n')) {
    const directive = parseDirective(line)?.name;
    if (directive === 'start_of_tab' || directive === 'end_of_tab') {
      insideTab = directive === 'start_of_tab';
      continue;
    }
    const current = insideTab ? { kind: 'tab', text: line } : classify(line);
    if (!current) continue;
    const previous = lines.at(-1);
    if (previous?.above && current.kind === 'lyrics' && !current.chords.length)
      lines[lines.length - 1] = { ...current, chords: previous.chords };
    else lines.push(current);
  }
  return lines.map(({ above: _, ...line }) => line);
}

/** Names of the real chords, in order. */
export const chordsOf = lines =>
  lines.flatMap(line => (line.chords ?? []).filter(({ chord }) => chord).map(({ name }) => unwrap(name).name));

/** The same lines in another key and notation. The words and the columns do not change. */
export function transposeSheet(lines, { semitones, shape }, notation = 'written') {
  const change = token => {
    if (!token.chord) return token;
    const { before, name, after } = unwrap(token.name);
    const moved = semitones ? transposeChord(name, semitones, shape) : name;
    return { ...token, name: before + inNotation(moved, notation) + after };
  };
  return lines.map(line => (line.chords ? { ...line, chords: line.chords.map(change) } : line));
}

/**
 * People often leave the chord over the blank right before the word it belongs to. For drawing, it starts with the word;
 * the stored text and the exported files keep the column as it was typed.
 */
export const snapToWords = line => ({
  ...line,
  chords: line.chords.map((token, index, all) => {
    const next = token.at + 1;
    const beforeWord = line.text[token.at] === ' ' && /\S/.test(line.text[next] ?? ' ');
    return beforeWord && all[index + 1]?.at !== next ? { ...token, at: next } : token;
  }),
});

/**
 * Cuts a line with words into words made of cells { chord, text, room }, each cell starting where its chord falls. Whoever
 * draws the cells (screen or PDF) keeps the chord over its syllable at any font and width, and only breaks between words.
 * `room` is how many letters there are until the next chord: a chord wider than that has to open the words up.
 */
export function wordsOf({ text, chords }) {
  const length = Math.max(text.length, ...chords.map(({ at }) => at + 1));
  const padded = text.padEnd(length);
  const cuts = new Map(chords.map(({ at, name }) => [at, name]));
  const starts = [...cuts.keys()].sort((a, b) => a - b);
  const words = [];
  let word = [];
  let cell = null;
  for (let i = 0; i < length; i++) {
    if (cuts.has(i) || !cell) {
      cell = { chord: cuts.get(i) ?? '', text: '', room: (starts.find(at => at > i) ?? Infinity) - i };
      word.push(cell);
    }
    cell.text += padded[i];
    const wordEnds = padded[i] === ' ' && padded[i + 1] !== ' ';
    if (wordEnds || i === length - 1) {
      words.push(word);
      word = [];
      cell = null;
    }
  }
  return words;
}
