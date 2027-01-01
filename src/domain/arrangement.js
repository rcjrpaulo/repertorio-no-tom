// Which key sounds, which shape the hand plays and where the capo goes.
import { keyDistance, parseKey, transposeKey } from './chords.js';

export const MAX_CAPO = 11;

/** The key people hear: a capo on fret n raises everything by n semitones. */
export const soundingKey = (shape, capo) => transposeKey(shape, capo);
/** The chords the hand plays to sound in `key` with the capo on fret `capo`. */
export const shapeKey = (key, capo) => transposeKey(key, -capo);

/** The key the song sounds in as it was written. Empty when the person did not say the key. */
export const originalKey = song => (song.key ? soundingKey(song.key, song.capo) : '');

/**
 * Resolves what to show. `choice` is { key, capo }: the sounding key and the capo chosen for a singer or a night; empty
 * means as written. Returns { key, capo, shape, semitones }, where `semitones` moves the written chords.
 */
export function arrange(song, choice = {}) {
  if (!song.key) return { key: '', capo: song.capo, shape: '', semitones: 0 };
  const key = choice.key || originalKey(song);
  const capo = choice.key ? (choice.capo ?? 0) : (choice.capo ?? song.capo);
  const wanted = shapeKey(key, capo);
  const semitones = keyDistance(song.key, wanted);
  // Same chords as written: keep the spelling the person used, even when it is not the usual one.
  return { key, capo, shape: semitones ? wanted : song.key, semitones };
}

/** What was chosen for a singer in this song, or null. */
export const singerChoice = (song, personId) => song.keys.find(entry => entry.personId === personId) ?? null;

const OPEN_SHAPES = { major: ['C', 'A', 'G', 'E', 'D'], minor: ['Am', 'Em', 'Dm'] };

/** Capo positions up to fret 7 that let the person play with open-chord shapes: [{ capo, shape }]. */
export function easyShapes(key) {
  const parsed = parseKey(key);
  if (!parsed) return [];
  return OPEN_SHAPES[parsed.minor ? 'minor' : 'major']
    .map(shape => ({ shape, capo: keyDistance(shape, key) }))
    .filter(({ capo }) => capo <= 7)
    .sort((a, b) => a.capo - b.capo);
}

/** "tom D, capotraste na 2ª casa (forma de C)" */
export function describeArrangement({ key, capo, shape }) {
  if (!key) return 'sem tom definido';
  return capo ? `tom ${key}, capotraste na ${capo}ª casa (forma de ${shape})` : `tom ${key}`;
}
