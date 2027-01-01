// The buttons of the stage. Big targets: whoever touches them is holding an instrument.
import { h } from '../kit/dom.js';

const tool = (label, onclick, props = {}) =>
  h('button', { type: 'button', class: 'stage-tool', onclick, ...props }, label);

/** Builds the frame of the stage. `actions` are the functions of stage.js; returns the parts that change. */
export function stageFrame(actions, { alone }) {
  const title = h('h1', { class: 'stage-title' });
  const detail = h('p', { class: 'stage-detail' });
  const beat = h('span', { class: 'beat', 'aria-hidden': 'true' });
  const message = h('p', { class: 'stage-message', role: 'status' });
  const sheet = h('div', { class: 'stage-sheet', tabindex: '0', role: 'region', 'aria-label': 'Cifra' });
  const scroll = tool('Rolar', actions.toggleScroll, { 'aria-pressed': 'false' });
  const speed = tool('1x', actions.nextSpeed, { 'aria-label': 'Velocidade da rolagem: 1x' });
  const metronome = tool('Batida', actions.nextMetronome);
  const previous = h('button', { type: 'button', class: 'stage-move', onclick: actions.previous }, 'Anterior');
  const next = h('button', { type: 'button', class: 'stage-move', onclick: actions.next }, 'Próxima');
  const element = h(
    'div',
    { class: 'stage' },
    h(
      'header',
      { class: 'stage-top' },
      h('div', { class: 'stage-heading' }, title, detail),
      beat,
      tool('Sair', actions.leave)
    ),
    message,
    sheet,
    h(
      'div',
      { class: 'stage-tools', role: 'toolbar', 'aria-label': 'Ajustes do palco' },
      tool('A−', () => actions.resize(-1), { 'aria-label': 'Diminuir a letra' }),
      tool('A+', () => actions.resize(1), { 'aria-label': 'Aumentar a letra' }),
      scroll,
      speed,
      metronome
    ),
    !alone && h('div', { class: 'stage-moves' }, previous, next)
  );
  return { element, title, detail, beat, message, sheet, scroll, speed, metronome, previous, next };
}
