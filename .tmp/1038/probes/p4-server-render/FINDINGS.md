# P4: server render and hydration (Effect UI 9a74c82, effect 4.1.6)

PROTOTYPE, throwaway (#1038 slice 0). Bun for the server render, Chromium for hydration.

**Rerun:** `bun p4-server-render/main.ts && node run.mjs p4-server-render`. Types: `tsc -p p4-server-render/tsconfig.json` is clean.

**Files:**
- `app.ts`: the roots App, AppDeclare, AppRedacted, AppTransient and AppStyleEl;
- `main.ts`: renders them under Bun and writes `server-output.json`, with its stdout in `server-stdout.txt`;
- `page.ts`: hydrates each root in its own container, watches it with a MutationObserver (`takeRecords` per phase), and compares node identity.

Citations are relative to `node_modules/@effect/ui/src/`.

## a. Is the ward part's starting style in the server HTML? Yes, and no mount ran

`<li id="_1b_App_1b_Ward_2j_a_2l_-subject" data-created-on="server" style="opacity:0;transform:translateY(12px)" data-ward="a">`. The server log has `init` and `parts` entries, and `mount entries on the server: 0`.

## b. Are a headless component's `head` entries in the server's head? Yes, but nothing in the head can carry a `<style>`

- `head`: `<title data-eui>Ward title</title><meta name="ward" content="from-ward" data-eui><link rel="stylesheet" href="data:text/css,.ward%7Bcolor:red%7D" data-eui>`.
- `htmlAttributes`: `data-ward-root="yes" data-eui="data-ward-root"`.
- Two identical wards' entries are written once (`HtmlHead.ts:24`).
- **The entry types, with no `<style>` among them:**
  - `HtmlHead.Entry` is Head.Entry | Reduce | Meta | Link | Lang | Dir | JsonLd | HtmlClass | BodyClass | HtmlData | BodyData (`HtmlHead.ts:68-79`).
  - `Head.Entry` is Title | TitleTemplate | Reduce (`Head.ts:62`).
- **The constructors:** `Head.title`, `titleTemplate` and `reduce`; `HtmlHead.meta`, `link`, `lang`, `dir`, `jsonLd`, `htmlClass`, `bodyClass`, `htmlData`, `bodyData` and `reduce`. A link takes no `nonce` (`HtmlHead.ts:101`).
- **Two ways around it that work:**
  - a stylesheet `<link>`, whose `href` can be a `data:` URL;
  - `h.el("style").children(css)` in the body, which renders `<style>.x{color:red}</style>` (text-only tags, `html/internal/server.ts:40-50`). That root was rendered on the server only, not hydrated.

## c. Can one Model field stay out of the encoded state? Not with an option, but a codec can

- **The ward's Model is in `state`:** `{"/App":…,"/App/Ward[a]":{"createdOn":"server"},"/App/Ward[a]/Leaf[]":…}`.
- **A `Schema.declare` field holding a function:**
  - There's no error, but the **whole ward is left out**: it's listed in `~deferred`, failures are `[]`, and a warning is logged.
  - The warning: "DeclWard: its state doesn't encode as JSON, so the server sends no state for it and the client builds it and everything under it fresh, without hydration, and history doesn't restore it. Expected JSON value at ["handle"]".
- **A `Schema.Redacted` field:**
  - It's the same: the ward is deferred, with its own warning ("…holds a Schema.Redacted…"), and its Leaf child gets no state either.
  - On the client, `init` runs again (`parts createdOn:"client"`, Leaf `leaf(client)`).
  - **But its DOM is patched, not rebuilt,** despite what the warning says: the `li` stayed the same node, only `data-created-on` was patched from server to client, and the Leaf's text node was replaced.
  - The mechanism: `stateCodec.ts:85`; `serialize.ts:312-321`, where `under = true` covers everything below.
- **A plain Schema codec that encodes to `null` and decodes to empty works:**
  - AppTransient uses `encodeTo(Schema.Null, …)`, and `declare` with a `toCodecJson` link. Its state is `{"createdOn":"server","leavingA":null,"leavingB":null}`.
  - The client's Model has empty lists and `createdOn:"server"`, and hydration caused no DOM mutations.
- **Effect UI has no option for one field:** `restore` is for history only (`AGENTS.md:1124`), and `Redacted` takes the whole instance out (`AGENTS.md:1135`).
- **`UiStruct.evolve` can't set a field whose type is a function** (`UiStruct.ts:35`).

## d. Does hydration adopt the server's node, and keep its starting style? Yes

- `mount-start … sameNodeAsServerHtml:true, connected:true, style:"opacity:0;transform:translateY(12px)"`, logged before `adopted`.
- During hydration the App had 2 mutations, both removing root marker comments, and none in the 300 ms after.
- The style changes only when `Reveal` patches it: `opacity:0;…` → `opacity:1;…`.
- `init` runs on the client even for adopted instances, and their server Model is kept.

## e. Do paths and `p.id` values match between server and client? Yes

`p.id` was `_1b_App_1b_Ward_2j_a_2l_-subject` on both sides, the state paths were adopted, and no elements were inserted or removed.

## Caveats

- The wards were keyed; unkeyed sibling wards weren't tested.
- A harness artifact: the page shell's `<title>probe</title>` triggers a head-sync warning, "an unmarked <title> comes before the marked one".
