# Notes

## Decisions

- **No catalog and no search of songs**: it would need a license. The app is the folder; the person fills it.
- **Cells instead of monospaced text**: a chord is drawn inside the element of its syllable. It survives any font size, line break
  and PDF font, which is what fails when sheets are zoomed.
- **Spelling by degree**, not by a list of "flat keys": borrowed chords (Bb in C, Eb in C) come out right.
- **The stored text is the original.** Everything else is computed when shown.
- **The stage is always dark**, whatever the theme of the device. It asks for full screen and hides the navigation.
- **Screen lock**: Screen Wake Lock API, asked again when the page comes back. No silent-video trick: when the browser does not
  offer it or refuses, the stage says so.
- **Metronome on the audio clock**, with the light on the same schedule. Until the browser releases the sound, only the light works.
- **Dragging listens on the document**: moving the item in the page makes the handle lose the pointer capture (found by the e2e).
- **The import field accepts only extensions**: with a MIME type in the list, the Android picker would hide `.cho` files.
- **`.cho` is saved as `application/octet-stream`**: with `text/plain` Android may rename it to `.cho.txt`.

## Sources (read on 2027-01-01)

| Subject | Source |
| --- | --- |
| Copyright | Law 9,610/1998, Planalto: https://www.planalto.gov.br/ccivil_03/leis/l9610.htm |
| Who pays Ecad for live music in bars | https://www4.ecad.org.br/blog/bares-e-restaurantes-precisam-pagar-o-ecad/ (*) |
| Who pays and who sends the list in shows | https://www4.ecad.org.br/blog/o-pagamento-de-direitos-autorais-em-shows-ao-vivo/ (*) |
| ChordPro | https://www.chordpro.org/chordpro/chordpro-introduction/, `/chordpro-directives/`, `/directives-key/`, `/directives-capo/` |
| Screen lock | https://developer.mozilla.org/docs/Web/API/Screen_Wake_Lock_API |
| Joseph Mohr | https://www.luterano.org.br/josef-mohr-1792-1848 |
| Franz Xaver Gruber | https://www.luterano.org.br/franz-xaver-gruber-1797-1863 (the title says 1797, the text says born in 1787) |
| Pedro Sinzig | https://www.luterano.org.br/pedro-sinzig-1876-1952 |
| Authorship of the Portuguese text | https://www.lieder.net/lieder/get_text.html?TextId=120034 (c. 1912; first stanza compared, same words) |

(*) The Ecad site refuses automated reading (403). What the guide says comes from the excerpts shown by a search restricted to
ecad.org.br, and agrees with articles 68 and 110 of the law. **Open both pages by hand before publishing.**

## Open

- Real Bluetooth pedal, real Android phone and iPhone: not tested. The keys were tested in Chrome on a computer.
- **Screen lock inside the Android package**: no source found about `navigator.wakeLock` in WebView. If it is missing, the stage shows
  the notice. The fix belongs to the shared shell: a bridge function that sets `FLAG_KEEP_SCREEN_ON` while the stage is open.
- Full screen inside the Android package also depends on the shell (`onShowCustomView`). The stage covers the page without it.
- A musician should read the chords of the original songs and the guides.
- Chord diagrams, editing by dragging chords and sharing a setlist between devices were left out.
- Weddings, private parties and churches have their own rules at Ecad. The guide only says to ask.
