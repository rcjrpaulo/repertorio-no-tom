// Stage mode: the song in big letters on a black background, without any need to look for anything.
import { h, replace } from '../kit/dom.js';
import { notFound } from '../common.js';
import { sheetView } from '../sheet-view.js';
import { stageFrame } from '../stage/controls.js';
import { createAutoScroll } from '../stage/auto-scroll.js';
import { createMetronome } from '../stage/metronome.js';
import { readPlaylist } from '../stage/playlist.js';
import { keepScreenOn } from '../stage/wake-lock.js';
import { parseSheet, transposeSheet } from '../../domain/sheet.js';
import { DEFAULT_SECONDS, SPEEDS, STAGE_SIZES, stageAction } from '../../domain/stage.js';

const METRONOMES = { off: 'Batida', light: 'Batida: luz', sound: 'Batida: som' };
const WAKE_MESSAGES = {
  on: '',
  unsupported:
    'Este aparelho não deixa o app manter a tela acesa. Antes de tocar, aumente o tempo de tela nos ajustes do aparelho.',
  refused:
    'O aparelho não deixou manter a tela acesa agora (pode ser bateria baixa ou economia de energia). Aumente o tempo de tela nos ajustes.',
};

/** Ends the stage that is open. The frame of the app swaps screens without telling the old one. */
let closeCurrent = () => {};

export function stageScreen(context) {
  closeCurrent();
  const state = context.store.get();
  const playlist = readPlaylist(context.param, state);
  if (!playlist) return notFound('Repertórios', '#/repertorios');
  const stage = openStage(context, playlist, state.settings);
  closeCurrent = () => {
    stage.close();
    closeCurrent = () => {};
  };
  return stage.element;
}

function openStage(context, { entries, index, back, routeOf }, settings) {
  let speed = SPEEDS.indexOf(1);
  let size = settings.stageSize;
  let mode = settings.metronome;
  const current = () => entries[index];
  const remember = change => context.store.update(state => change(state.settings));

  const actions = {
    previous: () => show(index - 1),
    next: () => show(index + 1),
    forward: () => turnPage(parts.sheet, 1) || show(index + 1),
    back: () => turnPage(parts.sheet, -1) || show(index - 1),
    leave: () => context.go(back),
    toggleScroll() {
      if (scroller.running) scroller.stop();
      else scroller.start();
      drawScroll();
    },
    nextSpeed() {
      speed = (speed + 1) % SPEEDS.length;
      drawScroll();
    },
    nextMetronome() {
      const modes = Object.keys(METRONOMES);
      mode = modes[(modes.indexOf(mode) + 1) % modes.length];
      remember(stored => (stored.metronome = mode));
      beat();
    },
    resize(step) {
      size = Math.max(0, Math.min(STAGE_SIZES.length - 1, size + step));
      remember(stored => (stored.stageSize = size));
      drawSize();
    },
  };
  const parts = stageFrame(actions, { alone: entries.length === 1 });
  const scroller = createAutoScroll(parts.sheet, {
    pace: () => ({ seconds: current().song.seconds || DEFAULT_SECONDS, speed: SPEEDS[speed] }),
    onend: () => drawScroll(),
  });
  const metronome = createMetronome({
    onbeat(accent) {
      parts.beat.className = `beat on${accent ? ' accent' : ''}`;
      setTimeout(() => (parts.beat.className = 'beat'), 90);
    },
  });

  const drawSize = () => parts.sheet.style.setProperty('font-size', `${STAGE_SIZES[size]}rem`);
  const drawScroll = () => drawPace(parts, scroller.running, SPEEDS[speed]);
  function beat() {
    const { bpm, beats } = current().song;
    parts.metronome.textContent = bpm ? METRONOMES[mode] : 'Sem BPM';
    parts.metronome.disabled = !bpm;
    parts.beat.hidden = !bpm || mode === 'off';
    if (parts.beat.hidden) metronome.stop();
    else metronome.start({ bpm, beats, sound: mode === 'sound' });
  }
  function show(position) {
    if (position < 0 || position >= entries.length) return;
    index = position;
    drawSong(parts, entries, index, settings.notation);
    scroller.reset();
    beat();
    // The address follows the song: reloading the page in the middle of the show opens the same one.
    if (routeOf) window.history.replaceState(null, '', `#/${routeOf(index)}`);
  }

  parts.element.addEventListener('pointerdown', metronome.wake);
  drawSize();
  show(index);
  drawScroll();
  const release = connectDevice(actions, state => (parts.message.textContent = WAKE_MESSAGES[state]));
  return {
    element: parts.element,
    close() {
      release();
      scroller.stop();
      metronome.close();
    },
  };
}

function drawPace({ scroll, speed }, running, value) {
  const label = `${String(value).replace('.', ',')}x`;
  scroll.textContent = running ? 'Parar' : 'Rolar';
  scroll.setAttribute('aria-pressed', String(running));
  speed.textContent = label;
  speed.setAttribute('aria-label', `Velocidade da rolagem: ${label}`);
}

/** Scrolls almost one screen. Returns false when there is nothing more in that direction. */
function turnPage(sheet, direction) {
  const limit = sheet.scrollHeight - sheet.clientHeight;
  if (direction > 0 ? sheet.scrollTop >= limit - 4 : sheet.scrollTop <= 4) return false;
  sheet.scrollTop += direction * sheet.clientHeight * 0.8;
  return true;
}

/** Title, key and chords of the song, and what comes after it. */
function drawSong(parts, entries, index, notation) {
  const { song, arrangement, note, before } = entries[index];
  const { key, capo, shape } = arrangement;
  const following = entries[index + 1];
  parts.title.textContent = entries.length > 1 ? `${index + 1}. ${song.title}` : song.title;
  replace(
    parts.detail,
    key && h('strong', null, `Tom ${key}`),
    capo > 0 && h('strong', null, shape ? `Capo ${capo} (forma de ${shape})` : `Capo ${capo}`),
    [...before, note].filter(Boolean).map(text => h('span', null, text))
  );
  const lines = transposeSheet(parseSheet(song.text), arrangement, notation);
  const isEmpty = lines.every(({ kind }) => kind === 'empty');
  replace(
    parts.sheet,
    isEmpty ? h('p', null, 'Esta música ainda não tem cifra.') : sheetView(lines),
    following &&
      h(
        'p',
        { class: 'stage-following' },
        ['A seguir', ...following.before, `${index + 2}. ${following.song.title}`].join(' · '),
        following.arrangement.key && ` (${following.arrangement.key})`
      )
  );
  parts.previous.disabled = index === 0;
  parts.next.disabled = !following;
}

/** Keyboard, Bluetooth pedal, full screen and screen always on. Returns the function that undoes everything. */
function connectDevice(actions, onwake) {
  const onkey = event => {
    const action = event.ctrlKey || event.metaKey || event.altKey ? null : stageAction(event.key);
    if (!action) return;
    event.preventDefault();
    actions[action]();
  };
  const onleave = () => closeCurrent();
  window.addEventListener('keydown', onkey);
  window.addEventListener('hashchange', onleave);
  const releaseScreen = keepScreenOn(onwake);
  // Refused when the page opened without a touch: the stage already covers the whole window anyway.
  document.documentElement.requestFullscreen?.().catch(() => {});
  return () => {
    window.removeEventListener('keydown', onkey);
    window.removeEventListener('hashchange', onleave);
    releaseScreen();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
}
