// One setlist: order, sets, breaks, time and the PDFs.
import { h, replace } from '../kit/dom.js';
import { button, confirmDialog, linkButton, toast } from '../kit/widgets.js';
import { saveFile, shareFile } from '../kit/files.js';
import { backLink, keepFocus, notFound, save, screen } from '../common.js';
import { makeSortable } from '../sortable.js';
import { setlistRoute } from '../stage/playlist.js';
import { longDate } from '../../core/dates.js';
import { newId, plural } from '../../core/text.js';
import { pdfName, setlistPdf, sheetsPdf } from '../../domain/documents.js';
import { duplicateSetlist, moveItem, songsOf, timing } from '../../domain/setlists.js';
import { formatTotal } from '../../domain/time.js';

const findIn = (state, id) => state.setlists.find(entry => entry.id === id);

export function setlistScreen(context) {
  const { param: id, store } = context;
  const setlist = findIn(store.get(), id);
  if (!setlist) return notFound('Repertórios', '#/repertorios');
  const summary = h('div', { class: 'card' });
  const list = h('ol', { class: 'list order-list' });
  const draw = () => {
    const state = store.get();
    const current = findIn(state, id);
    replace(summary, timeSummary(current, state.songs));
    keepFocus(list, () => replace(list, itemRows(current, state, move)));
  };
  const move = (itemId, to) => {
    save(context, state => {
      const target = findIn(state, id);
      target.items = moveItem(target.items, itemId, to);
    });
    draw();
  };
  makeSortable(list, { handle: '.grip', onmove: (element, index) => move(element.dataset.id, index) });
  draw();
  const add = item => {
    if (!save(context, state => findIn(state, id).items.push({ id: newId(), ...item }))) return;
    draw();
    list.lastElementChild.scrollIntoView?.({ block: 'center' });
  };
  const hasSongs = setlist.items.some(({ type }) => type === 'song');
  return screen(
    setlist.title,
    setlist.date && h('p', { class: 'hint' }, longDate(setlist.date)),
    h(
      'div',
      { class: 'actions spaced' },
      hasSongs && linkButton('Modo palco', `#/${setlistRoute(id)}`, { kind: 'primary' }),
      linkButton('Escolher músicas', `#/escolher/${id}`, { kind: hasSongs ? 'secondary' : 'primary' }),
      button('Pôr bloco', () => add({ type: 'block', title: `Bloco ${countOf(store.get(), id, 'block') + 1}` })),
      button('Pôr intervalo', () => add({ type: 'break', minutes: 15 }))
    ),
    summary,
    list,
    setlist.notes &&
      h('section', { class: 'card' }, h('h2', null, 'Anotações'), h('p', { class: 'pre-line' }, setlist.notes)),
    hasSongs && paperCard(context, id),
    h(
      'div',
      { class: 'actions spaced' },
      linkButton('Editar dados', `#/dados/${id}`),
      button('Duplicar', () => duplicate(context, id)),
      button('Excluir repertório', () => remove(context, setlist), { kind: 'danger' })
    ),
    backLink('Repertórios', '#/repertorios')
  );
}

const countOf = (state, id, type) => findIn(state, id).items.filter(item => item.type === type).length;

/** "Faltam 12 min" / "Passa 5 min", or nothing when no time was agreed. */
function againstTarget(total, targetMinutes) {
  if (!targetMinutes) return '';
  const difference = Math.round(total / 60) - targetMinutes;
  if (!difference) return `Fecha certinho com os ${formatTotal(targetMinutes * 60)} combinados.`;
  const size = formatTotal(Math.abs(difference) * 60);
  return difference < 0
    ? `Faltam ${size} para os ${formatTotal(targetMinutes * 60)} combinados.`
    : `Passa ${size} dos ${formatTotal(targetMinutes * 60)} combinados.`;
}

function timeSummary(setlist, songs) {
  const { music, gaps, breaks, total, untimed, songs: count } = timing(setlist, songs);
  if (!count) return h('p', null, 'Nenhuma música ainda. Toque em "Escolher músicas".');
  const parts = [
    `${formatTotal(music)} de música`,
    gaps && `${formatTotal(gaps)} entre uma e outra`,
    breaks && `${formatTotal(breaks)} de intervalo`,
  ];
  return [
    h('p', { class: 'total' }, formatTotal(total)),
    h('p', null, `${plural(count, 'música', 'músicas')}: ${parts.filter(Boolean).join(', ')}.`),
    h('p', null, againstTarget(total, setlist.targetMinutes)),
    untimed > 0 &&
      h(
        'p',
        { class: 'hint' },
        `${plural(untimed, 'música está', 'músicas estão')} sem duração, então o show vai durar mais do que isso.`
      ),
  ];
}

