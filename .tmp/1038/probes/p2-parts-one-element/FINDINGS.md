# P2: two parts on one element (Effect UI 9a74c82, effect 4.1.6)

PROTOTYPE, throwaway (#1038 slice 0). Chromium.

**Rerun:** `node run.mjs p2-parts-one-element`. Types: `tsc -p p2-parts-one-element/tsconfig.json` is clean, and `tsc -p p2-parts-one-element/neg/tsconfig.json` gives the 4 intended errors, each marked `// ERR n`.

**Files:**
- `ward.ts`: the Ward (`subject`, `subjectMaybe`, `subjectMerged`), Other, and three mounts that log the node they start on and their Scope closing;
- `page.ts`: the sections, which `drive.mjs` drives through `root.send`;
- `neg/types.ts`: the intended type errors.

Citations are relative to `node_modules/@effect/ui/src/` unless they name ui-kit.

## a. A ward part and a second headless component's part on one element: yes, both mounts run

The cases are `a1 = ward.subject(other.panel(h.div))` and `a2 = other.panel(ward.subject(h.div))`.
- **They start in the order the parts were applied, innermost first:** `#77 mount-start OtherMount a1, WardMount a1, WardMount a2, OtherMount a2`, all `connected:true`.
- **Both run on the same node:** `div#a1 mountedAs=OtherMount:a1,WardMount:a1`.
- **On removal** (`#285 mount-end`), both Scopes close in that same order, with the node still connected.
- **Why:**
  - The one-mount rule is per owner: `ownFields` (`View.ts:801-806`) and the check at `:1814-1821`.
  - Each part's mount lives in its own owned layer (`View.ts:1285`, `partsRun.ts:42-84`). Starting runs the element's own mount first (`partsRun.ts:55`), then the owned layers in order (`:56-70`). Detaching goes in the same order (`:78-83`).
- **Not run:** a part's decorate applying another part (`View.ts:1256-1258`).

## b. A ward part plus the consumer's own `.onMount`: yes, both run, and nothing throws

- **b1** chains `.onMount` before the part and **b2** after. In both, `ConsumerMount` started first, then `WardMount`, and they ended in that order.
- **b3:** two `.onMount` calls on one builder still throw: "…already has the mount ConsumerMount, and an element takes one" (`View.ts:1815-1820`).

## c. A ward part with ui-kit's Dialog popup, in both orders: yes

Both orders type-check (`page.ts:161-162`, `neg/types.ts:59-60`).

**c1, `ward.subject(dialog.popup(…))`, with `holdExit` turned on:**
- **Open:**
  - the ward's mount starts on `div#…Dialog_2j_c1_2l_-popup`;
  - the popup's style is `opacity:0;transform:translateY(12px);--nested-dialogs:0`;
  - Settled(true) is emitted, and focus is on `#c-close`.
- **After Escape, at 300 ms and 800 ms:** the popup is still there, with `data-closed`, `data-ending-style` and `inert`, and focus has gone back to the trigger.
- **`holdExit` turned off:** Settled(false) at 2852, and the ward's mount ends at 2854. The popup is gone.

**c2, `dialog.popup(ward.subject(…))`,** closed with the close button: the same.

**From ui-kit's source:**
- The popup merges styles through `forward` and `withStyle` (`ui-kit Dialog.ts:1544-1571`).
- The Dialog's own mount, TrackDialog, is on the **portal** (`:1476`), not the popup.
- The hold rule is at `:1393-1400`.

## d. Style conflicts: the last writer replaces the whole `style` attribute, unless a part merges through `forward`

Snapshots before, then after `setD(opacity 0.3, blue, styleOn false)`:

| case | setup | after the view patch |
|---|---|---|
| d1 | consumer `.style()` before the part | the ward's style only: `opacity:0.3;transform:translateY(12px)` |
| d2 | consumer `.style()` after the part | `color:blue` only |
| d3 | `ward.subject(other.panel(…))` | the ward's style; Other's is lost |
| d4 | `other.panel(ward.subject(…))` | `color:red`; the ward's is lost |
| d5a/d5b | the ward part merges through `forward` | `color:blue;opacity:0.3;transform:translateY(12px)` |
| d6 | the mount wrote opacity .5, translateX and `--wardic-x`; the view's opacity went 0 → 0.3 | `opacity: 0.5; transform: translateX(5px); --wardic-x: 7;` |
| d7 | the same writes; the consumer's color went green → blue | `color: blue; opacity: 0.5; …` |
| d8 | the same writes; the view removes the style attribute | the mount's properties are kept |
| d9 | the mount wrote opacity 0, equal to the view's | the view's 0.3 applies |
| d10 | the mount removes opacity at +100 ms | no opacity until the next patch, then `opacity:0.3` |

- `.style()` is `attr("style")` (`html/Html.ts:1170-1180`).
- **Writes:** a part's attributes overwrite what the consumer set before applying it (`View.ts:1262-1269`). Only token lists merge (`View.ts:199-207`), and `style` isn't one of them.
- **Inline styles a mount writes survive later view patches, and win on the same property** (d6). The view gets a property back only once the mount removes it (d10), or when the mount's value equals the previous view's (d9). The rule is at `html/internal/dom.ts:850-877`, matching the claim at `Html.ts:1144-1147`.
- The `var()` shorthand exception wasn't tested.

## e. A part that returns `undefined`: partly handled

ui-kit Dialog's `portal` returns `undefined` while the dialog is closed.

**Type errors:**
- `neg/types.ts(62,30)` TS2345: `Element<…"div"> | undefined` isn't assignable to `PartTarget<string>`.
- `(68,17)` TS2532 when the `?.` is left out after `subjectMaybe`.
- `(21,30)` TS2339: `.style` doesn't exist on the `ContainerBuilder` an any-element part (`p.part((b) => …)`) gets. Use `attr("style", …)`, or list the tags.
- `(74,64)`: a part that lists its tags refuses `h.span`.

**Run time:**
- **e1 (a guard in the consumer) and e2 (`View.wrapPart` in the ward, taking `undefined`, used with `?.`):** the portal holds the ward's mount and TrackDialog, and the dialog works. The portal's style is `position:fixed;…;color:inherit;opacity:0;transform:translateY(12px)`.
- **eThrow:** the console logs `ERROR … /App/Ward[eThrow]/Dialog[eThrow] failed in view Error: /App/Ward[eThrow]: a part takes an element builder, such as h.button` (`View.ts:1233-1236`). Only the Dialog fails: it renders nothing, the App carries on, and there are no page errors.

## Caveats

- Development build only (`checkLayers` is off in production).
- One run. The mount order comes from the log's sequence, since every start landed in the same millisecond.
