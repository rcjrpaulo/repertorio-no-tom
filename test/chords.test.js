import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAJOR_KEYS,
  MINOR_KEYS,
  guessKey,
  inNotation,
  keyDistance,
  parseChord,
  parseKey,
  pitch,
  transposeChord,
  transposeKey,
} from '../src/domain/chords.js';

test('chords of the Brazilian and of the international notation are recognized', () => {
  const chords =
    'C Cm C7 F#m7(b5) Bb/D G7M A4 Dsus4 Asus E° Eº C6/9 A7(9/13) A7(b9,13) E7/4 Am7M C7+ Cmaj7 Cm(maj7) CM7 D7#9 Gadd9 C(add9) Bø ' +
    'Bø7 D-7 D- G7sus4 F7M(#11) D9 Gm6 B7/F# Caug C+ Cdim7 Cmin7 G5 E7(#9) Galt Dm7b5 C2 Bb7M(9)/F';
  for (const chord of chords.split(' ')) assert.ok(parseChord(chord), chord);
  assert.deepEqual(parseChord('F#m7(b5)/A'), { root: 'F#', suffix: 'm7(b5)', bass: 'A' });
  assert.deepEqual(parseChord('C6/9'), { root: 'C', suffix: '6/9', bass: '' });
});

test('words of the lyrics are not chords', () => {
  for (const word of 'Ano Bem Amor Eu Da Dó Fa Fada Cada Dia Ela Gado Cm7x H Am/ /G a e em c7 C8 A/H'.split(' '))
    assert.equal(parseChord(word), null, word);
});

test('a token made to be slow is refused at once', () => {
  const started = performance.now();
  assert.equal(parseChord('C' + '7+5+'.repeat(5000) + 'x'), null);
  assert.equal(parseChord('C7+5+7+5+7+5+7+5+7x'), null);
  assert.ok(performance.now() - started < 200);
});

test('each note has its number, with sharps and flats', () => {
  // C=0, C#=1 ... B=11; Cb is one below C, the same key as B
  assert.deepEqual(['C', 'C#', 'Db', 'E', 'F', 'Bb', 'B', 'Cb', 'B#'].map(pitch), [0, 1, 1, 4, 5, 10, 11, 11, 0]);
});

test('transposing follows the spelling of the new key', () => {
  // G D/F# Em7 C up 3 semitones: G->Bb, D->F, F#->A, E->G, C->Eb. Bb major has flats
  assert.deepEqual(
    ['G', 'D/F#', 'Em7', 'C'].map(chord => transposeChord(chord, 3, 'Bb')),
    ['Bb', 'F/A', 'Gm7', 'Eb']
  );
  // up 2 to A major: F#m and not Gbm; E/G# and not E/Ab
  assert.deepEqual(
    ['G', 'D/F#', 'Em7', 'C'].map(chord => transposeChord(chord, 2, 'A')),
    ['A', 'E/G#', 'F#m7', 'D']
  );
});

test('chords outside the key are spelled as musicians write them', () => {
  // the seventh degree lowered: F in the key of G becomes Bb in the key of C, never A#
  assert.equal(transposeChord('F', 5, 'C'), 'Bb');
  // the lowered third and sixth of C: Eb and Ab
  assert.equal(transposeChord('Bb', 5, 'C'), 'Eb');
  assert.equal(transposeChord('Eb', 5, 'C'), 'Ab');
  // passing diminished between C and Dm: C#°, not Db°
  assert.equal(transposeChord('G#°', 5, 'C'), 'C#°');
  assert.equal(transposeChord('C#m7(b5)', 5, 'C'), 'F#m7(b5)');
  // the third of A7 is C#, and the seventh of C7 is Bb
  assert.equal(transposeChord('G7/B', 2, 'C'), 'A7/C#');
  assert.equal(transposeChord('D7/C', 10, 'F'), 'C7/Bb');
});

