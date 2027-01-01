// Everything the app stores and the only door to it: parseState() receives anything and returns a valid state.
import { cleanNumber, cleanText, newId } from '../core/text.js';
import { NOTATIONS } from './chords.js';
import { parseSetlist } from './setlists.js';
import { parseSong } from './songs.js';
import { STAGE_SIZES } from './stage.js';

export const LIMITS = { songs: 20 };
export const LIMITS_TEXT =
  'A versão gratuita guarda 20 músicas, com repertórios, tons por cantor e modo palco sem limite. A completa guarda quantas músicas você quiser.';

const listOf = value => (Array.isArray(value) ? value : []);

/** Gives an id to who has none or has a repeated one, so that a damaged record never hides another. */
function withUniqueIds(records, makeId) {
  const seen = new Set();
  return records.map(record => {
    const id = record.id && !seen.has(record.id) ? record.id : makeId();
    seen.add(id);
    return { ...record, id };
  });
}

const parsePerson = raw => ({ id: cleanText(raw?.id, 40), name: cleanText(raw?.name, 60) });

function parseSettings(raw) {
  const size = cleanNumber(raw?.stageSize, { min: 0, max: STAGE_SIZES.length - 1, fallback: 2 });
  return {
    notation: typeof raw?.notation === 'string' && Object.hasOwn(NOTATIONS, raw.notation) ? raw.notation : 'written',
    stageSize: Math.round(size),
    metronome: ['off', 'light', 'sound'].includes(raw?.metronome) ? raw.metronome : 'off',
    bandName: cleanText(raw?.bandName, 80),
  };
}

export function parseState(raw, makeId = newId) {
  const people = withUniqueIds(
    listOf(raw?.people)
      .map(parsePerson)
      .filter(({ name }) => name),
    makeId
  );
  const songs = withUniqueIds(
    listOf(raw?.songs)
      .map(song => parseSong(song, people))
      .filter(Boolean),
    makeId
  );
  const known = { songs: new Set(songs.map(({ id }) => id)), people: new Set(people.map(({ id }) => id)) };
  const setlists = withUniqueIds(
    listOf(raw?.setlists)
      .map(setlist => parseSetlist(setlist, known, makeId))
      .filter(Boolean),
    makeId
  );
  return { songs, people, setlists, settings: parseSettings(raw?.settings) };
}
