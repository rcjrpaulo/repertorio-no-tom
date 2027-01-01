// What a musician does: paste a song, transpose it, save the key of a singer, build a setlist, play it on the stage.
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, click, content, fill, fits, openApp, openTab } from './support.js';

const ATTACK = '<img src=x onerror=alert(1)>';
const SONG = '   G            D/F#\nA noite canta na janela\nEm7         C\nE a rua espera';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Distance, in pixels, between each chord and the syllable it was written over. */
const offsets = tab =>
  tab.$$eval('.cell .chord', chords =>
    chords.map(chord => {
      const range = document.createRange();
      range.selectNodeContents(chord.nextSibling);
      return Math.abs(chord.getBoundingClientRect().left - range.getBoundingClientRect().left);
    })
  );
const chords = tab => tab.$$eval('.sheet .chord', list => list.map(chord => chord.textContent).join(' '));

async function songFlow(tab, shot) {
  await openApp(tab);
  await shot(tab, 'empty');
  await click(tab, 'Adicionar música');
  await click(tab, 'Guardar música');
  check('a song without a name is refused', (await content(tab)).includes('Dê um nome para a música.'));
  await fill(tab, 'Nome da música', ATTACK);
  await fill(tab, 'Cifra', SONG);
  await click(tab, 'Conferir a cifra');
  check('the key is suggested from the chords', (await content(tab)).includes('Tom provável: G (maior).'));
  await shot(tab, 'form');
  await click(tab, 'Guardar música');
  check('what the person types appears as text', (await content(tab)).includes(ATTACK));
  check(
    'the chords keep their place over the words',
    (await offsets(tab)).every(distance => distance < 1)
  );
  check('words that look like chords stay as words', (await chords(tab)) === 'G D/F# Em7 C');
  for (let i = 0; i < 3; i++) await click(tab, '+ meio tom');
  check('three semitones up: G becomes Bb, with flats', (await chords(tab)) === 'Bb F/A Gm7 Eb');
  await click(tab, 'G · capo 3');
  check('the capo gives back the easy shapes', (await chords(tab)) === 'G D/F# Em7 C');
  await openApp(tab);
  await click(tab, ATTACK);
}

async function exampleFlow(tab, shot) {
  const clearToasts = () => tab.$$eval('.toast', list => list.forEach(toast => toast.remove()));
  await openApp(tab, 'ajustes');
  await click(tab, 'Apagar meus dados deste aparelho');
  await click(tab, 'Apagar tudo');
  await pause(200);
  await click(tab, 'Ver com um exemplo');
  check('the example fills the folder', (await tab.$$('.song-list li')).length === 4);
  await clearToasts();
  await shot(tab, 'songs');
  await openRow(tab, 'Varal de Domingo');
  const ana = await tab.$eval('select[name=person] option:nth-child(2)', option => option.value);
  await tab.select('select[name=person]', ana);
  check('the singer opens in her key', (await tab.$eval('.key-big', e => e.textContent)) === 'Bb');
  await shot(tab, 'song', { fullPage: true });
}

/** Opens a row of a list: its link has the title and the details together. */
async function openRow(tab, title) {
  await tab.evaluate(
    text => [...document.querySelectorAll('.row-link')].find(e => e.textContent.includes(text)).click(),
    title
  );
  await pause(200);
}

async function setlistFlow(tab, shot) {
  await openApp(tab, 'repertorios');
  await openRow(tab, 'Noite no bar');
  check('the time of the show is added up', (await content(tab)).includes('Faltam 7 min para os 30 min combinados.'));
  await shot(tab, 'setlist', { fullPage: true });
  const order = () => tab.$$eval('.order-list strong', list => list.map(e => e.textContent).join('|'));
  const before = await order();
  await dragFirstSong(tab);
  const after = await order();
  check(
    'dragging changes the order',
    after !== before && after.includes('1. Estrada de Barro|2. Varal de Domingo'),
    after
  );
  await tab.click('[aria-label="Subir Varal de Domingo"]');
  check('the buttons do the same', (await order()) === before);
  check(
    'the focus stays on the song that moved',
    await tab.evaluate(() => document.activeElement.closest('li') !== null)
  );
  check('the screen fits on a phone', await fits(tab));
}

async function dragFirstSong(tab) {
  await tab.evaluate(() => document.querySelector('.order-list').scrollIntoView({ block: 'center' }));
  const boxes = await tab.$$eval('.grip', grips => grips.map(grip => grip.getBoundingClientRect().toJSON()));
  const middle = box => [box.x + box.width / 2, box.y + box.height / 2];
  await tab.mouse.move(...middle(boxes[1]));
  await tab.mouse.down();
  const [x, y] = middle(boxes[2]);
  await tab.mouse.move(x, y + 12, { steps: 6 });
  await tab.mouse.up();
  await pause(150);
}