test('nobody has to read E#, Cb or a double sharp', () => {
  // E major to F# major: G#m -> A#m, B7 -> C#7, D#m7(b5) -> E#m7(b5), written F
  assert.deepEqual(
    ['G#m', 'B7', 'D#m7(b5)', 'E/G#'].map(chord => transposeChord(chord, 2, 'F#')),
    ['A#m', 'C#7', 'Fm7(b5)', 'F#/A#']
  );
  assert.equal(transposeChord('E', 1, 'Bbm'), 'F');
  // B in E flat minor: the sixth degree would be Cb
  assert.equal(transposeChord('C', 11, 'Ebm'), 'B');
  // tritone of D#: letter A with two sharps turns into plain A
  assert.equal(transposeChord('A', 0, 'D#'), 'A');
  assert.equal(transposeChord('C#', 0, 'G#'), 'C#');
  // second degree of G# is A#; lowered sixth of Db would be B double flat = A
  assert.equal(transposeChord('A', 0, 'Db'), 'A');
});

test('what is not a chord is not touched', () => {
  assert.equal(transposeChord('N.C.', 3, 'C'), 'N.C.');
  assert.equal(transposeChord('janela', 3, 'C'), 'janela');
});

test('going up and then down the same amount gives back the same chord, in every key', () => {
  for (const key of [...MAJOR_KEYS, ...MINOR_KEYS])
    for (let semitones = 1; semitones < 12; semitones++) {
      const { tonic, minor } = parseKey(key);
      const chord = tonic + (minor ? 'm' : '');
      const target = transposeKey(key, semitones);
      const there = transposeChord(chord, semitones, target);
      assert.equal(there, target, `${key} + ${semitones}`);
      assert.equal(transposeChord(there, 12 - semitones, key), chord, `${key} back from ${target}`);
    }
});

test('the key moves with its usual name and wraps around the octave', () => {
  assert.equal(transposeKey('G', 3), 'Bb');
  assert.equal(transposeKey('Am', -3), 'F#m');
  assert.equal(transposeKey('C', -2), 'Bb');
  assert.equal(transposeKey('Gb', 0), 'Gb'); // no change keeps the name the person chose
  assert.equal(keyDistance('G', 'Bb'), 3);
  assert.equal(keyDistance('Bb', 'G'), 9);
  assert.equal(parseKey('H'), null);
  assert.equal(parseKey('Cmaj'), null);
});

test('notation: Brazilian and international names of the same chord', () => {
  const br = {
    Cmaj7: 'C7M',
    CM7: 'C7M',
    Cmaj9: 'C7M(9)',
    Cdim7: 'C°',
    Cº: 'C°',
    'C-7': 'Cm7',
    Cmin: 'Cm',
    Cø7: 'Cø',
    'C+': 'C(#5)',
    Caug7: 'C7(#5)',
    CM: 'C',
    'Cm(maj7)/G': 'Cm(7M)/G',
    'C7M(9)': 'C7M(9)',
  };
  for (const [from, to] of Object.entries(br)) assert.equal(inNotation(from, 'br'), to, from);
  const intl = { C7M: 'Cmaj7', 'C°': 'Cdim', Cø: 'Cm7(b5)', 'C7M(9)/E': 'Cmaj7(9)/E', A4: 'Asus4', Cm7: 'Cm7' };
  for (const [from, to] of Object.entries(intl)) assert.equal(inNotation(from, 'intl'), to, from);
  // "7+" means different chords in Brazil and abroad, so nobody changes it
  assert.equal(inNotation('C7+', 'intl'), 'C7+');
  assert.equal(inNotation('Cmaj7', 'written'), 'Cmaj7');
  assert.equal(inNotation('N.C.', 'br'), 'N.C.');
});

test('the key is guessed from the chords', () => {
  assert.equal(guessKey(['G', 'D/F#', 'Em7', 'C', 'G']), 'G');
  assert.equal(guessKey(['Am', 'F', 'C', 'G', 'E7', 'Am']), 'Am');
  assert.equal(guessKey(['Dm7', 'G7', 'C7M']), 'C');
  assert.equal(guessKey(['Bm7(b5)', 'E7', 'Am']), 'Am');
  assert.equal(guessKey(['Bb', 'Eb', 'F7', 'Bb']), 'Bb');
  assert.equal(guessKey(['N.C.']), '');
  assert.equal(guessKey([]), '');
});
