// Draws a song: every chord over its syllable, at any size, breaking lines only between words.
import { h } from './kit/dom.js';
import { snapToWords, wordsOf } from '../domain/sheet.js';

/**
 * A chord hangs over the next syllables. It only takes space of its own when it would reach the next chord, or pass the end
 * of its word by more than two letters, because the line may break right there.
 */
const needsRoom = ({ chord, room }, lettersLeft) => chord.length * 1.25 + 0.5 > room || chord.length - lettersLeft > 2;

const wordView = cells => {
  let lettersLeft = cells.reduce((sum, { text }) => sum + text.length, 0);
  return h(
    'span',
    { class: 'word' },
    cells.map(cell => {
      const tight = needsRoom(cell, lettersLeft);
      lettersLeft -= cell.text.length;
      return h(
        'span',
        { class: `cell${cell.chord ? ' chorded' : ''}${tight ? ' tight' : ''}` },
        cell.chord && h('b', { class: 'chord' }, cell.chord),
        cell.text
      );
    })
  );
};

const lyrics = line =>
  line.chords.length
    ? h('p', { class: 'sheet-line with-chords' }, wordsOf(snapToWords(line)).map(wordView))
    : h('p', { class: 'sheet-line' }, line.text);

const VIEWS = {
  empty: () => h('p', { class: 'sheet-gap' }),
  section: ({ text }) => h('h3', { class: 'sheet-section' }, text),
  comment: ({ text }) => h('p', { class: 'sheet-comment' }, text),
  tab: ({ text }) => h('pre', { class: 'sheet-tab', tabindex: '0' }, text),
  chords: ({ chords }) =>
    h(
      'p',
      { class: 'sheet-line sheet-row' },
      chords.map(({ name, chord }) => [chord ? h('b', { class: 'chord' }, name) : h('span', null, name), ' '])
    ),
  lyrics,
};

export const sheetView = lines =>
  h(
    'div',
    { class: 'sheet' },
    lines.map(line => VIEWS[line.kind](line))
  );
