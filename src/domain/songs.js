// The songs of the person: what each one stores, search and the key of each singer.
import { cleanNumber, cleanText, searchable } from '../core/text.js';
import { MAX_CAPO } from './arrangement.js';
import { guessKey, parseKey } from './chords.js';
import { chordsOf, cleanSheet, parseSheet } from './sheet.js';

export const BEATS = [2, 3, 4, 6];
export const BPM = { min: 30, max: 260 };
const MAX_TAGS = 12;

const whole = (value, options) => Math.round(cleanNumber(value, options));
export const cleanKey = value => (typeof value === 'string' && parseKey(value) ? value : '');
export const cleanCapo = value => whole(value, { max: MAX_CAPO });

/** "Samba, casamento, samba" -> ['samba', 'casamento'] */
export function parseTags(value) {
  const list = Array.isArray(value) ? value : cleanText(value, 400).split(',');
  const tags = list.map(tag => cleanText(tag, 30).toLowerCase()).filter(Boolean);
  return [...new Set(tags)].slice(0, MAX_TAGS);
}

/** Keys per singer: one per person, only for who still exists. */
function parseSingerKeys(raw, people) {
  const known = new Set(people.map(({ id }) => id));
  const result = new Map();
  for (const entry of Array.isArray(raw) ? raw : []) {
    const key = cleanKey(entry?.key);
    if (key && known.has(entry.personId))
      result.set(entry.personId, { personId: entry.personId, key, capo: cleanCapo(entry.capo) });
  }
  return [...result.values()];
}

/** A valid song from anything, or null when there is neither title nor text to keep. */
export function parseSong(raw, people = []) {
  const title = cleanText(raw?.title, 120);
  const text = cleanSheet(raw?.text);
  if (!title && !text) return null;
  return {
    id: cleanText(raw.id, 40),
    title: title || 'Sem título',
    artist: cleanText(raw.artist, 120),
    key: cleanKey(raw.key),
    capo: cleanCapo(raw.capo),
    bpm: whole(raw.bpm, BPM),
    beats: BEATS.includes(raw.beats) ? raw.beats : 4,
    seconds: whole(raw.seconds, { max: 3600 }),
    tags: parseTags(raw.tags),
    notes: cleanText(raw.notes, 1000, { multiline: true }),
    text,
    keys: parseSingerKeys(raw.keys, people),
  };
}

/** Key suggested by the chords of a text. */
export const suggestKey = text => guessKey(chordsOf(parseSheet(text)));

/** Songs that have every word of the search in the title, artist or tags, in alphabetical order. */
export function searchSongs(songs, { query = '', tag = '' } = {}) {
  const words = searchable(query).split(/\s+/).filter(Boolean);
  return songs
    .filter(song => {
      const content = searchable([song.title, song.artist, ...song.tags].join(' '));
      return (!tag || song.tags.includes(tag)) && words.every(word => content.includes(word));
    })
    .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
}

export const allTags = songs =>
  [...new Set(songs.flatMap(song => song.tags))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

/** Sets (or, without a key, removes) the key of a singer in a song. Changes the song received. */
export function setSingerKey(song, personId, { key, capo = 0 }) {
  song.keys = song.keys.filter(entry => entry.personId !== personId);
  if (key) song.keys.push({ personId, key, capo });
}
