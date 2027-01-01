// Choosing the songs of a setlist, and the details of one item: key of the night, singer, note, break, name of the set.
import { h, replace } from '../kit/dom.js';
import { button, field, form, linkButton, showErrors } from '../kit/widgets.js';
import { backLink, capoOptions, keyOptions, notFound, save, screen } from '../common.js';
import { newId, plural } from '../../core/text.js';
import { arrange, describeArrangement, originalKey, singerChoice } from '../../domain/arrangement.js';
import { songItem } from '../../domain/setlists.js';
import { searchSongs } from '../../domain/songs.js';

const findIn = (state, id) => state.setlists.find(entry => entry.id === id);

/** "#/escolher/<id>": one touch puts the song at the end of the setlist. */
export function pickSongsScreen(context) {
  const { param: id, store } = context;
  const { songs, setlists } = store.get();
  const setlist = setlists.find(entry => entry.id === id);
  if (!setlist) return notFound('Repertórios', '#/repertorios');
  const back = `#/repertorio/${id}`;
  if (!songs.length)
    return screen(
      'Escolher músicas',
      h('p', null, 'Sua pasta ainda está vazia.'),
      linkButton('Adicionar música', '#/editar/nova', { kind: 'primary' }),
      backLink(setlist.title, back)
    );
  let query = '';
  const status = h('p', { class: 'hint', role: 'status' });
  const list = h('ul', { class: 'list' });
  const timesIn = songId => findIn(store.get(), id).items.filter(item => item.songId === songId).length;
  const row = song => {
    const label = () => (timesIn(song.id) ? `Pôr de novo` : 'Pôr na lista');
    const count = h('span', { class: 'hint' }, describeCount(timesIn(song.id)));
    const add = button(
      label(),
      () => {
        if (!save(context, state => findIn(state, id).items.push(songItem(newId(), song.id)))) return;
        add.textContent = label();
        count.textContent = describeCount(timesIn(song.id));
        status.textContent = `${song.title} entrou no repertório.`;
      },
      { 'aria-label': `Pôr na lista: ${song.title}` }
    );
    return h(
      'li',
      null,
      h('span', { class: 'row-link' }, h('strong', null, song.title), h('span', { class: 'hint' }, song.artist), count),
      add
    );
  };
  const draw = () => replace(list, searchSongs(songs, { query }).map(row));
  const search = field({ label: 'Buscar por nome, artista ou etiqueta', name: 'query', type: 'search' });
  search.addEventListener('input', event => {
    query = event.target.value;
    draw();
  });
  draw();
  return screen(
    'Escolher músicas',
    h('p', null, `Repertório: ${setlist.title}`),
    search,
    status,
    list,
    h('div', { class: 'sticky-action' }, linkButton('Pronto', back, { kind: 'primary' }))
  );
}

const describeCount = count => (count ? `Já está na lista${count > 1 ? ` ${plural(count, 'vez', 'vezes')}` : ''}` : '');

const TITLES = { song: '', block: 'Bloco', break: 'Intervalo' };

/** "#/item/<setlist>:<item>" */
export function itemScreen(context) {
  const [setlistId, itemId] = context.param.split(':');
  const state = context.store.get();
  const item = findIn(state, setlistId)?.items.find(({ id }) => id === itemId);
  if (!item) return notFound('Repertórios', '#/repertorios');
  const song = state.songs.find(({ id }) => id === item.songId);
  const back = `repertorio/${setlistId}`;
  const edit = change =>
    save(context, next => {
      const target = findIn(next, setlistId);
      change(target);
    }) && context.go(back);
  const submit = (values, element) => {
    const { errors = {}, changes } = READ[item.type](values);
    if (showErrors(element, errors))
      edit(target =>
        Object.assign(
          target.items.find(({ id }) => id === itemId),
          changes
        )
      );
  };
  return screen(
    song ? song.title : TITLES[item.type],
    form(
      { class: 'card', onsubmit: submit },
      FIELDS[item.type](item, song, state.people),
      button('Guardar', null, { kind: 'primary', type: 'submit' })
    ),
    h(
      'div',
      { class: 'actions spaced' },
      song && linkButton('Ver a música', `#/musica/${song.id}`),
      button(
        'Tirar do repertório',
        () => edit(target => (target.items = target.items.filter(({ id }) => id !== itemId))),
        { kind: 'danger' }
      )
    ),
    backLink('Voltar ao repertório', `#/${back}`)
  );
}

const READ = {
  song: ({ personId, key = '', capo = '0', note }) => ({ changes: { personId, key, capo: Number(capo), note } }),
  block: ({ title }) => ({ errors: title ? {} : { title: 'Dê um nome ao bloco.' }, changes: { title } }),
  break: ({ minutes }) => ({
    errors: minutes >= 1 && minutes <= 240 ? {} : { minutes: 'Use de 1 a 240 minutos.' },
    changes: { minutes },
  }),
};

const FIELDS = {
  block: item => field({ label: 'Nome do bloco', name: 'title', value: item.title, maxlength: 60 }),
  break: item => field({ label: 'Duração em minutos', name: 'minutes', kind: 'integer', value: item.minutes }),
  song: songFields,
};

function songFields(item, song, people) {
  const note = field({
    label: 'Anotação para esta noite',
    name: 'note',
    value: item.note,
    hint: 'Aparece no palco e na lista impressa.',
  });
  const singer = field({
    label: 'Quem canta',
    name: 'personId',
    kind: 'select',
    value: item.personId,
    options: [
      ['', 'Ninguém em especial'],
      ...people.map(({ id, name }) => [id, singerChoice(song, id) ? `${name} (${singerChoice(song, id).key})` : name]),
    ],
  });
  if (!song.key)
    return [
      singer,
      h('p', { class: 'hint' }, 'Esta música está sem tom. Escolha o tom dela para poder transpor.'),
      note,
    ];
  const automatic = h('p', { class: 'hint night-key', role: 'status' });
  const key = field({
    label: 'Tom desta noite',
    name: 'key',
    kind: 'select',
    value: item.key,
    options: [['', 'Automático'], ...keyOptions(item.key || originalKey(song))],
  });
  const capo = field({
    label: 'Capotraste desta noite',
    name: 'capo',
    kind: 'select',
    value: item.capo,
    options: capoOptions,
  });
  const box = h('div', null, singer, h('div', { class: 'grid' }, key, capo), automatic, note);
  const describe = () => {
    const chosen = Object.fromEntries([...box.querySelectorAll('select')].map(({ name, value }) => [name, value]));
    const isAutomatic = !chosen.key;
    capo.querySelector('select').disabled = isAutomatic;
    const arrangement = isAutomatic
      ? arrange(song, singerChoice(song, chosen.personId) ?? {})
      : arrange(song, { key: chosen.key, capo: Number(chosen.capo) });
    automatic.textContent = `${isAutomatic ? 'Automático: o tom guardado para quem canta ou o original. ' : ''}Vai tocar em ${describeArrangement(arrangement)}.`;
  };
  box.addEventListener('change', describe);
  describe();
  return box;
}
