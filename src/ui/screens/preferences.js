// What this product adds to the "Ajustes" screen.
import { h } from '../kit/dom.js';
import { button, field, form, toast } from '../kit/widgets.js';
import { save } from '../common.js';
import { NOTATIONS } from '../../domain/chords.js';

export const preferences = context => {
  const { notation, bandName } = context.store.get().settings;
  const submit = values => {
    if (save(context, state => Object.assign(state.settings, values))) toast('Preferências guardadas.');
  };
  return h(
    'section',
    { class: 'card' },
    h('h2', null, 'Cifras e impressão'),
    form(
      { onsubmit: submit },
      field({
        label: 'Como mostrar os acordes',
        name: 'notation',
        kind: 'select',
        value: notation,
        options: Object.entries(NOTATIONS),
        hint: 'Muda só o jeito de mostrar. O que você escreveu continua igual.',
      }),
      field({
        label: 'Nome do artista ou da banda',
        name: 'bandName',
        value: bandName,
        maxlength: 80,
        hint: 'Aparece no alto da lista impressa.',
      }),
      button('Guardar', null, { kind: 'primary', type: 'submit' })
    )
  );
};
