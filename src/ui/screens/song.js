// One song: the chords in any key, with or without capo, for each singer.
import { h, replace } from '../kit/dom.js';
import { button, confirmDialog, field, linkButton, toast } from '../kit/widgets.js';
import { saveFile, shareFile } from '../kit/files.js';
import { backLink, capoOptions, keepFocus, keyOptions, notFound, save, screen } from '../common.js';
import { sheetView } from '../sheet-view.js';
import { songRoute } from '../stage/playlist.js';
import { fileName, plural } from '../../core/text.js';
import { arrange, easyShapes, originalKey, singerChoice } from '../../domain/arrangement.js';
import { transposeKey } from '../../domain/chords.js';
import { pdfName, sheetsPdf } from '../../domain/documents.js';
import { toChordPro, toText } from '../../domain/export.js';
import { parseSheet, transposeSheet } from '../../domain/sheet.js';
import { setSingerKey } from '../../domain/songs.js';
import { formatDuration } from '../../domain/time.js';

const NEW_PERSON = 'novo';

export function songScreen(context) {
  const { songs, people, settings } = context.store.get();
  const song = songs.find(({ id }) => id === context.param);
  if (!song) return notFound('Músicas', '#/');
  const view = { personId: '', key: '', capo: 0, open: false };
  const controls = h('div');
  const sheet = h('div', { class: 'sheet-box' });
  const arrangement = () => arrange(song, view.key ? view : {});
  const lines = () => transposeSheet(parseSheet(song.text), arrangement(), settings.notation);
  const draw = () => {
    // Read again: the key of a singer may have just been saved.
    const stored = context.store.get().songs.find(({ id }) => id === song.id);
    keepFocus(controls, () =>
      replace(controls, song.key ? keyControls(context, stored, people, view, draw) : noKey(song))
    );
    replace(sheet, song.text ? sheetView(lines()) : h('p', null, 'Esta música ainda não tem cifra.'));
  };
  draw();
  return screen(
    song.title,
    h('p', { class: 'hint' }, describeSong(song)),
    h(
      'div',
      { class: 'actions spaced' },
      button('Modo palco', () => context.go(songRoute(song.id, view)), { kind: 'primary' }),
      linkButton('Editar', `#/editar/${song.id}`)
    ),
    controls,
    sheet,
    song.notes &&
      h('section', { class: 'card' }, h('h2', null, 'Observações'), h('p', { class: 'pre-line' }, song.notes)),
    exportCard(song, arrangement, lines, settings),
    h(
      'div',
      { class: 'actions' },
      button('Excluir música', () => remove(context, song), { kind: 'danger' })
    ),
    backLink('Músicas', '#/')
  );
}

const describeSong = song =>
  [
    song.artist,
    song.key && `tom original ${originalKey(song)}`,
    formatDuration(song.seconds),
    song.bpm && `${song.bpm} BPM`,
    song.tags.join(', '),
  ]
    .filter(Boolean)
    .join(' · ');

const noKey = song =>
  h(
    'p',
    { class: 'notice' },
    'Para transpor, diga em que tom a cifra está escrita. ',
    h('a', { href: `#/editar/${song.id}` }, 'Escolher o tom')
  );

function keyControls(context, song, people, view, draw) {
  const { key, capo, shape } = arrange(song, view.key ? view : {});
  const change = changes => {
    Object.assign(view, { key, capo }, changes);
    draw();
  };
  const choosePerson = id => {
    view.personId = id;
    const choice = singerChoice(song, id);
    change(choice ? { key: choice.key, capo: choice.capo } : { key: originalKey(song), capo: song.capo });
  };
  const singer = singerControls(context, song, people, view, { key, capo, choosePerson, draw });
  return h(
    'section',
    { class: 'card key-card', 'aria-label': 'Tom' },
    h(
      'p',
      { class: 'key-now', role: 'status' },
      h('strong', { class: 'key-big' }, key),
      h('span', null, capo ? `Capotraste na ${capo}ª casa. A mão faz a forma de ${shape}.` : 'Sem capotraste.')
    ),
    h(
      'div',
      { class: 'actions spaced' },
      button('− meio tom', () => change({ key: transposeKey(key, -1) })),
      button('+ meio tom', () => change({ key: transposeKey(key, 1) })),
      view.key &&
        (key !== originalKey(song) || capo !== song.capo) &&
        button('Voltar ao original', () => choosePerson(''))
    ),
    singer,
    h(
      'details',
      { open: view.open, ontoggle: event => (view.open = event.target.open) },
      h('summary', null, 'Escolher tom e capotraste'),
      h(
        'div',
        { class: 'grid' },
        field({
          label: 'Tom que soa',
          name: 'key',
          kind: 'select',
          value: key,
          options: keyOptions(key),
          onchange: event => change({ key: event.target.value }),
        }),
        field({
          label: 'Capotraste',
          name: 'capo',
          kind: 'select',
          value: capo,
          options: capoOptions,
          onchange: event => change({ capo: Number(event.target.value) }),
        })
      ),
      shapeButtons(key, capo, change)
    )
  );
}

