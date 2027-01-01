// "Músicas": search, add, import and the sample songs.
import { h, replace } from '../kit/dom.js';
import { button, emptyState, field, linkButton, toast } from '../kit/widgets.js';
import { limitNotice } from '../kit/app.js';
import { save, screen } from '../common.js';
import { localIso } from '../../core/dates.js';
import { newId, plural } from '../../core/text.js';
import { originalKey } from '../../domain/arrangement.js';
import { addExample } from '../../domain/example.js';
import { MAX_FILE_BYTES, readSongFile } from '../../domain/import.js';
import { allTags, searchSongs } from '../../domain/songs.js';
import { LIMITS_TEXT } from '../../domain/state.js';
import { formatDuration } from '../../domain/time.js';

/** Old files may not be in UTF-8; in those, "ã" would come as a broken character. */
async function readText(file) {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Imports the files chosen, up to what the plan allows. */
export async function importFiles(context, files) {
  const { store, plan } = context;
  const songs = [];
  let refused = 0;
  for (const file of files) {
    const found = file.size > MAX_FILE_BYTES ? [] : readSongFile(await readText(file), file.name);
    if (!found.length) refused++;
    songs.push(...found);
  }
  const accepted = songs.slice(0, plan.left('songs', store.get().songs.length));
  if (accepted.length && !save(context, state => state.songs.push(...accepted.map(song => ({ ...song, id: newId() })))))
    return;
  const messages = [
    plural(accepted.length, 'música importada.', 'músicas importadas.'),
    accepted.length < songs.length &&
      `${plural(songs.length - accepted.length, 'ficou', 'ficaram')} de fora pelo limite da versão gratuita.`,
    refused && `${plural(refused, 'arquivo não tinha', 'arquivos não tinham')} música que o app consiga ler.`,
  ];
  toast(messages.filter(Boolean).join(' '));
  context.render();
}

function importButton(context) {
  const input = h('input', {
    type: 'file',
    id: 'import-songs',
    class: 'visually-hidden',
    multiple: true,
    // Only extensions: with a MIME type in the list, Android would hide the .cho files.
    accept: '.txt,.cho,.crd,.chopro,.chord,.pro',
  });
  input.addEventListener('change', () => importFiles(context, [...input.files]));
  return [input, h('label', { class: 'button secondary', for: 'import-songs' }, 'Importar arquivos')];
}

const songRow = song =>
  h(
    'li',
    null,
    h(
      'a',
      { class: 'row-link', href: `#/musica/${song.id}` },
      h('strong', null, song.title),
      h('span', { class: 'hint' }, [song.artist, formatDuration(song.seconds)].filter(Boolean).join(' · '))
    ),
    originalKey(song) && h('span', { class: 'key-badge' }, originalKey(song))
  );

function firstSteps(context) {
  const example = () => {
    if (save(context, state => addExample(state, { today: localIso(), makeId: newId }))) context.render();
  };
  return emptyState(
    'Sua pasta de cifras começa aqui',
    'Cole ou digite uma cifra sua, ou importe arquivos que você já tem. Quer conhecer antes? O exemplo traz quatro músicas e um repertório, e dá para excluir depois.',
    h(
      'div',
      { class: 'actions centered' },
      linkButton('Adicionar música', '#/editar/nova', { kind: 'primary' }),
      button('Ver com um exemplo', example),
      importButton(context)
    )
  );
}

// The search survives opening a song and coming back.
const filter = { query: '', tag: '' };

export function songsScreen(context) {
  const { songs } = context.store.get();
  if (!songs.length) return screen('Músicas', firstSteps(context), rightsNote());
  const canAdd = context.plan.canAdd('songs', songs.length);
  const tags = allTags(songs);
  if (!tags.includes(filter.tag)) filter.tag = '';
  const list = h('ul', { class: 'list song-list' });
  const count = h('p', { class: 'hint', role: 'status' });
  const draw = () => {
    const found = searchSongs(songs, filter);
    count.textContent = found.length ? plural(found.length, 'música', 'músicas') : 'Nenhuma música com essa busca.';
    replace(list, found.map(songRow));
  };
  const search = field({
    label: 'Buscar por nome, artista ou etiqueta',
    name: 'query',
    value: filter.query,
    type: 'search',
  });
  search.addEventListener('input', event => {
    filter.query = event.target.value;
    draw();
  });
  const tagField =
    tags.length > 0 &&
    field({
      label: 'Etiqueta',
      name: 'tag',
      kind: 'select',
      value: filter.tag,
      options: [['', 'Todas'], ...tags.map(tag => [tag, tag])],
      onchange: event => {
        filter.tag = event.target.value;
        draw();
      },
    });
  draw();
  return screen(
    'Músicas',
    canAdd
      ? h(
          'div',
          { class: 'actions spaced' },
          linkButton('Adicionar música', '#/editar/nova', { kind: 'primary' }),
          importButton(context)
        )
      : limitNotice(context, LIMITS_TEXT),
    h('div', { class: 'search' }, search, tagField),
    count,
    list
  );
}

export const rightsNote = () =>
  h(
    'p',
    { class: 'hint' },
    'O app não traz nem busca letras na internet. Guarde cifras que você escreveu ou que tem direito de usar.'
  );
