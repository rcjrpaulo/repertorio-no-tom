import test from 'node:test';
import assert from 'node:assert/strict';
import { click, fill, openDom, until } from './_dom.js';
import { startApp } from '../src/ui/kit/app.js';
import { importFiles } from '../src/ui/screens/songs.js';
import { product } from '../src/ui/product.js';
import { addExample } from '../src/domain/example.js';

const config = { name: 'Repertório no Tom', slug: 'r', salesOn: false, price: '24,90', platform: 'web', siteUrl: '' };
const counter = () => {
  let n = 0;
  return () => `id${n++}`;
};

/** Opens the app. `data` is the stored state; `broken` makes the device refuse to save. */
async function open(t, { data, settings = config } = {}) {
  const page = openDom();
  t.after(() => page.close());
  const map = new Map(data ? [['r:data', JSON.stringify(data)]] : []);
  const device = { full: false };
  const storage = {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => {
      if (device.full) throw new Error('full');
      map.set(key, value);
    },
    removeItem: key => map.delete(key),
  };
  page.window.URL.createObjectURL = blob => {
    device.file = blob;
    return 'blob:x';
  };
  page.window.URL.revokeObjectURL = () => {};
  globalThis.URL.createObjectURL = page.window.URL.createObjectURL;
  const downloads = [];
  page.document.addEventListener('click', event => {
    if (event.target.download) downloads.push(event.target.download);
  });
  page.window.HTMLAnchorElement.prototype.click = function () {
    if (this.download) downloads.push(this.download);
    else page.window.location.hash = this.getAttribute('href');
  };
  const context = await startApp(product, { root: document.getElementById('app'), config: settings, storage });
  const go = path => {
    page.window.history.replaceState(null, '', `#/${path}`);
    context.render();
  };
  return { ...page, context, device, downloads, go };
}
const example = () => {
  const state = { people: [], songs: [], setlists: [] };
  addExample(state, { today: '2027-01-01', makeId: counter() });
  return state;
};
const main = () => document.querySelector('main');
const text = () => main().textContent;
const chords = () => [...document.querySelectorAll('.sheet .chord')].map(chord => chord.textContent).join(' ');
const choose = (name, value) => {
  const select = document.querySelector(`select[name=${name}]`);
  select.value = value;
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
};
const answer = async label => {
  await until(() => document.querySelector('dialog'));
  click(label, document.querySelector('dialog'));
  await until(() => !document.querySelector('dialog'));
};
const toasts = () => document.querySelector('.toast-area')?.textContent ?? '';

test('a song typed by hand keeps the spaces before the first chord', async t => {
  const { go, context } = await open(t);
  assert.match(text(), /Sua pasta de cifras começa aqui/);
  go('editar/nova');
  fill('Cifra', '    G\nEu vou');
  fill('Duração', 'x');
  fill('BPM', '5');
  click('Guardar música');
  assert.match(text(), /Dê um nome para a música/);
  assert.match(text(), /como 3:45/);
  assert.match(text(), /de 30 a 260/);
  fill('Nome da música', '<img src=x onerror=alert(1)>');
  fill('Duração', '3:45');
  fill('BPM', '');
  fill('Etiquetas', 'Samba, bar');
  click('Conferir a cifra');
  assert.match(text(), /Tom provável: G \(maior\)/);
  fill('Cifra', 'sem nada');
  click('Conferir a cifra');
  assert.match(text(), /Nenhum acorde reconhecido/);
  fill('Cifra', '    Am\nEu vou');
  click('Conferir a cifra');
  assert.match(text(), /Am \(menor\)/);
  click('Guardar música');
  const [song] = context.store.get().songs;
  assert.equal(song.text, '    Am\nEu vou');
  assert.deepEqual([song.key, song.seconds, song.bpm, song.tags], ['Am', 225, 0, ['samba', 'bar']]);
  assert.equal(document.querySelector('main img'), null);
  assert.match(toasts(), /Tom sugerido pelos acordes: Am/);
});

