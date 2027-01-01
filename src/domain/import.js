// Reads .txt and ChordPro files the person already has.
import { cleanText } from '../core/text.js';
import { cleanSheet, parseDirective } from './sheet.js';
import { BPM, BEATS, cleanKey, suggestKey } from './songs.js';
import { parseDuration } from './time.js';

export const MAX_FILE_BYTES = 500_000;

/** Names of the data at the top of a file, in ChordPro and in the .txt this app writes. */
const FIELDS = {
  t: 'title',
  title: 'title',
  titulo: 'title',
  artist: 'artist',
  subtitle: 'subtitle',
  st: 'subtitle',
  composer: 'subtitle',
  artista: 'artist',
  key: 'key',
  tom: 'key',
  capo: 'capo',
  capotraste: 'capo',
  tempo: 'bpm',
  bpm: 'bpm',
  time: 'beats',
  duration: 'seconds',
  duracao: 'seconds',
};
const withoutAccents = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const fieldOf = name => {
  const plain = withoutAccents(name).toLowerCase();
  return Object.hasOwn(FIELDS, plain) ? FIELDS[plain] : null;
};
const numberIn = (text, { min = 0, max }) => {
  const number = Math.round(parseFloat(text));
  return number >= min && number <= max ? number : 0;
};
/** ChordPro allows the duration in seconds ("268") or in minutes and seconds ("4:28"). */
const secondsIn = text => (/^\d{3,4}$/.test(text) ? numberIn(text, { max: 3600 }) : (parseDuration(text) ?? 0));
const READ = {
  title: text => cleanText(text, 120),
  artist: text => cleanText(text, 120),
  subtitle: text => cleanText(text, 120),
  key: text =>
    cleanKey(
      text
        .replace(/♯/g, '#')
        .replace(/♭/g, 'b')
        .replace(/\s*(?:min|menor)$/i, 'm')
    ),
  capo: text => numberIn(text, { max: 11 }),
  bpm: text => numberIn(text, BPM),
  beats: text => (BEATS.includes(parseInt(text, 10)) ? parseInt(text, 10) : 4),
  seconds: secondsIn,
};

/** "Tom: G" -> { name: 'Tom', value: 'G' } */
const headerLine = line => {
  const match = /^\s*(\p{L}+)\s*:\s*(\S.*)$/u.exec(line);
  return match && { name: match[1], value: match[2].trim() };
};

function readSong(lines, fallbackTitle, isChordPro) {
  const song = {};
  const body = [];
  for (const line of lines) {
    if (isChordPro && line.startsWith('#')) continue; // a note for whoever edits the file, as the format defines
    const atTop = !body.some(text => text.trim());
    const data = parseDirective(line) ?? (atTop ? headerLine(line) : null);
    const field = data && fieldOf(data.name);
    if (!field) body.push(line);
    else if (!song[field]) song[field] = READ[field](data.value.trim());
  }
  const text = cleanSheet(body.join('\n'));
  if (!text && !song.title) return null;
  const { subtitle = '', ...data } = song;
  const artist = data.artist || subtitle; // many files write the artist as the subtitle
  return { ...data, artist, title: data.title || fallbackTitle, key: data.key || suggestKey(text), text };
}

/** All the songs of a file. ChordPro separates them with {new_song}. */
export function readSongFile(content, fileName) {
  const isChordPro = /\.(?:cho|crd|chopro|chord|pro)$/i.test(fileName);
  const title = cleanText(fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), 120) || 'Sem título';
  const groups = [[]];
  for (const line of content
    .replace(/^\ufeff/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')) {
    if (['new_song', 'ns'].includes(parseDirective(line)?.name)) groups.push([]);
    else groups.at(-1).push(line);
  }
  return groups.map(lines => readSong(lines, title, isChordPro)).filter(Boolean);
}
