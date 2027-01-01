// The two PDFs: the list for the floor of the stage, in big letters, and the songs with chords.
import { brDate } from '../core/dates.js';
import { createReport } from '../core/report.js';
import { textWidth, wrapText } from '../core/pdf.js';
import { fileName } from '../core/text.js';
import { describeArrangement } from './arrangement.js';
import { songsOf, timing } from './setlists.js';
import { parseSheet, snapToWords, transposeSheet, wordsOf } from './sheet.js';
import { formatTotal } from './time.js';

const INK = '#111111';
const SOFT = '#4b5563';
const MM = 0.3528; // one point in millimetres

/* ---------- list for the floor ---------- */

/** Sizes tried for the list, in points: the biggest one that fits in one page wins. */
const LIST_SIZES = [44, 40, 36, 32, 28, 25, 22, 20, 18];

/** Rows of the list: { kind, text, right, note }. */
export function listRows(setlist, songs) {
  const entries = new Map(songsOf(setlist, songs).map(entry => [entry.item.id, entry]));
  return setlist.items.map(item => {
    if (item.type === 'block') return { kind: 'block', text: item.title };
    if (item.type === 'break') return { kind: 'break', text: `Intervalo de ${item.minutes} min` };
    const { song, number, arrangement } = entries.get(item.id);
    const capo = arrangement.capo ? `capo ${arrangement.capo}` : '';
    return {
      kind: 'song',
      text: `${number}. ${song.title}`,
      right: arrangement.key,
      note: [capo, item.note].filter(Boolean).join(' · '),
    };
  });
}

function measureRow(row, size, width) {
  if (row.kind !== 'song')
    return { ...row, lines: wrapText(row.text, width, size * 0.6, true), height: size * 0.6 * MM * 1.3 + 3 };
  const keyWidth = row.right ? textWidth(row.right, size, true) + 5 : 0;
  const lines = wrapText(row.text, width - keyWidth, size, true);
  const notes = row.note ? wrapText(row.note, width, size * 0.5) : [];
  return {
    ...row,
    lines,
    notes,
    height: lines.length * size * MM * 1.15 + notes.length * size * 0.5 * MM * 1.2 + size * MM * 0.18,
  };
}

/** Title, songs and keys as big as one A4 page allows; a long list goes on in other pages at the smallest size. */
export function setlistPdf(setlist, songs, { bandName = '' } = {}) {
  const heading = [bandName, setlist.title].filter(Boolean).join(' · ');
  const doc = createReport({
    title: heading,
    accent: INK,
    margin: 12,
    footer: [setlist.title, brDate(setlist.date)].filter(Boolean).join(' · '),
  });
  const { total, music, untimed } = timing(setlist, songs);
  const summary = [brDate(setlist.date), music ? `${formatTotal(total)}${untimed ? ' ou mais' : ''}` : ''];
  doc.text([heading, ...summary].filter(Boolean).join(' · '), { size: 11, fill: SOFT, gap: 3 });

  const rows = listRows(setlist, songs);
  const available = doc.pdf.page.height - 18 - doc.y;
  const layouts = LIST_SIZES.map(size => ({ size, rows: rows.map(row => measureRow(row, size, doc.width)) }));
  const fits = ({ rows: list }) => list.reduce((sum, row) => sum + row.height, 0) <= available;
  const { size, rows: measured } = layouts.find(fits) ?? layouts.at(-1);
  measured.forEach(row => drawRow(doc, row, size));
  return doc.finish();
}

function drawRow(doc, row, size) {
  const { pdf, margin, width } = doc;
  doc.ensure(row.height);
  if (row.kind !== 'song') {
    const small = size * 0.6;
    pdf.rect(margin, doc.y + 1, width, row.height - 2, { fill: row.kind === 'block' ? '#111111' : '#e5e7eb' });
    const fill = row.kind === 'block' ? '#ffffff' : INK;
    pdf.text(row.lines[0], margin + 2, doc.y + row.height / 2 + small * MM * 0.35, { size: small, bold: true, fill });
    doc.y += row.height;
    return;
  }
  const top = doc.y;
  row.lines.forEach((line, index) =>
    pdf.text(line, margin, top + size * MM * (0.9 + index * 1.15), { size, bold: true, fill: INK })
  );
  pdf.text(row.right, margin + width, top + size * MM * 0.9, { size, bold: true, align: 'right', fill: INK });
  const notesTop = top + row.lines.length * size * MM * 1.15;
  row.notes.forEach((line, index) =>
    pdf.text(line, margin, notesTop + size * 0.5 * MM * (0.8 + index * 1.2), { size: size * 0.5, fill: SOFT })
  );
  doc.y += row.height;
}