async function stageFlow(tab, shot) {
  await click(tab, 'Modo palco');
  const title = () => tab.$eval('.stage-title', e => e.textContent);
  check('the stage opens on the first song', (await title()) === '1. Varal de Domingo');
  await pause(600);
  const wake = await tab.evaluate(() => [
    navigator.wakeLock !== undefined,
    document.querySelector('.stage-message').textContent,
  ]);
  console.log(`      wake lock in this Chrome: ${wake[0]}, message: "${wake[1]}"`);
  check(
    'the stage covers the whole window',
    await tab.evaluate(() => {
      const box = document.querySelector('.stage').getBoundingClientRect();
      return (
        box.top === 0 &&
        Math.round(box.height) === window.innerHeight &&
        getComputedStyle(document.querySelector('.app-nav')).display === 'none'
      );
    })
  );
  await shot(tab, 'stage');
  for (let i = 0; i < 3; i++) await tab.click('[aria-label="Aumentar a letra"]');
  check(
    'the chords keep their place in big letters',
    (await offsets(tab)).every(distance => distance < 1)
  );
  check('the words wrap inside the screen', await tab.$eval('.stage-sheet', e => e.scrollWidth <= e.clientWidth));
  await shot(tab, 'stage-big');
  await click(tab, 'Rolar');
  await tab.$eval('.stage-sheet', e => (e.scrollTop = 60));
  await pause(1500);
  const top = await tab.$eval('.stage-sheet', e => e.scrollTop);
  check('the song scrolls by itself from where the person left it', top > 61, String(top));
  await click(tab, 'Parar');
  await click(tab, 'Batida');
  const lit = await tab.waitForSelector('.beat.on', { timeout: 3000 }).then(
    () => true,
    () => false
  );
  check('the metronome lights up', lit);
  await click(tab, 'Batida: luz');
  await tab.keyboard.press('ArrowRight');
  check('the pedal goes to the next song', (await title()) === '2. Estrada de Barro');
  for (let i = 0; i < 8 && (await title()).startsWith('2'); i++) await tab.keyboard.press('PageDown');
  check('the page pedal reads to the end and then changes the song', (await title()) === '3. Noite Feliz');
  await tab.reload({ waitUntil: 'load' });
  await tab.waitForSelector('.stage-title');
  check('reloading in the middle of the show opens the same song', (await title()) === '3. Noite Feliz');
  await click(tab, 'Sair');
  check(
    'leaving gives the screen back',
    (await tab.$('.stage')) === null && (await content(tab)).includes('Noite no bar')
  );
}

/** Downloads the PDFs for real and looks at what reached the disk. */
async function paperFlow(tab) {
  const folder = mkdtempSync(join(tmpdir(), 'pdf-'));
  const session = await tab.createCDPSession();
  await session.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: folder });
  await tab.click('[aria-label="Baixar PDF: lista"]');
  await tab.click('[aria-label="Baixar PDF: cifras"]');
  for (let i = 0; i < 30 && readdirSync(folder).filter(name => name.endsWith('.pdf')).length < 2; i++) await pause(100);
  const names = readdirSync(folder).sort();
  check(
    'the two PDFs reach the disk',
    names.join() === 'cifras-noite-no-bar-exemplo.pdf,lista-noite-no-bar-exemplo.pdf',
    names.join()
  );
  const files = names.map(name => readFileSync(join(folder, name)));
  check(
    'they are PDF files',
    files.every(bytes => bytes.subarray(0, 5).toString() === '%PDF-')
  );
  if (process.env.SHOTS) names.forEach((name, i) => writeFileSync(join(process.env.SHOTS, name), files[i]));
  rmSync(folder, { recursive: true, force: true });
}

async function importFlow(tab) {
  const folder = mkdtempSync(join(tmpdir(), 'songs-'));
  const path = join(folder, 'minha.cho');
  writeFileSync(path, '{title: Do arquivo}\n{key: D}\n[D]Oi [A7]mundo\n');
  await openApp(tab);
  const input = await tab.$('#import-songs');
  await input.uploadFile(path);
  await pause(300);
  check('a ChordPro file becomes a song', (await content(tab)).includes('Do arquivo'));
  rmSync(folder, { recursive: true, force: true });
}

/** Main screens in the other color scheme, in a small phone and on a computer, only for the screenshots. */
async function pictures(tab, shot) {
  if (!process.env.SHOTS) return;
  await tab.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await openApp(tab);
  await shot(tab, 'songs-dark');
  await openRow(tab, 'Varal de Domingo');
  await shot(tab, 'song-dark');
  await openApp(tab, 'repertorios');
  await openRow(tab, 'Noite no bar');
  await shot(tab, 'setlist-dark');
  await openRow(tab, '1. Varal');
  await shot(tab, 'item-dark');
  await tab.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await openApp(tab, 'cantores');
  await shot(tab, 'singers');
  await openApp(tab, 'ajustes');
  await shot(tab, 'settings');
  const home = tab.url().replace(/app\/.*$/, '');
  for (const [name, width, height] of [
    ['home-phone', 390, 844],
    ['home-desktop', 1280, 900],
  ]) {
    await tab.setViewport({ width, height, deviceScaleFactor: 2 });
    await tab.goto(home, { waitUntil: 'load' });
    await shot(tab, name, { fullPage: true });
  }
}

/** `shot(tab, name)` saves a screenshot when SHOTS=folder is set. */
export async function productChecks(browser, { shot }) {
  const log = { external: [], errors: [] };
  const tab = await openTab(browser, log);
  await tab.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await songFlow(tab, shot);
  await exampleFlow(tab, shot);
  await setlistFlow(tab, shot);
  await stageFlow(tab, shot);
  await paperFlow(tab);
  await importFlow(tab);
  await pictures(tab, shot);
  check(
    'no error or external request',
    log.errors.length + log.external.length === 0,
    [...log.errors, ...log.external].join(' | ')
  );
  await tab.close();
}
