# P4b on effect main (e1776c4): CSS from the server under a nonce-based CSP (2026-12-04)

PROTOTYPE, throwaway. P4's section b (`../p4-server-render`, on `Effect-TS/ui@9a74c82`) asked whether
a component's `head` can carry a `<style>`. This reruns it on `Effect-TS/effect` main at `e1776c4`
(pkg.pr.new), and adds what P4 didn't check: the page served under `style-src 'nonce-n0nce'`, then
hydrated in Chromium.

Run from `..`: `npm install` in this folder, then
`bun p4b-head-style-main/server.ts && node p4b-head-style-main/open.mjs`. Output:
`server-stdout.txt`, `server-output.json` (the head, the HTML and the document) and `result.json`.

The page (`app.ts`): `Page`'s view writes `h.el("style")` with `nonce` (`.x` red) and without one
(`.y` green), and places two headless `Ward`s on `.d` paragraphs. Each `Ward`'s `head` has a
stylesheet link with a `data:` URL (`.d` blue) and a link built from parsed JSON, with no cast, that
carries `nonce` and `onload`. `server.ts` fills a template with `HtmlServer.document`. The template
carries the CSP as a meta tag, since the page is opened from a file.

## Server (`server-stdout.txt`)

- **There's still no `<style>` entry:** `HtmlHead.Entry` is `Head.Entry | Reduce | Meta | Link |
  Lang | Dir | JsonLd | HtmlClass | BodyClass | HtmlData | BodyData` (`html/HtmlHead.ts:69-80`).
- **A headless component's head reaches the server head, once for two instances:** `<link
  rel="stylesheet" href="data:text/css,…" data-eui><link rel="preload" href="/fonts.css" as="style"
  data-eui>`.
- **The link's `nonce` and `onload` are dropped at run time** (new since P4: Effect-TS/effect#11412,
  fixed by #11424, `html/internal/headAttributes.ts:52`). Nothing a component writes in the head can
  carry a nonce.
- **`renderToHtml` takes no nonce:** its options are `budget`, `key`, `static` and `includeProps`
  (`html/HtmlServer.ts:186-205`).
- **A body `<style>` is written as given,** `nonce` included: `<style nonce="n0nce"
  id="with-nonce">.x{color:rgb(255, 0, 0)}</style>`.

## Browser, under `style-src 'nonce-n0nce'` (`result.json`)

| | server HTML | adopted | after `Bump` |
|---|---|---|---|
| `.x`, body `<style nonce>` | red, applied | red, same node, `nonce` untouched | red |
| `.y`, body `<style>` without a nonce | blocked (`style-src-elem`, `inline`) | blocked | blocked |
| `.d`, the `data:` link | blocked (`style-src-elem`, `data`) | blocked | blocked |

Hydration's only mutations are the two root comment markers it removes. `Bump` changes only the
counter's text. The `file:///fonts.css` preload is blocked too, as expected.

**So a `<style nonce>` in a view works, from the first paint through hydration.** What it needs is a
view to put it in, and a headless component has none. The consumer has to place it, and pass the
nonce down to it. Each instance writes its own copy, where head entries are written once, and a
`<style>` outside the head isn't conforming HTML.
