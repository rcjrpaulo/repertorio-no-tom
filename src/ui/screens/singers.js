// "Cantores": who sings and the key of each song for each person.
import { h } from '../kit/dom.js';
import { button, confirmDialog, emptyState, field, form, showErrors, toast } from '../kit/widgets.js';
import { save, screen } from '../common.js';
import { newId, plural } from '../../core/text.js';
import { describeArrangement, arrange, singerChoice } from '../../domain/arrangement.js';
import { searchSongs } from '../../domain/songs.js';

const personCard = (context, person, songs) => {
  const own = searchSongs(songs).filter(song => singerChoice(song, person.id));
  const remove = async () => {
    const agreed = await confirmDialog({
      title: `Excluir ${person.name}?`,
      text: own.length
        ? `${plural(own.length, 'tom guardado será apagado', 'tons guardados serão apagados')}. As músicas continuam.`
        : 'As músicas continuam.',
      confirmLabel: 'Excluir',
      danger: true,
    });
    // parseState() takes the keys and the setlist marks of this person away together.
    if (agreed && save(context, state => (state.people = state.people.filter(({ id }) => id !== person.id))))
      context.render();
  };
  return h(
    'section',
    { class: 'card' },
    h('h2', null, person.name),
    own.length
      ? h(
          'ul',
          { class: 'list' },
          own.map(song =>
            h(
              'li',
              null,
              h(
                'a',
                { class: 'row-link', href: `#/musica/${song.id}` },
                h('strong', null, song.title),
                h('span', { class: 'hint' }, describeArrangement(arrange(song, singerChoice(song, person.id))))
              )
            )
          )
        )
      : h('p', { class: 'hint' }, 'Nenhum tom guardado. Abra uma música, ache o tom e toque em "Guardar".'),
    button('Excluir', remove, { kind: 'danger', 'aria-label': `Excluir ${person.name}` })
  );
};

export function singersScreen(context) {
  const { people, songs } = context.store.get();
  const add = ({ name }, element) => {
    const repeated = people.some(person => person.name.toLowerCase() === name.toLowerCase());
    const error = !name ? 'Escreva o nome.' : repeated && 'Essa pessoa já está na lista.';
    if (!showErrors(element, error ? { name: error } : {})) return;
    if (!save(context, state => state.people.push({ id: newId(), name }))) return;
    toast(`${name} entrou na lista.`);
    context.render();
  };
  return screen(
    'Cantores',
    form(
      { class: 'card', onsubmit: add },
      field({ label: 'Nome de quem canta', name: 'name', maxlength: 60 }),
      button('Adicionar', null, { kind: 'primary', type: 'submit' })
    ),
    people.length
      ? people.map(person => personCard(context, person, songs))
      : emptyState(
          'Cada voz no seu tom',
          'Cadastre quem canta com você. Em cada música dá para guardar o tom e o capotraste de cada pessoa.'
        )
  );
}
