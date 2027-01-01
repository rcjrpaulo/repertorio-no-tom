# Architecture

One code base, two outputs: the site with the app in `/app/` (`dist/`) and the same app inside an Android package
(`dist-android/`). The business rules are pure functions, tested without a screen.

## Layers and direction of the dependencies

```
src/core  ◄── src/domain ◄── src/ui/screens ◄── src/ui/main.js
   ▲                              │
   └──────── src/ui/kit ◄─────────┘
src/core  ◄── src/site ◄── scripts/build.js ◄── content/
```

The arrow points to what is imported. ESLint blocks the opposite (`no-restricted-imports`).

- **`src/core/`** knows nothing about the product. `pdf.js` writes PDF files without a library and `report.js` breaks pages
  and tables on top of it; `qr.js` and `pix.js` build the Pix code; `license.js` checks a signed key without a server.
- **`src/domain/`** has the rules and `parseState()`, the only entry for stored data.
- **`src/ui/kit/`** is the frame: `app.js` (routes in the hash, license, navigation), `store.js` (one localStorage key per app),
  `widgets.js` (fields and dialogs), `files.js` (download and share, in the browser and in Android).
- **`src/ui/screens/`**: each screen is a function that receives the context and returns an element. To change something:
  `context.store.update(state => …)` and then `context.render()` or `context.go('route')`.
- **`src/site/`** turns `content/` into pages. `scripts/` touches disk, network and Chrome.

## This product

```
chords.js ◄── arrangement.js ◄── setlists.js ◄── documents.js (PDF)
    ▲                                 ▲
sheet.js ◄── export.js, songs.js ─────┤
    ▲            import.js            │
    └── src/ui/sheet-view.js       state.js (parseState, limits)
```

- **`chords.js`**: one chord at a time. Recognizes, transposes, spells and translates the notation; guesses the key.
- **`sheet.js`**: the whole text. `parseSheet()` turns any format into the same lines, `transposeSheet()` moves them and
  `wordsOf()` cuts them in cells that carry the chord and its syllable together. Screen and PDF draw these cells, so the
  alignment does not depend on a monospaced font or on the width of the page.
- **`arrangement.js`**: sounding key, shape and capo. Everything that shows a song goes through `arrange()`.
- **`setlists.js`**: order, time and the key of the night. **`stage.js`**: scroll position and beats as pure functions of time.
- **`src/ui/product.js`** lists routes and screens; `main.js` only starts them, so that the tests open the same product.
- **`src/ui/stage/`** receives the browser features (screen lock, audio, frames) as parameters, to be tested without them.
- **`src/ui/screens/stage.js`** has the only module-level state: the function that closes the stage that is open. The frame of
  the app swaps screens without telling the old one.

## Where to put new code

| Change | Place |
| --- | --- |
| Rule or calculation | `src/domain/` |
| Screen | `src/ui/screens/`, registered in `src/ui/main.js` |
| PDF of the product | `src/domain/documents.js`, with `createReport()` |
| Something of the stage | the math in `src/domain/stage.js`, the browser part in `src/ui/stage/` |
| Guide or page | a file in `content/guides/` or `content/pages/` |
| Color, font | `src/css/theme.css` |
| Something every sibling project would use | `src/core/` or `src/ui/kit/`, in all of them |

## Decisions

- **No framework and no bundler**: the browser loads ES modules directly and the service worker keeps them on the device.
- **localStorage instead of a server**: nothing to pay, nothing to invade, works without signal. The price is that backup is up
  to the person, so the app reminds them.
- **PDF made by hand**: it is the same in the browser and in Android, where `window.print()` does not exist.
- **CSP through `<meta>`**: it is what GitHub Pages allows; `deploy/nginx.conf` brings the headers for a VPS.

## References

- [Node.js 22: test runner](https://nodejs.org/docs/latest-v22.x/api/test.html)
- [MDN: JavaScript modules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules)
- [web.dev: strict CSP](https://web.dev/articles/strict-csp)
- [GitHub: secure use of Actions](https://docs.github.com/en/actions/reference/security/secure-use)
