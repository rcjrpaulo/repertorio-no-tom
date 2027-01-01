// Setlists: order, sets, breaks, total time and the key chosen for that night.
import { isIsoDate } from '../core/dates.js';
import { cleanNumber, cleanText } from '../core/text.js';
import { arrange, singerChoice } from './arrangement.js';
import { cleanCapo, cleanKey } from './songs.js';

const MAX_ITEMS = 300;
export const DEFAULT_GAP = 20; // seconds between two songs

const PARSE_ITEM = {
  song(raw, { songs, people }) {
    if (!songs.has(raw.songId)) return null;
    return {
      songId: raw.songId,
      key: cleanKey(raw.key),
      capo: cleanCapo(raw.capo),
      personId: people.has(raw.personId) ? raw.personId : '',
      note: cleanText(raw.note, 200),
    };
  },
  block: raw => ({ title: cleanText(raw.title, 60) || 'Bloco' }),
  break: raw => ({ minutes: Math.round(cleanNumber(raw.minutes, { min: 1, max: 240, fallback: 15 })) }),
};

/** A valid setlist from anything, without the songs that no longer exist. `known` has the ids as sets. */
export function parseSetlist(raw, known, makeId) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const seen = new Set();
  const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, MAX_ITEMS).flatMap(item => {
    const parse = Object.hasOwn(PARSE_ITEM, item?.type ?? '') && PARSE_ITEM[item.type];
    const content = parse && parse(item, known);
    if (!content) return [];
    const id = cleanText(item.id, 40);
    const unique = id && !seen.has(id) ? id : makeId();
    seen.add(unique);
    return [{ id: unique, type: item.type, ...content }];
  });
  return {
    id: cleanText(raw.id, 40),
    title: cleanText(raw.title, 120) || 'Sem nome',
    date: isIsoDate(raw.date) ? raw.date : '',
    notes: cleanText(raw.notes, 1000, { multiline: true }),
    targetMinutes: Math.round(cleanNumber(raw.targetMinutes, { max: 1440 })),
    gapSeconds: Math.round(cleanNumber(raw.gapSeconds, { max: 600, fallback: DEFAULT_GAP })),
    items,
  };
}

export const songItem = (id, songId) => ({ id, type: 'song', songId, key: '', capo: 0, personId: '', note: '' });

/** Key of a song in a setlist: the one chosen for the night, or the singer's, or as written. */
export function arrangeItem(song, item) {
  if (item.key) return arrange(song, item);
  return arrange(song, singerChoice(song, item.personId) ?? {});
}

/** What separates a song from the previous one, in words. */
const separatorText = item => (item.type === 'block' ? item.title : `Intervalo de ${item.minutes} min`);

/** Songs of the setlist in order: [{ item, song, number, arrangement, before }]; `before` are the sets and breaks above it. */
export function songsOf(setlist, songs) {
  const byId = new Map(songs.map(song => [song.id, song]));
  const result = [];
  let before = [];
  for (const item of setlist.items) {
    if (item.type !== 'song') {
      before.push(separatorText(item));
      continue;
    }
    const song = byId.get(item.songId);
    result.push({ item, song, number: result.length + 1, arrangement: arrangeItem(song, item), before });
    before = [];
  }
  return result;
}

/**
 * Time of the whole show, in seconds. The gap counts between two songs in a row; a break or a new set already separates them.
 * `untimed` is how many songs have no duration: while there is one, the total is only a minimum.
 */
export function timing(setlist, songs) {
  const byId = new Map(songs.map(song => [song.id, song]));
  const result = { music: 0, breaks: 0, gaps: 0, songs: 0, untimed: 0, blocks: [] };
  let block = null;
  let previous = null;
  const addToBlock = seconds => {
    if (block) block.seconds += seconds;
  };
  for (const item of setlist.items) {
    if (item.type === 'block') {
      block = { id: item.id, seconds: 0 };
      result.blocks.push(block);
    } else if (item.type === 'break') {
      result.breaks += item.minutes * 60;
      block = null;
    } else {
      const { seconds } = byId.get(item.songId);
      const gap = previous === 'song' ? setlist.gapSeconds : 0;
      result.songs++;
      result.untimed += seconds ? 0 : 1;
      result.music += seconds;
      result.gaps += gap;
      addToBlock(seconds + gap);
    }
    previous = item.type;
  }
  return { ...result, total: result.music + result.gaps + result.breaks };
}

/** Moves an item to another position and returns the new list. */
export function moveItem(items, id, to) {
  const item = items.find(entry => entry.id === id);
  if (!item) return items;
  const rest = items.filter(entry => entry !== item);
  rest.splice(Math.max(0, Math.min(to, rest.length)), 0, item);
  return rest;
}

/** Copy for another night: same songs, keys and notes, without the date. */
export const duplicateSetlist = (setlist, makeId) => ({
  ...setlist,
  id: makeId(),
  title: `${setlist.title} (cópia)`.slice(0, 120),
  date: '',
  items: setlist.items.map(item => ({ ...item, id: makeId() })),
});

/** The next shows first (closest date first), then the ones without a date, then the past ones (latest first). */
export function sortSetlists(setlists, today) {
  const group = ({ date }) => (!date ? 1 : date >= today ? 0 : 2);
  const byDate = (a, b) => (group(a) === 2 ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date));
  return [...setlists].sort((a, b) => group(a) - group(b) || byDate(a, b) || a.title.localeCompare(b.title, 'pt-BR'));
}
