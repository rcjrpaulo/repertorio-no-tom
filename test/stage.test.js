import test from 'node:test';
import assert from 'node:assert/strict';
import { click, openDom, until, wait } from './_dom.js';
import { startApp } from '../src/ui/kit/app.js';
import { product } from '../src/ui/product.js';
import { createAutoScroll } from '../src/ui/stage/auto-scroll.js';
import { createMetronome } from '../src/ui/stage/metronome.js';
import { keepScreenOn } from '../src/ui/stage/wake-lock.js';

const config = { name: 'R', slug: 'r', salesOn: false, platform: 'web', siteUrl: '' };
const DATA = {
  people: [{ id: 'p', name: 'Ana' }],
  songs: [
    {
      id: 'a',
      title: 'Primeira',
      key: 'G',
      text: 'G\nOi',
      seconds: 100,
      bpm: 240,
      keys: [{ personId: 'p', key: 'Bb', capo: 3 }],
    },
    { id: 'b', title: 'Segunda', key: 'C', text: 'C\nTchau' },
    { id: 'c', title: 'Terceira', capo: 2 },
  ],
  setlists: [
    {
      id: 's',
      title: 'Show',
      items: [
        { id: '1', type: 'song', songId: 'a', personId: 'p', note: 'devagar' },
        { id: '2', type: 'break', minutes: 10 },
        { id: '3', type: 'song', songId: 'b' },
        { id: '4', type: 'song', songId: 'c' },
      ],
    },
  ],
};

/** jsdom has no layout: gives the scrolling area a size and a scroll position that respects it. */
function giveSize(element, content, view) {
  let top = 0;
  Object.defineProperties(element, {
    scrollHeight: { value: content, configurable: true },
    clientHeight: { value: view, configurable: true },
    scrollTop: {
      get: () => top,
      set(value) {
        top = Math.max(0, Math.min(content - view, value));
      },
      configurable: true,
    },
  });
}

async function openStage(t, path, { frames = [] } = {}) {
  const page = openDom('<div id="app"></div>', { url: `https://example.test/app/#/${path}` });
  t.after(async () => {
    await leave(page);
    page.close();
  });
  page.window.requestAnimationFrame = callback => frames.push(callback);
  const map = new Map([['r:data', JSON.stringify(DATA)]]);
  const storage = {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: () => {},
  };
  const context = await startApp(product, { root: document.getElementById('app'), config, storage });
  return { ...page, context };
}
/** Any other address closes the stage, its timers and its listeners. */
const leave = async ({ window }) => {
  window.location.hash = '#/cantores';
  await until(() => !document.querySelector('.stage'));
};
const title = () => document.querySelector('.stage-title').textContent;
const press = (key, props = {}) =>
  window.dispatchEvent(Object.assign(new window.Event('keydown', { cancelable: true }), { key, ...props }));

test('the stage shows the song of the night, in the key of the singer', async t => {
  const { window } = await openStage(t, 'palco/lista:s:0');
  assert.equal(title(), '1. Primeira');
  const detail = document.querySelector('.stage-detail').textContent;
  assert.match(detail, /Tom Bb/);
  assert.match(detail, /Capo 3 \(forma de G\)/);
  assert.match(detail, /devagar/);
  assert.match(
    document.querySelector('.stage-following').textContent,
    /A seguir · Intervalo de 10 min · 2\. Segunda \(C\)/
  );
  assert.match(document.querySelector('.stage-message').textContent, /não deixa o app manter a tela acesa/);
  assert.equal(window.location.hash, '#/palco/lista:s:0');
});

test('buttons and pedal change the song, and the address goes along', async t => {
  const { window } = await openStage(t, 'palco/lista:s:9');
  assert.equal(title(), '3. Terceira'); // a position that does not exist stops at the last one
  assert.match(document.querySelector('.stage-detail').textContent, /^Capo 2$/);
  assert.match(document.querySelector('.stage-sheet').textContent, /ainda não tem cifra/);
  press('ArrowRight');
  assert.equal(title(), '3. Terceira');
  click('Anterior');
  assert.equal(title(), '2. Segunda');
  assert.equal(window.location.hash, '#/palco/lista:s:1');
  press('ArrowLeft');
  assert.equal(title(), '1. Primeira');
  press('ArrowLeft');
  assert.equal(title(), '1. Primeira');
  press('ArrowRight', { ctrlKey: true }); // a shortcut of the browser, not the pedal
  press('x');
  assert.equal(title(), '1. Primeira');
  click('Próxima');
  assert.equal(title(), '2. Segunda');
});

