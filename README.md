# .art to layered PSD

A web page that converts layered `.art` drawing files into Photoshop `.psd` files, keeping every
layer. The conversion runs entirely in the browser: **nothing is uploaded**. You can confirm that
by reading the code in this repository, or by watching the browser's network panel while it runs.

**Use it:** https://weborg-consulting.github.io/art-to-psd/

## What comes across

- Every layer, with its name, position, opacity and visibility (hidden layers stay hidden).
- A flattened preview, so Finder, the Files app and Preview show the picture.

## What doesn't, yet

- **Text layers** arrive as pixels. They look right but can't be retyped.
- **Layer masks** and **blend modes other than Normal** aren't carried over. Those files still
  convert, with a warning listing what was left out, and a link to report the file so support can
  be added.

If a file doesn't convert, or the PSD looks wrong, every file on the page has **Report on GitHub**
and **Email it to us** links with the details filled in. Email needs no account: on iPhone and iPad,
Mail offers Mail Drop for files too big to attach. Sharing the file is always optional.

Only `.art` and `.artstudio` files are accepted. Artstudio Pro's `.artstudio` format isn't supported;
if one isn't in the `.art` layout, the page says so and invites the person to send it in. Anything else is refused without being read, and a
program renamed to `.art` (Windows, Linux or macOS executables, or scripts) is refused by its first
bytes. Refused files get no report links.

## Support

The converter is free, with no ads. If it rescued your artwork, you can
[buy me a coffee on Ko-fi](https://ko-fi.com/weborg). The page links to Ko-fi with a plain link;
no Ko-fi script is loaded, so the "nothing is uploaded" promise still holds.

## The .art format

Worked out from real files; integers are little-endian.

| Bytes           | Contents                                                                |
| --------------- | ----------------------------------------------------------------------- |
| `00 00 00 40`   | Magic                                                                   |
| type 1 + length | XML property list: canvas size, and per layer its name, rectangle, etc. |
| type 3 + length | One per layer, bottom first: 8-bit RGBA, straight alpha, rows top-down, |
|                 | cropped to the layer's content rectangle (`contentX0..X1`, inclusive)   |

The PSD written is 8-bit RGB with one pixel layer per `.art` layer and PackBits (RLE)
compression, which makes it roughly a quarter the size of the raw pixels.

## Development

Needs Node 22 (`.nvmrc`).

```bash
npm install
npm run dev            # local page with hot reload
npm run build          # production build into dist/
```

| Command                          | What it runs                                                      |
| -------------------------------- | ----------------------------------------------------------------- |
| `npm run lint`                   | ESLint (type-checked rules, size limits, no forced waits)         |
| `npm run format:check`           | Prettier                                                          |
| `npm run typecheck`              | TypeScript, strict                                                |
| `npm run test:unit`              | Pure functions in `src/**/*.test.ts`                              |
| `npm run test:integration`       | The whole converter on generated files, decoded by `ag-psd`       |
| `npm run test:system`            | Playwright, desktop Chromium and iPhone WebKit, page object model |
| `npm run verify:folder -- <dir>` | Converts every real `.art` in a folder and checks each layer      |

### How the code is laid out

- `src/art/` reads `.art`. `layout.ts` and `plist.ts` are pure; `reader.ts` is the only part that
  touches a `Blob`, and reads one layer at a time so large files fit in a phone's memory.
- `src/psd/` writes PSD. Every module is pure: values in, bytes out.
- `src/convert.ts` joins the two.
- `src/ui/format.ts` holds every message the page shows (pure, unit-tested); `src/ui/dom.ts` is
  the only module that touches the page.

### Tests

- **Unit**: arguments in, value out, no I/O and no mocks. Edge cases and input sweeps live here.
- **Integration**: real `Blob`s built by `tests/fixtures/art-builder.ts`, converted, then decoded
  with `ag-psd`, an independent PSD reader, so the converter is never checked with its own code.
  The flattened image is compared with a separately written reference composite.
- **System**: the built page in real browsers, through the page objects in `e2e/pages/`. Tests wait
  on web-first assertions only; fixed and load-state waits fail lint.

No real artwork is committed; `.art` and `.psd` files are git-ignored. Use
`npm run verify:folder` to check against real files locally.

Commits follow [Conventional Commits](https://www.conventionalcommits.org/), checked by a git
hook and in CI. CI runs on self-hosted runners.

## License

MIT