function shapeButtons(key, capo, change) {
  const shapes = easyShapes(key);
  if (!shapes.length) return null;
  return h(
    'div',
    { class: 'shapes' },
    h('p', { class: 'hint' }, 'Formas com acordes abertos que soam nesse tom:'),
    h(
      'div',
      { class: 'chips' },
      shapes.map(entry =>
        button(
          entry.capo ? `${entry.shape} · capo ${entry.capo}` : `${entry.shape} · sem capo`,
          () => change({ capo: entry.capo }),
          {
            class: 'chip',
            'aria-pressed': String(entry.capo === capo),
          }
        )
      )
    )
  );
}

function singerControls(context, song, people, view, { key, capo, choosePerson, draw }) {
  const person = people.find(({ id }) => id === view.personId);
  const choice = person && singerChoice(song, person.id);
  const isSaved = choice?.key === key && choice.capo === capo;
  const store = (personId, entry) =>
    save(context, state =>
      setSingerKey(
        state.songs.find(({ id }) => id === song.id),
        personId,
        entry
      )
    );
  const keep = () => {
    if (!store(person.id, { key, capo })) return;
    toast(`Tom de ${person.name} guardado: ${key}.`);
    draw();
  };
  const forget = () => {
    if (store(person.id, { key: '' })) draw();
  };
  const choose = event => {
    if (event.target.value === NEW_PERSON) context.go('cantores');
    else choosePerson(event.target.value);
  };
  const option = ({ id, name }) => {
    const saved = singerChoice(song, id);
    return [id, saved ? `${name} (${saved.key})` : name];
  };
  return [
    field({
      label: 'Quem canta',
      name: 'person',
      kind: 'select',
      value: view.personId,
      options: [['', 'Tom original'], ...people.map(option), [NEW_PERSON, 'Cadastrar cantor…']],
      onchange: choose,
    }),
    person &&
      h(
        'div',
        { class: 'actions' },
        !isSaved && button(`Guardar ${key} para ${person.name}`, keep),
        choice && button('Esquecer este tom', forget)
      ),
  ];
}

function exportCard(song, arrangement, lines, { notation }) {
  const name = extension => `${fileName(song.title)}.${extension}`;
  const pdf = () => sheetsPdf(song.title, [{ song, arrangement: arrangement() }], { notation });
  return h(
    'section',
    { class: 'card' },
    h('h2', null, 'Levar esta cifra'),
    h('p', { class: 'hint' }, 'Os arquivos saem no tom que está na tela.'),
    h(
      'div',
      { class: 'actions' },
      button('Baixar PDF', () => saveFile(pdfName(song.title), pdf(), 'application/pdf')),
      button('Enviar PDF', () => shareFile(pdfName(song.title), pdf(), 'application/pdf')),
      button('Texto (.txt)', () => saveFile(name('txt'), toText(song, arrangement(), lines()), 'text/plain')),
      // A generic type: with text/plain Android would rename the file to ".cho.txt".
      button('ChordPro (.cho)', () =>
        saveFile(name('cho'), toChordPro(song, arrangement(), lines()), 'application/octet-stream')
      )
    )
  );
}

async function remove(context, song) {
  const uses = context.store
    .get()
    .setlists.filter(({ items }) => items.some(({ songId }) => songId === song.id)).length;
  const agreed = await confirmDialog({
    title: `Excluir "${song.title}"?`,
    text: uses
      ? `Ela também sai de ${plural(uses, 'repertório', 'repertórios')}. Não dá para desfazer.`
      : 'Não dá para desfazer.',
    confirmLabel: 'Excluir',
    danger: true,
  });
  if (!agreed || !save(context, state => (state.songs = state.songs.filter(({ id }) => id !== song.id)))) return;
  toast('Música excluída.');
  context.go('');
}
