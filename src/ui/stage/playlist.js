// What the stage plays: a whole setlist or a single song, from the address ("lista:<id>:<position>" or "musica:<id>:<key>:<capo>").
import { arrange } from '../../domain/arrangement.js';
import { songsOf } from '../../domain/setlists.js';
import { cleanCapo, cleanKey } from '../../domain/songs.js';

export const setlistRoute = (id, index = 0) => `palco/lista:${id}:${index}`;
export const songRoute = (id, { key = '', capo = 0 } = {}) => `palco/musica:${id}:${encodeURIComponent(key)}:${capo}`;

/** { entries: [{ song, arrangement, note, before }], index, back, routeOf(index) } or null when there is nothing to play. */
export function readPlaylist(param, { songs, setlists }) {
  const [kind, id, first = '', capo = ''] = param.split(':');
  if (kind === 'musica') {
    const song = songs.find(entry => entry.id === id);
    if (!song) return null;
    const choice = { key: cleanKey(first), capo: cleanCapo(Number(capo)) };
    const arrangement = arrange(song, choice.key ? choice : {});
    return { entries: [{ song, arrangement, note: '', before: [] }], index: 0, back: `musica/${id}`, routeOf: null };
  }
  const setlist = setlists.find(entry => entry.id === id);
  const entries = setlist ? songsOf(setlist, songs).map(entry => ({ ...entry, note: entry.item.note })) : [];
  if (!entries.length) return null;
  const index = Math.min(Math.max(0, Math.trunc(Number(first)) || 0), entries.length - 1);
  return { entries, index, back: `repertorio/${id}`, routeOf: position => setlistRoute(id, position) };
}