function itemRows(setlist, state, move) {
  const songs = new Map(songsOf(setlist, state.songs).map(entry => [entry.item.id, entry]));
  const blocks = new Map(timing(setlist, state.songs).blocks.map(({ id, seconds }) => [id, seconds]));
  const people = new Map(state.people.map(({ id, name }) => [id, name]));
  return setlist.items.map((item, index) => {
    const { name, title = name, detail, badge } = describeItem(item, songs.get(item.id), { blocks, people });
    return h(
      'li',
      { class: `item-${item.type}`, 'data-id': item.id },
      h('span', { class: 'grip', 'aria-hidden': 'true', title: 'Arraste para mudar a ordem' }, h('i'), h('i'), h('i')),
      h(
        'a',
        { class: 'row-link', href: `#/item/${setlist.id}:${item.id}` },
        h('strong', null, name),
        detail && h('span', { class: 'hint' }, detail)
      ),
      badge && h('span', { class: 'key-badge' }, badge),
      h(
        'span',
        { class: 'order-buttons' },
        button('↑', () => move(item.id, index - 1), { 'aria-label': `Subir ${title}`, disabled: index === 0 }),
        button('↓', () => move(item.id, index + 1), {
          'aria-label': `Descer ${title}`,
          disabled: index === setlist.items.length - 1,
        })
      )
    );
  });
}

function describeItem(item, entry, { blocks, people }) {
  if (item.type === 'block')
    return { name: item.title, detail: blocks.get(item.id) ? formatTotal(blocks.get(item.id)) : '' };
  if (item.type === 'break') return { name: `Intervalo de ${item.minutes} min` };
  const { song, number, arrangement } = entry;
  const detail = [people.get(item.personId), arrangement.capo && `capo ${arrangement.capo}`, item.note];
  return {
    name: `${number}. ${song.title}`,
    title: song.title,
    detail: detail.filter(Boolean).join(' · '),
    badge: arrangement.key,
  };
}

function paperCard(context, id) {
  const build = kind => {
    const state = context.store.get();
    const setlist = findIn(state, id);
    return kind === 'lista'
      ? setlistPdf(setlist, state.songs, state.settings)
      : sheetsPdf(
          setlist.title,
          songsOf(setlist, state.songs).map(entry => ({ ...entry, note: entry.item.note })),
          state.settings
        );
  };
  const title = findIn(context.store.get(), id).title;
  const files = kind => [
    button(`Baixar`, () => saveFile(pdfName(kind, title), build(kind), 'application/pdf'), {
      'aria-label': `Baixar PDF: ${kind}`,
    }),
    button(`Enviar`, () => shareFile(pdfName(kind, title), build(kind), 'application/pdf'), {
      'aria-label': `Enviar PDF: ${kind}`,
    }),
  ];
  return h(
    'section',
    { class: 'card' },
    h('h2', null, 'Em papel'),
    h(
      'div',
      { class: 'paper-row' },
      h('p', null, h('strong', null, 'Lista para o chão. '), 'Nomes e tons na maior letra que couber.'),
      h('div', { class: 'actions' }, files('lista'))
    ),
    h(
      'div',
      { class: 'paper-row' },
      h('p', null, h('strong', null, 'Cifras do show. '), 'Todas as músicas, no tom desta noite.'),
      h('div', { class: 'actions' }, files('cifras'))
    )
  );
}

function duplicate(context, id) {
  const copy = duplicateSetlist(findIn(context.store.get(), id), newId);
  if (!save(context, state => state.setlists.push(copy))) return;
  toast('Cópia criada. Mude o nome e a data em "Editar dados".');
  context.go(`repertorio/${copy.id}`);
}

async function remove(context, { id, title }) {
  const agreed = await confirmDialog({
    title: `Excluir "${title}"?`,
    text: 'As músicas continuam na sua pasta. O repertório não volta.',
    confirmLabel: 'Excluir',
    danger: true,
  });
  if (!agreed || !save(context, state => (state.setlists = state.setlists.filter(entry => entry.id !== id)))) return;
  toast('Repertório excluído.');
  context.go('repertorios');
}