test('editing changes the song, with an unusual key kept in the list', async t => {
  const { go, context } = await open(t, {
    data: { songs: [{ id: 'a', title: 'A', key: 'Gb', text: 'Gb\nOi', bpm: 90 }] },
  });
  go('editar/a');
  assert.equal(document.querySelector('[name=key]').value, 'Gb');
  fill('Nome da música', 'B');
  click('Guardar música');
  assert.deepEqual(
    context.store.get().songs.map(({ id, title, key, bpm }) => [id, title, key, bpm]),
    [['a', 'B', 'Gb', 90]]
  );
  assert.match(toasts(), /Guardado\./);
  go('musica/a');
  assert.ok([...document.querySelectorAll('[name=key] option')].some(({ value }) => value === 'Gb'));
});

test('when the device refuses to save, the person is told and stays on the form', async t => {
  const { go, device, window } = await open(t);
  go('editar/nova');
  fill('Nome da música', 'A');
  device.full = true;
  click('Guardar música');
  assert.match(toasts(), /não deixou salvar/);
  assert.equal(window.location.hash, '#/editar/nova');
  go('dados/novo');
  fill('Nome', 'Show');
  click('Guardar');
  assert.equal(window.location.hash, '#/dados/novo');
  go('cantores');
  fill('Nome de quem canta', 'Ana');
  click('Adicionar');
  assert.match(text(), /Cada voz no seu tom/);
  go('ajustes');
  click('Guardar');
  assert.doesNotMatch(toasts(), /Preferências guardadas/);
  go('');
  click('Ver com um exemplo');
  assert.match(text(), /Sua pasta de cifras começa aqui/);
  await importFiles({ store: { get: () => ({ songs: [] }), update: () => false }, plan: { left: () => 5 } }, [
    new window.File(['G\nOi'], 'a.txt'),
  ]);
  assert.doesNotMatch(toasts(), /importada/);
});

test('addresses of what was erased lead back', async t => {
  const { go } = await open(t, { data: { setlists: [{ id: 's', title: 'Vazio' }] } });
  for (const path of [
    'musica/x',
    'editar/x',
    'repertorio/x',
    'dados/x',
    'escolher/x',
    'item/x:y',
    'item/s:y',
    'palco/lista:x:0',
    'palco/lista:s:0',
    'palco/musica:x::0',
  ]) {
    go(path);
    assert.match(text(), /Não encontramos isso/, path);
  }
  go('escolher/s');
  assert.match(text(), /Sua pasta ainda está vazia/);
  go('repertorio/s');
  assert.match(text(), /Nenhuma música ainda/);
});

test('the list searches and filters by tag', async t => {
  const { go } = await open(t, { data: example() });
  const titles = () => [...document.querySelectorAll('.song-list strong')].map(({ textContent }) => textContent);
  assert.equal(titles().length, 4);
  fill('Buscar por nome, artista ou etiqueta', 'varal');
  assert.deepEqual(titles(), ['Varal de Domingo']);
  fill('Buscar por nome, artista ou etiqueta', 'xyz');
  assert.match(text(), /Nenhuma música com essa busca/);
  fill('Buscar por nome, artista ou etiqueta', '');
  choose('tag', 'natal');
  assert.deepEqual(titles(), ['Noite Feliz']);
  go('musica/id4');
  go(''); // the filter is still there on the way back
  assert.deepEqual(titles(), ['Noite Feliz']);
  choose('tag', '');
});

test('a tag that no longer exists does not hide the songs', async t => {
  const first = await open(t, { data: example() });
  choose('tag', 'natal');
  first.close();
  await open(t, { data: { songs: [{ id: 'a', title: 'Sem etiqueta' }] } });
  assert.match(text(), /1 música/);
  assert.match(text(), /Sem etiqueta/);
});

