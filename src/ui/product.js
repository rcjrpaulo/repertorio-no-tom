// The product as the frame of the app expects it: stored data, limits, navigation and screens.
import { LIMITS, LIMITS_TEXT, parseState } from '../domain/state.js';
import { preferences } from './screens/preferences.js';
import { itemScreen, pickSongsScreen } from './screens/setlist-items.js';
import { setlistScreen } from './screens/setlist.js';
import { setlistFormScreen, setlistsScreen } from './screens/setlists.js';
import { singersScreen } from './screens/singers.js';
import { songFormScreen } from './screens/song-form.js';
import { songScreen } from './screens/song.js';
import { songsScreen } from './screens/songs.js';
import { stageScreen } from './screens/stage.js';

export const product = {
  // The store calls parse(raw); an arrow keeps any other argument out of it.
  parse: raw => parseState(raw),
  limits: LIMITS,
  limitsText: LIMITS_TEXT,
  settings: preferences,
  nav: [
    ['', 'Músicas'],
    ['repertorios', 'Repertórios'],
    ['cantores', 'Cantores'],
  ],
  sections: {
    musica: '',
    editar: '',
    repertorio: 'repertorios',
    dados: 'repertorios',
    escolher: 'repertorios',
    item: 'repertorios',
  },
  screens: {
    '': songsScreen,
    musica: songScreen,
    editar: songFormScreen,
    repertorios: setlistsScreen,
    repertorio: setlistScreen,
    dados: setlistFormScreen,
    escolher: pickSongsScreen,
    item: itemScreen,
    cantores: singersScreen,
    palco: stageScreen,
  },
};
