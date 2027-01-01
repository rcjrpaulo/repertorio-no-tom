// Chords as musicians write them: recognizing, transposing and choosing the spelling (Bb or A#) that fits the key.

/** Semitones of each natural note, from C. */
const NATURAL = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const LETTERS = 'CDEFGAB';

// Extensions of a chord. "7M" and "7+" are Brazilian; "maj7" is international; "4" and "sus4" mean the same.
const DEGREE = '(?:13|11|2|4|5|6|7|9)';
const PART = `(?:(?:sus|add|omit|no|maj|M)?[#b+-]?${DEGREE}(?:M|maj|\\+|-)?)`;
const SUFFIX = `(?:maj|min|dim|aug|m|M|\\+|-|°|º|ø)?(?:${PART}|sus|alt|\\(${PART}(?:[,/]?${PART})*\\)|/${PART})*`;
const CHORD = new RegExp(`^([A-G][#b]?)(${SUFFIX})(?:/([A-G][#b]?))?$`);
// A longer token is not a chord. The limit also keeps the pattern above from being slow on purpose-made text.
const MAX_CHORD = 20;
const NO_CHORD = /^N\.?C\.?$/i;

/** "F#m7(b5)/A" -> { root: 'F#', suffix: 'm7(b5)', bass: 'A' }; null when it is not a chord. */
export function parseChord(text) {
  if (text.length > MAX_CHORD) return null;
  const match = CHORD.exec(text);
  return match && { root: match[1], suffix: match[2], bass: match[3] ?? '' };
}

export const isNoChord = text => NO_CHORD.test(text);

/** Number from 0 (C) to 11 (B) of a note name. */
export const pitch = note =>
  (NATURAL[note[0]] + [...note.slice(1)].reduce((sum, sign) => sum + (sign === '#' ? 1 : -1), 0) + 12) % 12;

/** Writes `target` (0-11) with the given letter, or with a plain name when that would need E#, Cb or a double sign. */
function spell(letter, target) {
  const distance = ((target - NATURAL[letter] + 18) % 12) - 6; // from -6 to 5
  const plain = Object.keys(NATURAL).find(name => NATURAL[name] === target);
  if (plain) return plain;
  return Math.abs(distance) === 1
    ? letter + (distance > 0 ? '#' : 'b')
    : Object.keys(NATURAL).find(name => NATURAL[name] + 1 === target) + '#';
}

const letterAbove = (letter, steps) => LETTERS[(LETTERS.indexOf(letter) + steps) % 7];

/** How many letters above the tonic each of the 12 semitones is written: 10 semitones above C is Bb, never A#. */
const KEY_STEPS = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];
/** Diminished and half-diminished chords usually lead up to the next one, so they are written with a sharp: C, C#°, Dm. */
const PASSING_STEPS = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
/** The bass is written as an interval of its own chord: in A7/C# it is the third, C#, never Db. */
const BASS_STEPS = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];