test('transposing on the screen, with capo, and saving the key of a singer', async t => {
  const { go, context } = await open(t, { data: example() });
  const song = context.store.get().songs[0];
  go(`musica/${song.id}`);
  assert.match(chords(), /^G Em7 Am7 D7 G/);
  click('+ meio tom');
  click('− meio tom');
  click('− meio tom');
  assert.match(chords(), /^F# D#m7 G#m7 C#7/); // one semitone below G
  click('Voltar ao original');
  assert.match(chords(), /^G Em7/);
  choose('key', 'Bb');
  assert.match(chords(), /^Bb Gm7 Cm7 F7/);
  choose('capo', '1');
  assert.match(chords(), /^A F#m7 Bm7 E7/); // Bb with the capo on fret 1
  click('G · capo 3');
  assert.match(chords(), /^G Em7/);
  assert.match(text(), /Capotraste na 3ª casa\. A mão faz a forma de G/);

  const [ana, beto] = context.store.get().people;
  choose('person', ana.id);
  assert.match(text(), /Esquecer este tom/);
  click('Esquecer este tom');
  assert.equal(context.store.get().songs[0].keys.length, 1);
  choose('person', ana.id);
  click('+ meio tom');
  click('Guardar Ab para Ana (exemplo)');
  assert.deepEqual(context.store.get().songs[0].keys.at(-1), { personId: ana.id, key: 'Ab', capo: 0 });
  choose('person', beto.id);
  assert.match(chords(), /^F Dm7/);
  choose('person', 'novo');
  await until(() => /Cantores/.test(document.title));
});

test('redrawing the key keeps the focus on the button that was pressed', async t => {
  const { go } = await open(t, { data: example() });
  go('musica/id2');
  const button = [...document.querySelectorAll('button')].find(({ textContent }) => textContent === '+ meio tom');
  button.focus();
  button.click();
  assert.equal(document.activeElement.textContent, '+ meio tom');
  assert.notEqual(document.activeElement, button);
});

test('a song without key or text explains what is missing', async t => {
  const { go } = await open(t, { data: { songs: [{ id: 'a', title: 'A' }] } });
  go('musica/a');
  assert.match(text(), /Para transpor, diga em que tom a cifra está escrita/);
  assert.match(text(), /ainda não tem cifra/);
});

test('without singers the song screen still offers to register one', async t => {
  const { go } = await open(t, { data: { songs: [{ id: 'a', title: 'A', key: 'D#m', text: 'D#m\nOi' }] } });
  go('musica/a');
  const details = document.querySelector('details');
  details.open = true;
  details.dispatchEvent(new window.Event('toggle'));
  choose('capo', '2');
  assert.equal(document.querySelector('details').open, true);
  assert.ok(document.querySelector('select[name=person]'));
});

test('files come out in the key of the screen', async t => {
  const { go, downloads, device } = await open(t, { data: example() });
  go('musica/id2');
  click('+ meio tom');
  for (const label of ['Baixar PDF', 'Texto (.txt)', 'ChordPro (.cho)', 'Enviar PDF']) click(label);
  await until(() => downloads.length === 4);
  assert.deepEqual(downloads.sort(), [
    'varal-de-domingo.cho',
    'varal-de-domingo.pdf',
    'varal-de-domingo.pdf',
    'varal-de-domingo.txt',
  ]);
  assert.ok(device.file.size > 0);
});

test('excluding a song warns about the setlists it is in', async t => {
  const { go, context } = await open(t, { data: example() });
  go('musica/id2');
  click('Excluir música');
  await until(() => document.querySelector('dialog'));
  assert.match(document.querySelector('dialog').textContent, /sai de 1 repertório/);
  await answer('Cancelar');
  assert.equal(context.store.get().songs.length, 4);
  context.store.update(state => (state.setlists = []));
  click('Excluir música');
  await until(() => document.querySelector('dialog'));
  assert.doesNotMatch(document.querySelector('dialog').textContent, /repertório/);
  await answer('Excluir');
  await until(() => context.store.get().songs.length === 3);
});

test('importing reads several files, in old encodings too, and tells what was left out', async t => {
  const { context, window } = await open(t);
  const latin = new window.File([new Uint8Array([0x47, 0x0a, 0x4d, 0x61, 0x6e, 0x68, 0xe3])], 'manha.txt'); // "G", "Manhã"
  const input = document.querySelector('#import-songs');
  Object.defineProperty(input, 'files', {
    value: [latin, new window.File(['{t: Dois}\n[C]Oi'], 'b.cho'), new window.File([''], 'vazio.txt'), { size: 1e7 }],
  });
  input.dispatchEvent(new window.Event('change'));
  await until(() => context.store.get().songs.length === 2);
  assert.match(context.store.get().songs[0].text, /Manhã/);
  assert.match(toasts(), /2 músicas importadas\. 2 arquivos não tinham música/);
});

test('with sales on, the limit stops new songs and keeps everything else', async t => {
  const songs = Array.from({ length: 19 }, (_, i) => ({ id: `s${i}`, title: `Música ${i}` }));
  const { context, go, window } = await open(t, { data: { songs }, settings: { ...config, salesOn: true } });
  await importFiles(context, [new window.File(['G\nA'], 'a.txt'), new window.File(['G\nB'], 'b.txt')]);
  assert.equal(context.store.get().songs.length, 20);
  assert.match(toasts(), /1 música importada\. 1 ficou de fora/);
  assert.match(text(), /A versão gratuita guarda 20 músicas/);
  go('editar/nova');
  assert.equal(document.querySelector('form'), null);
  go('editar/s3');
  fill('Nome da música', 'Outro nome');
  click('Guardar música');
  assert.ok(context.store.get().songs.some(({ title }) => title === 'Outro nome'));
});

test('a setlist is created, filled, ordered and timed', async t => {
  const { go, context, window } = await open(t, { data: { ...example(), setlists: [] } });
  go('repertorios');
  assert.match(text(), /Monte o show antes de subir no palco/);
  go('dados/novo');
  fill('Tempo combinado (minutos)', '9999');
  fill('Pausa entre músicas (segundos)', '9999');
  click('Guardar');
  assert.match(text(), /Dê um nome/);
  assert.match(text(), /até 1440/);
  assert.match(text(), /até 600/);
  fill('Nome', 'Show');
  fill('Data', '2027-02-01');
  fill('Tempo combinado (minutos)', '6');
  fill('Pausa entre músicas (segundos)', '');
  click('Guardar');
  const { id } = context.store.get().setlists[0];
  assert.equal(window.location.hash, `#/repertorio/${id}`);
  go(`escolher/${id}`);
  fill('Buscar por nome, artista ou etiqueta', 'estrada');
  const add = document.querySelector('[aria-label="Pôr na lista: Estrada de Barro"]');
  add.click();
  assert.match(text(), /Já está na lista/);
  assert.equal(add.textContent, 'Pôr de novo');
  add.click();
  assert.match(text(), /2 vezes/);
  go(`repertorio/${id}`);
  // 2 x 3:35 = 7:10, rounded to 7 min
  assert.match(text(), /Passa 1 min dos 6 min combinados/);
  click('Pôr bloco');
  click('Pôr intervalo');
  const order = () => context.store.get().setlists[0].items.map(({ type }) => type);
  document.querySelector('[aria-label="Subir Bloco 1"]').click();
  document.querySelector('[aria-label="Subir Bloco 1"]').focus();
  document.querySelector('[aria-label="Subir Bloco 1"]').click();
  assert.deepEqual(order(), ['block', 'song', 'song', 'break']);
  // at the top the button is off, and the focus goes to its neighbour
  assert.equal(document.activeElement.getAttribute('aria-label'), 'Descer Bloco 1');
  document.querySelector('[aria-label="Descer Bloco 1"]').click();
  assert.deepEqual(order(), ['song', 'block', 'song', 'break']);
  go(`dados/${id}`);
  fill('Tempo combinado (minutos)', '');
  click('Guardar');
  go(`repertorio/${id}`);
  assert.doesNotMatch(text(), /combinados/);
  go(`dados/${id}`);
  fill('Tempo combinado (minutos)', '22'); // 7:10 + 15 min = 22:10
  click('Guardar');
  go(`repertorio/${id}`);
  assert.match(text(), /Fecha certinho com os 22 min/);
  go('repertorios');
  assert.match(text(), /01\/02\/2027 · 2 músicas · 22 min/);
});

test('the items of a setlist: key of the night, singer, set and break', async t => {
  const { go, context } = await open(t, { data: example() });
  const setlist = () => context.store.get().setlists[0];
  const [block, first, , pause] = setlist().items;
  go(`item/${setlist().id}:${first.id}`);
  assert.match(text(), /Automático: .*Vai tocar em tom Bb, capotraste na 3ª casa \(forma de G\)/);
  choose('personId', '');
  assert.match(text(), /Vai tocar em tom G\./);
  choose('key', 'A');
  choose('capo', '2');
  assert.match(text(), /Vai tocar em tom A, capotraste na 2ª casa \(forma de G\)/);
  click('Guardar');
  assert.deepEqual([setlist().items[1].key, setlist().items[1].capo], ['A', 2]);
  go(`item/${setlist().id}:${block.id}`);
  fill('Nome do bloco', '');
  click('Guardar');
  assert.match(text(), /Dê um nome ao bloco/);
  fill('Nome do bloco', 'Abertura');
  click('Guardar');
  go(`item/${setlist().id}:${pause.id}`);
  fill('Duração em minutos', '0');
  click('Guardar');
  assert.match(text(), /Use de 1 a 240 minutos/);
  fill('Duração em minutos', '20');
  click('Guardar');
  assert.deepEqual([setlist().items[0].title, setlist().items[3].minutes], ['Abertura', 20]);
  go(`item/${setlist().id}:${pause.id}`);
  click('Tirar do repertório');
  assert.equal(setlist().items.length, 6);
});

test('a song without key has no key of the night', async t => {
  const data = {
    songs: [{ id: 'a', title: 'A' }],
    people: [{ id: 'p', name: 'Ana' }],
    setlists: [{ id: 's', title: 'S', items: [{ id: 'i', type: 'song', songId: 'a' }] }],
  };
  const { go, context } = await open(t, { data });
  go('item/s:i');
  assert.match(text(), /Esta música está sem tom/);
  choose('personId', 'p');
  click('Guardar');
  assert.equal(context.store.get().setlists[0].items[0].personId, 'p');
  go('repertorio/s');
  assert.match(text(), /1 música está sem duração/);
});

test('a setlist is duplicated, printed and excluded', async t => {
  const { go, context, downloads, device } = await open(t, { data: example() });
  const { id } = context.store.get().setlists[0];
  go(`repertorio/${id}`);
  for (const label of ['Baixar PDF: lista', 'Baixar PDF: cifras', 'Enviar PDF: lista', 'Enviar PDF: cifras'])
    document.querySelector(`[aria-label="${label}"]`).click();
  await until(() => downloads.length === 4);
  assert.ok(downloads.includes('lista-noite-no-bar-exemplo.pdf'));
  device.full = true;
  click('Duplicar');
  click('Pôr bloco');
  assert.equal(context.store.get().setlists.length, 1);
  device.full = false;
  click('Duplicar');
  assert.equal(context.store.get().setlists[1].title, 'Noite no bar (exemplo) (cópia)');
  go(`repertorio/${id}`);
  click('Excluir repertório');
  await answer('Cancelar');
  assert.equal(context.store.get().setlists.length, 2);
  click('Excluir repertório');
  await answer('Excluir');
  await until(() => context.store.get().setlists.length === 1);
  assert.equal(context.store.get().songs.length, 4);
});

test('dragging by the handle moves the item once, when the finger leaves', async t => {
  const { go, context, window } = await open(t, { data: example() });
  const { id, items } = context.store.get().setlists[0];
  go(`repertorio/${id}`);
  let scrolled = 0;
  window.scrollBy = (_, y) => (scrolled += y);
  const list = document.querySelector('.order-list');
  // jsdom has no layout: each row is 50 px tall, in the order of the page
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    const top = [...(this.parentElement?.children ?? [])].indexOf(this) * 50;
    return { top, height: 50 };
  };
  const event = (type, target, props) =>
    target.dispatchEvent(Object.assign(new window.Event(type, { bubbles: true, cancelable: true }), props));
  const order = () =>
    context.store
      .get()
      .setlists[0].items.map(item => items.findIndex(({ id: original }) => original === item.id))
      .join('');
  event('pointerdown', list.querySelector('strong'), { button: 0 }); // outside the handle: nothing
  event('pointerdown', list.querySelectorAll('.grip')[0], { button: 2 });
  assert.equal(list.querySelector('.dragging'), null);
  const drag = (from, y, end) => {
    event('pointerdown', list.querySelectorAll('.grip')[from], { button: 0 });
    event('pointermove', document, { clientY: y });
    event(end, document, {});
  };
  drag(0, 130, 'pointerup'); // below the middle of the rows at 50 and 100 px
  assert.equal(order(), '1203456');
  drag(0, 0, 'pointerup'); // did not leave its place
  assert.equal(order(), '1203456');
  drag(0, window.innerHeight, 'pointercancel'); // the system interrupted: everything goes back
  assert.equal(order(), '1203456');
  assert.equal(list.firstElementChild.dataset.id, items[1].id);
  assert.equal(scrolled, 0); // -12 near the top and +12 near the bottom
});

test('singers: repeated names are refused and excluding one takes the keys along', async t => {
  const { go, context } = await open(t, { data: example() });
  go('cantores');
  assert.match(text(), /tom Bb, capotraste na 3ª casa \(forma de G\)/);
  click('Adicionar');
  assert.match(text(), /Escreva o nome/);
  fill('Nome de quem canta', 'ana (EXEMPLO)');
  click('Adicionar');
  assert.match(text(), /já está na lista/);
  fill('Nome de quem canta', 'Caio');
  click('Adicionar');
  assert.match(text(), /Nenhum tom guardado/);
  document.querySelector('[aria-label="Excluir Caio"]').click();
  await answer('Excluir');
  await until(() => context.store.get().people.length === 2);
  document.querySelector('[aria-label="Excluir Ana (exemplo)"]').click();
  await until(() => document.querySelector('dialog'));
  assert.match(document.querySelector('dialog').textContent, /2 tons guardados serão apagados/);
  await answer('Cancelar');
  assert.equal(context.store.get().people.length, 2);
  document.querySelector('[aria-label="Excluir Ana (exemplo)"]').click();
  await answer('Excluir');
  await until(() => context.store.get().people.length === 1);
  const { songs, setlists } = context.store.get();
  assert.deepEqual(songs.flatMap(({ keys }) => keys).length, 1);
  assert.ok(setlists[0].items.every(item => !item.personId));
});

test('the notation chosen in the settings is used on the screen', async t => {
  const { go, context } = await open(t, {
    data: { songs: [{ id: 'a', title: 'A', key: 'C', text: 'Cmaj7  Bdim\nOi gente' }] },
  });
  go('ajustes');
  choose('notation', 'br');
  fill('Nome do artista ou da banda', 'Banda');
  click('Guardar');
  assert.match(toasts(), /Preferências guardadas/);
  assert.equal(context.store.get().settings.bandName, 'Banda');
  go('musica/a');
  assert.equal(chords(), 'C7M B°');
});

test('every kind of line is drawn, and a wide chord takes its own space', async t => {
  const source = 'Intro: G D\n\n[Refrão]\nC7M(9)\né\n[C7M(9)]a [G]b\n{c: devagar}\ne|--1--|\nsem acorde';
  const { go } = await open(t, { data: { songs: [{ id: 'a', title: 'A', key: 'C', text: source }] } });
  go('musica/a');
  const sheet = document.querySelector('.sheet');
  const kinds = [...sheet.children].map(({ className }) => className);
  assert.deepEqual(kinds, [
    'sheet-line sheet-row',
    'sheet-gap',
    'sheet-section',
    'sheet-line with-chords',
    'sheet-line with-chords',
    'sheet-comment',
    'sheet-tab',
    'sheet-line',
  ]);
  const cells = [...sheet.children[4].querySelectorAll('.cell')].map(({ className }) => className);
  // C7M(9) has only 2 letters until the next chord; G is free
  assert.deepEqual(cells, ['cell chorded tight', 'cell chorded']);
  assert.match(sheet.textContent, /e\|--1--\|/);
});

test('a key with an unusual name does not break the spelling', async () => {
  const { transposeChord } = await import('../src/domain/chords.js');
  // lowered sixth of Fb would need a double flat: plain C
  assert.equal(transposeChord('C', 0, 'Fb'), 'C');
  // minor third of Cb would be E double flat = D; its lowered second, D double flat = C
  assert.equal(transposeChord('D', 0, 'Cb'), 'D');
  // fourth sharp of G#: C double sharp = D; second of A#: B sharp sharp = C#
  assert.equal(transposeChord('C#', 0, 'B#'), 'C#');
});
