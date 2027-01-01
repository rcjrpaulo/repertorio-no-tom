// Typing, pasting and correcting a song.
import { h, replace } from '../kit/dom.js';
import { button, field, form, linkButton, showErrors, toast } from '../kit/widgets.js';
import { limitNotice } from '../kit/app.js';
import { allKeyOptions, backLink, capoOptions, notFound, save, screen } from '../common.js';
import { sheetView } from '../sheet-view.js';
import { rightsNote } from './songs.js';
import { newId } from '../../core/text.js';
import { parseKey } from '../../domain/chords.js';
import { MAX_SHEET, parseSheet } from '../../domain/sheet.js';
import { BPM, suggestKey } from '../../domain/songs.js';
import { LIMITS_TEXT } from '../../domain/state.js';
import { formatDuration, parseDuration } from '../../domain/time.js';

const BEAT_OPTIONS = [
  ['2', '2 por 4'],
  ['3', '3 por 4'],
  ['4', '4 por 4'],
  ['6', '6 por 8'],
];
const PLACEHOLDER = 'G            C\nCole ou digite aqui\n\nou assim: [G]Cole ou di[C]gite';

function checkSong(values) {
  const seconds = parseDuration(values.duration);
  const bpmIsValid = values.bpm === null || (values.bpm >= BPM.min && values.bpm <= BPM.max);
  return {
    seconds,
    errors: {
      ...(!values.title && { title: 'Dê um nome para a música.' }),
      ...(seconds === null && { duration: 'Escreva em minutos e segundos, como 3:45.' }),
      ...(!bpmIsValid && { bpm: `Use um número de ${BPM.min} a ${BPM.max}.` }),
    },
  };
}

const keyField = song => {
  const options = song.key && !allKeyOptions.some(([key]) => key === song.key) ? [[song.key, song.key]] : [];
  return field({
    label: 'Tom em que a cifra está escrita',
    name: 'key',
    kind: 'select',
    value: song.key,
    options: [['', 'Descobrir pelos acordes'], ...options, ...allKeyOptions],
    hint: 'O app olha os acordes e sugere. Confira: se errar, escolha na lista.',
  });
};

/** Fields that few people fill in, closed until someone wants them. */
const details = song =>
  h(
    'details',
    { class: 'card', open: Boolean(song.bpm || song.seconds || song.notes || song.tags.length || song.capo) },
    h('summary', null, 'Duração, BPM, capotraste, etiquetas e observações'),
    h(
      'div',
      { class: 'grid' },
      field({
        label: 'Duração',
        name: 'duration',
        value: formatDuration(song.seconds),
        hint: 'Exemplo: 3:45. Serve para somar o show e para a rolagem.',
        maxlength: 10,
      }),
      field({
        label: 'BPM',
        name: 'bpm',
        kind: 'integer',
        value: song.bpm || '',
        hint: 'Batidas por minuto, para o metrônomo.',
      }),
      field({ label: 'Compasso', name: 'beats', kind: 'select', value: song.beats, options: BEAT_OPTIONS }),
      field({
        label: 'Capotraste da cifra',
        name: 'capo',
        kind: 'select',
        value: song.capo,
        options: capoOptions,
        hint: 'Só se a cifra foi escrita para tocar com ele.',
      })
    ),
    field({
      label: 'Etiquetas',
      name: 'tags',
      value: song.tags.join(', '),
      hint: 'Separe com vírgula: samba, casamento, lenta.',
    }),
    field({ label: 'Observações', name: 'notes', kind: 'multiline', value: song.notes })
  );

const EMPTY = { title: '', artist: '', key: '', capo: 0, bpm: 0, beats: 4, seconds: 0, tags: [], notes: '', text: '' };

const fromForm = ({ title, artist, capo, bpm, beats, tags, notes }) => ({
  title,
  artist,
  capo: Number(capo),
  bpm: bpm ?? 0,
  beats: Number(beats),
  tags,
  notes,
});

/** Creates (without an id) or changes the song. Returns its id, or an empty text when the device did not save. */
function storeSong(context, existingId, changes) {
  const id = existingId ?? newId();
  const saved = save(context, state => {
    if (existingId)
      Object.assign(
        state.songs.find(entry => entry.id === id),
        changes
      );
    else state.songs.push({ id, keys: [], ...changes });
  });
  return saved ? id : '';
}

export function songFormScreen(context) {
  const { param, store, plan } = context;
  const { songs } = store.get();
  const isNew = param === 'nova';
  const song = isNew ? EMPTY : songs.find(({ id }) => id === param);
  if (!song) return notFound('Músicas', '#/');
  const back = isNew ? '#/' : `#/musica/${param}`;
  if (isNew && !plan.canAdd('songs', songs.length))
    return screen('Adicionar música', limitNotice(context, LIMITS_TEXT), backLink('Músicas', back));

  const preview = h('div', { class: 'preview' });
  const submit = (values, element) => {
    const { seconds, errors } = checkSong(values);
    if (!showErrors(element, errors)) return;
    // The raw value: the form reader trims the text, and the spaces before the first chord are its position.
    const text = element.querySelector('[name="text"]').value;
    const changes = { ...fromForm(values), seconds, text, key: values.key || suggestKey(text) };
    const id = storeSong(context, isNew ? null : param, changes);
    if (!id) return;
    toast(changes.key && !values.key ? `Guardado. Tom sugerido pelos acordes: ${changes.key}.` : 'Guardado.');
    context.go(`musica/${id}`);
  };
  const showPreview = () => {
    const text = element.querySelector('[name="text"]').value;
    const key = suggestKey(text);
    replace(
      preview,
      h('h2', null, 'Como vai ficar'),
      h(
        'p',
        { class: 'hint' },
        key ? previewHint(key) : 'Nenhum acorde reconhecido. Os acordes ficam em uma linha só deles, acima da letra.'
      ),
      sheetView(parseSheet(text))
    );
  };
  const element = form(
    { onsubmit: submit },
    field({ label: 'Nome da música', name: 'title', value: song.title, maxlength: 120 }),
    field({ label: 'Artista ou compositor', name: 'artist', value: song.artist, maxlength: 120 }),
    field({
      label: 'Cifra',
      name: 'text',
      kind: 'multiline',
      value: song.text,
      rows: 14,
      maxlength: MAX_SHEET,
      class: 'sheet-input',
      placeholder: PLACEHOLDER,
      wrap: 'off',
      spellcheck: 'false',
      autocapitalize: 'off',
      hint: 'Acordes em cima da letra ou entre colchetes, no formato ChordPro.',
    }),
    h('div', { class: 'actions spaced' }, button('Conferir a cifra', showPreview)),
    preview,
    keyField(song),
    details(song),
    h(
      'div',
      { class: 'actions spaced' },
      button('Guardar música', null, { kind: 'primary', type: 'submit' }),
      linkButton('Cancelar', back)
    )
  );
  return screen(isNew ? 'Adicionar música' : 'Editar música', element, rightsNote());
}

const previewHint = key => `Tom provável: ${key} (${parseKey(key).minor ? 'menor' : 'maior'}).`;