/** "Am" -> { tonic: 'A', minor: true }; null when it is not a key. */
export function parseKey(text) {
  const match = /^([A-G][#b]?)(m?)$/.exec(text);
  return match && { tonic: match[1], minor: match[2] === 'm' };
}

/** Keys offered to choose from. The names are the usual ones: nobody writes "A# maior". */
export const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];

/** The key `semitones` above (or below), with its usual name. */
export function transposeKey(key, semitones) {
  const { tonic, minor } = parseKey(key);
  if (semitones % 12 === 0) return key;
  return (minor ? MINOR_KEYS : MAJOR_KEYS)[(((pitch(tonic) + semitones) % 12) + 12) % 12];
}

/** Semitones to go up from one key to another, from 0 to 11. */
export const keyDistance = (from, to) => (pitch(parseKey(to).tonic) - pitch(parseKey(from).tonic) + 12) % 12;

/** Kind of triad: 'M' (major), 'm' (minor) or 'd' (diminished and half-diminished). */
function triad(suffix) {
  if (/^(?:°|º|dim|ø|m(?:in)?7?\(?(?:b|-)5)/.test(suffix)) return 'd';
  return /^(?:m(?!aj)|-)/.test(suffix) ? 'm' : 'M';
}

/** Moves a chord and spells it for the key it lands in. What is not a chord comes back as it was. */
export function transposeChord(text, semitones, key) {
  const chord = parseChord(text);
  if (!chord) return text;
  const { tonic } = parseKey(key);
  const root = (pitch(chord.root) + semitones + 12) % 12;
  const steps = triad(chord.suffix) === 'd' ? PASSING_STEPS : KEY_STEPS;
  const name = spell(letterAbove(tonic[0], steps[(root - pitch(tonic) + 12) % 12]), root);
  if (!chord.bass) return name + chord.suffix;
  const bass = (pitch(chord.bass) + semitones + 12) % 12;
  return `${name}${chord.suffix}/${spell(letterAbove(name[0], BASS_STEPS[(bass - root + 12) % 12]), bass)}`;
}

export const NOTATIONS = {
  written: 'Como eu escrevi',
  br: 'Brasileira: C7M, C°, Cø',
  intl: 'Internacional: Cmaj7, Cdim, Cm7(b5)',
};
const TO_BR = [
  [/^º/, '°'],
  [/^dim7?/, '°'],
  [/^min/, 'm'],
  [/^-(?=7|6|9|11|$)/, 'm'],
  [/^aug7/, '7(#5)'],
  [/^aug|^\+(?!\d)/, '(#5)'],
  [/^maj$|^M$/, ''],
  [/(?<!7)(?:maj|M)(7|9|11|13)/g, (_, degree) => (degree === '7' ? '7M' : `7M(${degree})`)],
  [/^ø7/, 'ø'],
];
const TO_INTL = [
  [/^[°º]/, 'dim'],
  [/^ø7?/, 'm7(b5)'],
  [/7M/g, 'maj7'],
  [/^(m?)4$/, '$1sus4'],
];

/** The same chord in another way of writing. "7+" stays: in Brazil it is the major seventh, elsewhere it is not. */
export function inNotation(text, notation) {
  const rules = { br: TO_BR, intl: TO_INTL }[notation];
  const chord = rules && parseChord(text);
  if (!chord) return text;
  const suffix = rules.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), chord.suffix);
  return chord.root + suffix + (chord.bass && `/${chord.bass}`);
}

// Triads that belong to each key, in semitones from the tonic. The minor one includes the major fifth (E in Am).
const MAJOR_TRIADS = { 0: 'M', 2: 'm', 4: 'm', 5: 'M', 7: 'M', 9: 'm', 11: 'd' };
const MINOR_TRIADS = { 0: 'm', 2: 'd', 3: 'M', 5: 'm', 7: 'Mm', 8: 'M', 10: 'M', 11: 'd' };

/**
 * Best guess of the key from the chords: the key that contains most of them, with the last and the first chord as
 * tie-breakers, because songs tend to end (and start) on the tonic. Empty when there is no chord.
 */
export function guessKey(names) {
  const chords = names.map(parseChord).filter(Boolean);
  if (!chords.length) return '';
  const list = chords.map(({ root, suffix }) => ({ note: pitch(root), kind: triad(suffix) }));
  const score = key => {
    const { tonic, minor } = parseKey(key);
    const home = pitch(tonic);
    const triads = minor ? MINOR_TRIADS : MAJOR_TRIADS;
    const fits = ({ note, kind }) => (triads[(note - home + 12) % 12] ?? '').includes(kind);
    const isHome = ({ note, kind }) => note === home && kind === (minor ? 'm' : 'M');
    const inside = list.filter(fits).length / list.length;
    return inside * 10 + (isHome(list.at(-1)) ? 1.5 : 0) + (isHome(list[0]) ? 1 : 0);
  };
  return [...MAJOR_KEYS, ...MINOR_KEYS].reduce((best, key) => (score(key) > score(best) ? key : best));
}
