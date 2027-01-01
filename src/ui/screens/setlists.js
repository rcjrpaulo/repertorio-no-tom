// "Repertórios": the list of shows and the form with the data of each one.
import { h } from '../kit/dom.js';
import { button, emptyState, field, form, linkButton, showErrors } from '../kit/widgets.js';
import { backLink, notFound, save, screen } from '../common.js';
import { brDate, localIso } from '../../core/dates.js';
import { newId, plural } from '../../core/text.js';
import { DEFAULT_GAP, sortSetlists, timing } from '../../domain/setlists.js';
import { formatTotal } from '../../domain/time.js';

const setlistRow = (setlist, songs) => {
  const { songs: count, total } = timing(setlist, songs);
  return h(
    'li',
    null,
    h(
      'a',
      { class: 'row-link', href: `#/repertorio/${setlist.id}` },
      h('strong', null, setlist.title),
      h(
        'span',
        { class: 'hint' },
        [brDate(setlist.date), plural(count, 'música', 'músicas'), total && formatTotal(total)]
          .filter(Boolean)
          .join(' · ')
      )
    )
  );
};

export function setlistsScreen({ store }) {
  const { setlists, songs } = store.get();
  const create = linkButton('Novo repertório', '#/dados/novo', { kind: 'primary' });
  if (!setlists.length)
    return screen(
      'Repertórios',
      emptyState(
        'Monte o show antes de subir no palco',
        'Escolha as músicas, arraste para pôr em ordem, divida em blocos e veja quanto tempo dá. Depois é só abrir o modo palco ou imprimir a lista.',
        create
      )
    );
  return screen(
    'Repertórios',
    h('div', { class: 'actions spaced' }, create),
    h(
      'ul',
      { class: 'list' },
      sortSetlists(setlists, localIso()).map(setlist => setlistRow(setlist, songs))
    )
  );
}

const EMPTY = { title: '', date: '', notes: '', targetMinutes: 0, gapSeconds: DEFAULT_GAP };
const inRange = (value, max) => value === null || (value >= 0 && value <= max);

/** "#/dados/novo" creates; "#/dados/<id>" changes. */
export function setlistFormScreen(context) {
  const { param, store } = context;
  const isNew = param === 'novo';
  const setlist = isNew ? EMPTY : store.get().setlists.find(({ id }) => id === param);
  if (!setlist) return notFound('Repertórios', '#/repertorios');
  const back = isNew ? '#/repertorios' : `#/repertorio/${param}`;
  const submit = (values, element) => {
    const errors = {
      ...(!values.title && { title: 'Dê um nome, como o lugar ou a data do show.' }),
      ...(!inRange(values.targetMinutes, 1440) && { targetMinutes: 'Use minutos, até 1440.' }),
      ...(!inRange(values.gapSeconds, 600) && { gapSeconds: 'Use segundos, até 600.' }),
    };
    if (!showErrors(element, errors)) return;
    const changes = { ...values, targetMinutes: values.targetMinutes ?? 0, gapSeconds: values.gapSeconds ?? 0 };
    const id = isNew ? newId() : param;
    const saved = save(context, state => {
      if (isNew) state.setlists.push({ id, items: [], ...changes });
      else
        Object.assign(
          state.setlists.find(entry => entry.id === id),
          changes
        );
    });
    if (saved) context.go(`repertorio/${id}`);
  };
  return screen(
    isNew ? 'Novo repertório' : 'Dados do repertório',
    form(
      { class: 'card', onsubmit: submit },
      field({
        label: 'Nome',
        name: 'title',
        value: setlist.title,
        hint: 'Exemplo: Bar da esquina, sexta',
        maxlength: 120,
      }),
      field({ label: 'Data', name: 'date', kind: 'date', value: setlist.date }),
      h(
        'div',
        { class: 'grid' },
        field({
          label: 'Tempo combinado (minutos)',
          name: 'targetMinutes',
          kind: 'integer',
          value: setlist.targetMinutes || '',
          hint: 'Opcional. O app mostra se falta ou sobra.',
        }),
        field({
          label: 'Pausa entre músicas (segundos)',
          name: 'gapSeconds',
          kind: 'integer',
          value: setlist.gapSeconds,
          hint: 'Afinar, falar com o público, trocar de instrumento.',
        })
      ),
      field({ label: 'Anotações', name: 'notes', kind: 'multiline', value: setlist.notes }),
      button('Guardar', null, { kind: 'primary', type: 'submit' })
    ),
    backLink('Voltar', back)
  );
}