test('the page pedal reads the whole song before changing it', async t => {
  await openStage(t, 'palco/lista:s:0');
  const sheet = document.querySelector('.stage-sheet');
  giveSize(sheet, 1000, 400); // limit 600; each step goes 0.8 x 400 = 320
  press('PageDown');
  assert.equal(sheet.scrollTop, 320);
  press('ArrowDown');
  assert.equal(sheet.scrollTop, 600);
  press('PageUp');
  assert.equal(sheet.scrollTop, 280);
  press('PageDown');
  press('PageDown');
  assert.equal(title(), '2. Segunda');
  assert.equal(sheet.scrollTop, 0);
  press('PageUp');
  assert.equal(title(), '1. Primeira');
});

test('letter size and metronome are remembered', async t => {
  const { context } = await openStage(t, 'palco/lista:s:0');
  document.querySelector('[aria-label="Aumentar a letra"]').click();
  assert.equal(context.store.get().settings.stageSize, 3);
  for (let i = 0; i < 9; i++) document.querySelector('[aria-label="Diminuir a letra"]').click();
  assert.equal(context.store.get().settings.stageSize, 0);
  assert.equal(document.querySelector('.stage-sheet').style.getPropertyValue('font-size'), '1rem');
  const beat = document.querySelector('.beat');
  assert.equal(beat.hidden || beat.hasAttribute('hidden'), true);
  click('Batida');
  assert.equal(context.store.get().settings.metronome, 'light');
  await until(() => beat.className.includes('on accent'));
  await until(() => beat.className === 'beat');
  click('Batida: luz');
  document.querySelector('.stage').dispatchEvent(new window.Event('pointerdown'));
  click('Batida: som');
  assert.equal(context.store.get().settings.metronome, 'off');
  click('Próxima'); // without BPM there is nothing to count
  assert.match(document.querySelector('.stage-tools').textContent, /Sem BPM/);
});

test('scrolling starts, changes speed and stops', async t => {
  const frames = [];
  await openStage(t, 'palco/lista:s:0', { frames });
  const sheet = document.querySelector('.stage-sheet');
  giveSize(sheet, 2000, 400);
  const button = [...document.querySelectorAll('.stage-tool')].find(({ textContent }) => textContent === 'Rolar');
  click('1x');
  click('1,25x');
  click('Rolar');
  assert.equal(button.textContent, 'Parar');
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  sheet.scrollTop = 500; // by hand
  frames.shift()(1000);
  frames.shift()(1200);
  // 0.2 s at 1.5x = 0.3 s of 100 s in 2000 px: 6 px further
  assert.ok(Math.abs(sheet.scrollTop - 506) < 0.01, String(sheet.scrollTop));
  click('Parar');
  assert.equal(button.textContent, 'Rolar');
  frames.shift()(1400);
  assert.equal(frames.length, 0);
  click('Próxima'); // without duration, the default is used
  giveSize(sheet, 401, 400);
  click('Rolar');
  for (let now = 0; frames.length; now += 1000) frames.shift()(now);
  assert.equal(button.textContent, 'Rolar');
});

