# Domain

Sources were read on 2027-01-01. The list with URLs is in `NOTES.md`.

## Chords (`src/domain/chords.js`)

| Rule | Why |
| --- | --- |
| Accepts Brazilian and international names: `7M`, `7+`, `maj7`, `4`, `sus4`, `°`, `º`, `dim`, `ø`, `m7(b5)`, `6/9`, `7(9/13)`, `/bass` | People paste from everywhere |
| At most 20 characters | No real chord is longer, and the pattern cannot be made slow on purpose |
| The spelling follows the **degree of the new key**: 10 semitones above C is Bb, not A# | Each letter appears once in a major scale; A# in C reads wrong |
| Diminished and half-diminished chords use the sharp spelling: C, C#°, Dm | They usually lead up to the next chord |
| The bass is an interval of **its own chord**: A7/C#, never A7/Db | C# is the third of A |
| E#, B#, Cb, Fb and double signs become the plain note | Correct in theory, slower to read on the stage |
| Zero semitones changes nothing, not even the spelling | What the person wrote is respected |
| `7+` is never translated | In Brazil it is the major seventh; elsewhere, often an augmented chord |

`guessKey()` is a suggestion: the key that contains most of the chords, with the last and the first as tie-breakers. The screen
says it is a guess.

## Lines (`src/domain/sheet.js`)

- **A line is a row of chords only when everything in it is a chord or a mark** (`|`, `2x`, `-`, `N.C.`). "A", "E" and "Em" are
  Portuguese words, so one real word in the line makes all of it lyrics. Known gap: a line of lyrics that is only "E" or "A".
- A row of chords joins the lyrics right below it, by column. A row with bars or a label ("Intro:") stays alone.
- Tablature (`e|--3--`) is shown as it is and is **not** transposed.
- `cleanSheet()` turns tabs into spaces up to the next multiple of 8, which is how terminals and editors show them.
- ChordPro: chords in brackets before the syllable, directives in braces, `[*text]` as annotation. Unknown directives are hidden
  and stay in the stored text.
- On the screen and in the PDF, a chord over the blank right before a word starts with the word. Exported files keep the column.
- In `.txt`, when the new chord is wider than its syllable the words open up: spaces between words, dashes inside one.

## Key and capo (`src/domain/arrangement.js`)

- Each fret raises everything one semitone: **sounding key = shape + fret**.
- `song.key` is the key of the **written** chords and `song.capo` the capo they assume. It is the same meaning as ChordPro's
  `{key}` and `{capo}`: with `{key: C}` and `{capo: 2}` listeners hear D.
- The keys of singers and of the night are **sounding** keys.
- Order of precedence in a setlist: key of the night, key of the singer, as written.
- Suggested capos: shapes of C, A, G, E, D (Am, Em, Dm) up to fret 7. Above it there is little neck left.

## Time (`src/domain/setlists.js`)

- Total = songs + gaps + breaks. The gap (20 s by default) counts only between two songs in a row, because a break or a new set
  already separates them.
- A song without duration counts as zero, and the screen says that the total is a minimum.

## Stage (`src/domain/stage.js`)

- Scroll: the line at `elapsed / duration` of the content stays at 35% of the height of the screen. It waits while the first
  lines are sung and stops at the end. Scrolling by hand moves the time, not the other way around.
- Without duration: 3:30, and the person adjusts the speed.
- Keys: arrows left and right change the song; Page Up, Page Down and the vertical arrows move inside it and change it at the ends.
- The beat indicator is a small dot, not a flash of the screen: at 260 BPM it blinks more than 4 times a second.

## Limits

20 songs in the free version, only while sales are on. Setlists, singers, PDFs and stage have no limit.

## Copyright

Law 9,610/1998: art. 7, V (music with or without lyrics is protected), 28 and 29 (use needs authorization, including reproduction
and storage in a database), 41 (70 years from January 1 after the death), 46, II (only small excerpts for private use), 68
(public performance; the promoter pays before, and delivers the list of works after), 99 (Ecad), 110 (joint liability).

**Works in the example** (`src/domain/example.js`):

| Song | Authors | Situation |
| --- | --- | --- |
| Varal de Domingo, Estrada de Barro, Valsa do Último Copo | Written for this project | Original |
| Noite Feliz | Joseph Mohr (died 1848-12-05), Franz Xaver Gruber (died 1863-06-07), Portuguese version by Friar Pedro Sinzig (died 1952-12-08) | Public domain in Brazil since 2023-01-01: 70 years from 1953-01-01 |

Only the first stanza is used. The chords were written for this project.
