// Small things every screen of this product uses.
import { h } from './kit/dom.js';
import { toast } from './kit/widgets.js';
import { MAJOR_KEYS, MINOR_KEYS, parseKey } from '../domain/chords.js';
import { MAX_CAPO } from '../domain/arrangement.js';

/** Changes the stored data. When the device refuses, tells the person and returns false. */
export function save({ store }, change) {
  const saved = store.update(change);
  if (!saved) toast('O aparelho não deixou salvar. Libere espaço e tente de novo.');
  return saved;
}

/** Keys with the same mode as `like`, keeping its own name when it is an unusual one ("Gb"). */
export function keyOptions(like) {
  const list = parseKey(like).minor ? MINOR_KEYS : MAJOR_KEYS;
  return (list.includes(like) ? list : [like, ...list]).map(key => [key, key]);
}

export const allKeyOptions = [...MAJOR_KEYS, ...MINOR_KEYS].map(key => [key, key]);

export const capoOptions = Array.from({ length: MAX_CAPO + 1 }, (_, fret) => [
  String(fret),
  fret ? `${fret}ª casa` : 'Sem capotraste',
]);

export const screen = (title, ...children) => h('div', { class: 'screen' }, h('h1', null, title), ...children);

export const backLink = (label, href) => h('p', { class: 'back' }, h('a', { href }, `‹ ${label}`));

/** Screen for an address that points to something that was erased. */
export const notFound = (label, href) =>
  screen('Não encontramos isso', h('p', null, 'Pode ter sido excluído.'), backLink(label, href));

const identity = element => element.getAttribute('aria-label') || element.name || element.textContent;

/** Redraws part of the screen and puts the focus back on the same control, so that the keyboard does not lose its place. */
export function keepFocus(container, draw) {
  const active = document.activeElement;
  const wanted = container.contains(active) ? identity(active) : null;
  draw();
  if (wanted === null) return;
  const same = [...container.querySelectorAll('button, select, input, a')].find(
    element => identity(element) === wanted
  );
  // The control may have been turned off (the song got to the top): its neighbour takes over.
  const target = same?.disabled ? same.parentElement.querySelector(':enabled') : same;
  target?.focus({ preventScroll: true });
}