/* ---------- songs with chords ---------- */

/**
 * Places the words of a line, breaking only between them. A chord may hang over the next syllables, but never over the next
 * chord: in that case the words open up. Returns rows of { chord, text, left }, in millimetres.
 */
export function layoutLine(line, width, size) {
  const space = textWidth(' ', size);
  const rows = [[]];
  let cursor = { left: 0, chordEnd: 0 };
  const place = (word, from) => {
    const at = { ...from };
    const cells = word.map(({ chord, text }) => {
      if (chord) at.left = Math.max(at.left, at.chordEnd);
      const cell = { chord, text, left: at.left };
      if (chord) at.chordEnd = at.left + textWidth(chord, size, true) + space;
      at.left += textWidth(text, size);
      return cell;
    });
    return { cells, at, right: Math.max(at.left, word.some(({ chord }) => chord) ? at.chordEnd : 0) - space };
  };
  for (const word of wordsOf(snapToWords(line))) {
    let placed = place(word, cursor);
    if (rows.at(-1).length && placed.right > width) {
      rows.push([]);
      placed = place(word, { left: 0, chordEnd: 0 });
    }
    rows.at(-1).push(...placed.cells);
    cursor = placed.at;
  }
  return rows;
}

function drawLyrics(doc, line, size) {
  const { pdf, margin, width } = doc;
  const textHeight = size * MM * 1.25;
  const chordHeight = line.chords.length ? size * MM * 1.15 : 0;
  for (const row of layoutLine(line, width, size)) {
    doc.ensure(textHeight + chordHeight);
    const baseline = doc.y + chordHeight + size * MM;
    for (const { chord, text, left } of row) {
      if (chord) pdf.text(chord, margin + left, doc.y + size * MM * 0.95, { size, bold: true, fill: '#8a2f0b' });
      if (text.trim()) pdf.text(text.trimEnd(), margin + left, baseline, { size, fill: INK });
    }
    doc.y += textHeight + chordHeight;
  }
}

/** Tablature only makes sense with every character in its column, and the PDF fonts are proportional. */
function drawTab(doc, { text }) {
  const { pdf, margin, width } = doc;
  const step = Math.min(1.7, width / text.length);
  doc.ensure(4);
  [...text].forEach((char, index) => {
    if (char !== ' ') pdf.text(char, margin + step * (index + 0.5), doc.y + 3, { size: step / 0.21, align: 'center' });
  });
  doc.y += 3.8;
}

const DRAW = {
  empty: doc => doc.space(3),
  section(doc, { text }) {
    doc.ensure(18); // the name of a part never stays alone at the end of the page
    doc.space(1.5);
    doc.text(text, { size: 10, bold: true, fill: SOFT, gap: 1 });
  },
  comment: (doc, { text }) => doc.text(text, { size: 9.5, fill: SOFT }),
  tab: drawTab,
  chords: (doc, { chords }, size) =>
    doc.text(chords.map(({ name }) => name).join('   '), { size, bold: true, fill: '#8a2f0b', gap: 1.5 }),
  lyrics: drawLyrics,
};

/** Songs with chords, each one starting on its own page. `entries`: [{ song, arrangement, note }]. */
export function sheetsPdf(title, entries, { size = 12, notation = 'written' } = {}) {
  const doc = createReport({ title, accent: INK, footer: title });
  entries.forEach(({ song, arrangement, note = '' }, index) => {
    if (index) doc.newPage();
    doc.text(song.title, { size: 18, bold: true, fill: INK, gap: 0.5 });
    const tempo = song.bpm ? `${song.bpm} BPM` : '';
    doc.text([song.artist, describeArrangement(arrangement), tempo].filter(Boolean).join(' · '), {
      size: 10,
      fill: SOFT,
      gap: 1,
    });
    if (note) doc.text(note, { size: 10, bold: true, gap: 1 });
    doc.rule();
    const lines = transposeSheet(parseSheet(song.text), arrangement, notation);
    lines.forEach(line => DRAW[line.kind](doc, line, size));
  });
  return doc.finish();
}

export const pdfName = (...parts) => `${fileName(parts.join(' '))}.pdf`;
