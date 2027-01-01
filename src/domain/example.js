// "Ver com um exemplo". No protected work may enter here: the songs are original, written for this app, except one in
// the public domain (authors and dates in docs/agents/domain.md).
import { addDays } from '../core/dates.js';
import { songItem } from './setlists.js';

const ORIGINAL = 'Música de exemplo, com letra e acordes escritos para este app.';

const SONGS = [
  {
    title: 'Varal de Domingo',
    artist: 'Exemplo do app',
    key: 'G',
    capo: 0,
    bpm: 96,
    beats: 2,
    seconds: 170,
    tags: ['animada', 'exemplo'],
    notes: `${ORIGINAL} Começar só com violão e voz.`,
    text: `Intro: G  Em7  Am7  D7

[Estrofe]
G                   Em7
Domingo acorda estendido no varal
Am7                 D7
Camisa branca conversando com o quintal
G                   G7/B
O rádio canta e o café já vai passar
C           Cm6         G
Quem tem saudade pode entrar

[Refrão]
C       D7      Bm7          Em7
Deixa o vento secar o que passou
Am7           D7          G    G7
Hoje a casa inteira se alegrou
C       D7      Bm7         Em7
Deixa o vento levar o que pesou
Am7            D7        G
Que o domingo apenas começou`,
  },
  {
    title: 'Estrada de Barro',
    artist: 'Exemplo do app',
    key: 'Am',
    capo: 0,
    bpm: 72,
    beats: 4,
    seconds: 215,
    tags: ['lenta', 'exemplo'],
    notes: ORIGINAL,
    text: `[Estrofe]
Am             F
Poeira fina na beira do chão
C                   G/B
Leva meu passo, não leva a canção
Am                 F
Quem vem de longe aprende a esperar
Dm7     E7                   Am
A chuva mansa que custa a chegar

[Refrão]
  F        G                    C   G/B
Estrada de barro, me mostra o lugar
Am       F                  E7
Onde a viola me ensina a voltar
  F        G                   C   G/B
Estrada de barro, não deixa apagar
  Dm7      E7                  Am
A luz da varanda que fica a brilhar`,
  },
  {
    title: 'Noite Feliz',
    artist: 'J. Mohr, F. X. Gruber, versão de Pedro Sinzig',
    key: 'C',
    capo: 0,
    bpm: 90,
    beats: 3,
    seconds: 150,
    tags: ['natal', 'igreja', 'exemplo'],
    notes:
      'Domínio público no Brasil: letra de Joseph Mohr (1792-1848), música de Franz Xaver Gruber (1787-1863), versão em português de Frei Pedro Sinzig (1876-1952). Acordes simples, escritos para este exemplo.',
    text: `C            C
Noite feliz! Noite feliz!
G7        C
Ó Senhor, Deus de amor,
F             C
Pobrezinho nasceu em Belém.
F             C
Eis na lapa Jesus, nosso bem.
G7                C
Dorme em paz, ó Jesus.
C        G7       C
Dorme em paz, ó Jesus.`,
  },
  {
    title: 'Valsa do Último Copo',
    artist: 'Exemplo do app',
    key: 'D',
    capo: 0,
    bpm: 108,
    beats: 3,
    seconds: 195,
    tags: ['valsa', 'exemplo'],
    notes: ORIGINAL,
    text: `[Estrofe]
D                 A/C#
Gira a cadeira em cima da mesa
Bm7              F#m7
Apaga a placa, recolhe a beleza
G                  D/F#
Fica o compasso no meio do salão
Em7         A7         D
Batendo devagar no coração

[Refrão]
G       A7     F#m7     Bm7
Dança comigo a valsa do fim
Em7        A7              D   D7
Que a madrugada demora por mim
G           A7     F#m7     Bm7
Dança que a rua já vai clarear
Em7          A7      D
E a gente promete voltar`,
  },
];

/** Adds the sample songs, two singers and a show one week ahead. Changes the state received. */
export function addExample(state, { today, makeId }) {
  const people = ['Ana (exemplo)', 'Beto (exemplo)'].map(name => ({ id: makeId(), name }));
  const songs = SONGS.map(song => ({ ...song, id: makeId(), keys: [] }));
  const [washing, road, night, waltz] = songs;
  const [ana, beto] = people;
  washing.keys = [
    { personId: ana.id, key: 'Bb', capo: 3 },
    { personId: beto.id, key: 'F', capo: 0 },
  ];
  road.keys = [{ personId: ana.id, key: 'Cm', capo: 3 }];
  const item = (song, changes = {}) => ({ ...songItem(makeId(), song.id), ...changes });
  state.people.push(...people);
  state.songs.push(...songs);
  state.setlists.push({
    id: makeId(),
    title: 'Noite no bar (exemplo)',
    date: addDays(today, 7),
    notes: 'Chegar uma hora antes para passar o som.',
    targetMinutes: 30,
    gapSeconds: 20,
    items: [
      { id: makeId(), type: 'block', title: 'Primeiro bloco' },
      item(washing, { personId: ana.id, note: 'Começar só com violão' }),
      item(road),
      { id: makeId(), type: 'break', minutes: 10 },
      { id: makeId(), type: 'block', title: 'Segundo bloco' },
      item(night, { key: 'D', capo: 2 }),
      item(waltz, { note: 'Última: apresentar a banda' }),
    ],
  });
}