test('one song alone, in the key of its screen, with Esc to leave', async t => {
  const { window } = await openStage(t, 'palco/musica:a:F%23:0');
  assert.equal(title(), 'Primeira');
  assert.match(document.querySelector('.stage-detail').textContent, /^Tom F#$/);
  assert.equal(document.querySelector('.stage-moves'), null);
  press('ArrowRight');
  assert.equal(title(), 'Primeira');
  press('Escape');
  await until(() => window.location.hash === '#/musica/a' && !document.querySelector('.stage'));
  press('ArrowRight'); // the listener went away with the stage
  click('Modo palco');
  await until(() => document.querySelector('.stage'));
  assert.match(document.querySelector('.stage-detail').textContent, /^Tom G$/);
});

test('opening again closes what was open before, and the full screen ends on the way out', async t => {
  const calls = [];
  const page = await openStage(t, 'palco/lista:s:0');
  document.documentElement.requestFullscreen = async () => calls.push('enter');
  document.exitFullscreen = async () => calls.push('exit');
  Object.defineProperty(document, 'fullscreenElement', { value: document.documentElement });
  page.context.render(); // as when another tab saves
  press('ArrowRight');
  assert.equal(title(), '2. Segunda'); // one step, not two
  await leave(page);
  assert.deepEqual(calls, ['exit', 'enter', 'exit']);
});

test('a full screen that the browser refuses changes nothing', async t => {
  const page = await openStage(t, 'palco/lista:s:0');
  const refuse = async () => {
    throw new Error('no gesture');
  };
  document.documentElement.requestFullscreen = refuse;
  document.exitFullscreen = refuse;
  Object.defineProperty(document, 'fullscreenElement', { value: document.documentElement });
  page.context.render();
  await wait();
  assert.equal(title(), '1. Primeira');
});

test('the screen lock is asked again when the app comes back, and released at the end', async () => {
  const log = [];
  const page = new EventTarget();
  page.visibilityState = 'visible';
  const api = { request: async type => (log.push(type), { release: () => log.push('release') }) };
  const release = keepScreenOn(state => log.push(state), { api, page });
  await wait();
  page.visibilityState = 'hidden';
  page.dispatchEvent(new Event('visibilitychange'));
  await wait();
  page.visibilityState = 'visible';
  page.dispatchEvent(new Event('visibilitychange'));
  await wait();
  release();
  page.dispatchEvent(new Event('visibilitychange'));
  await wait();
  assert.deepEqual(log, ['screen', 'on', 'screen', 'on', 'release']);
});

test('a lock that arrives after the stage closed is released, and a refused one is told', async () => {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const log = [];
  keepScreenOn(state => log.push(state), {
    api: { request: async () => ({ release: () => log.push('release') }) },
    page,
  })();
  await wait();
  assert.deepEqual(log, ['release']);
  const refused = keepScreenOn(state => log.push(state), {
    api: { request: () => Promise.reject(new Error('battery')) },
    page,
  });
  await wait();
  refused();
  assert.deepEqual(log, ['release', 'refused']);
});

test('starting twice does not run two scrolls', () => {
  const frames = [];
  const element = { scrollTop: 10, scrollHeight: 1000, clientHeight: 100 };
  const scroll = createAutoScroll(element, {
    pace: () => ({ seconds: 10, speed: 1 }),
    onend: () => {},
    requestFrame: frame => frames.push(frame),
  });
  scroll.start();
  scroll.start();
  assert.equal(frames.length, 1);
  scroll.stop();
});

/** Sound card for the tests: the clock is moved by hand. */
function fakeAudio(state = 'running') {
  const log = { clicks: [], closed: 0, resumed: 0 };
  class AudioContext {
    state = state;
    currentTime = 5;
    destination = {};
    createOscillator = () => ({
      frequency: {},
      connect: target => target,
      start: time => log.clicks.push(time),
      stop() {},
    });
    createGain = () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} });
    async resume() {
      log.resumed++;
      if (log.refuse) throw new Error('closed');
      this.state = 'running';
    }
    close = () => log.closed++;
  }
  return { AudioContext, log };
}

test('the sound metronome schedules the first beat on the clock of the sound card', async () => {
  const { AudioContext, log } = fakeAudio();
  const beats = [];
  const metronome = createMetronome({ onbeat: accent => beats.push(accent), AudioContext });
  metronome.start({ bpm: 120, beats: 2, sound: true });
  assert.ok(Math.abs(log.clicks[0] - 5.1) < 1e-9); // 0.1 s ahead of the clock, which was at 5
  await until(() => beats.length === 1);
  assert.equal(beats[0], true);
  metronome.close();
  assert.equal(log.closed, 1);
});

test('sound blocked by the browser: the light works at once and the sound comes after the touch', async () => {
  const { AudioContext, log } = fakeAudio('suspended');
  log.refuse = true;
  const metronome = createMetronome({ onbeat: () => {}, AudioContext, now: () => 0 });
  metronome.start({ bpm: 60, beats: 4, sound: true });
  await wait();
  assert.equal(log.clicks.length, 0);
  log.refuse = false;
  await metronome.wake();
  assert.equal(log.resumed, 2);
  assert.equal(log.clicks.length, 1);
  await metronome.wake();
  assert.equal(log.resumed, 2);
  metronome.stop();
  metronome.close();
});

test('a metronome stopped while waiting for the sound stays stopped', async () => {
  const { AudioContext, log } = fakeAudio('suspended');
  const metronome = createMetronome({ onbeat: () => {}, AudioContext, now: () => 0 });
  metronome.start({ bpm: 60, beats: 4, sound: true });
  metronome.stop();
  await wait();
  assert.equal(log.clicks.length, 0);
  metronome.close();
});

test('inside the Android app the window is kept on and released', () => {
  const log = [];
  const release = keepScreenOn(state => log.push(state), {
    api: null,
    page: null,
    shell: { keepScreenOn: on => log.push(on) },
  });
  assert.deepEqual(log, [true, 'on']);
  release();
  assert.deepEqual(log, [true, 'on', false]);
});
