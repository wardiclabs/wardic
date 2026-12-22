// Fixtures for the hooks' hydration tests (probe: hooks-first), rendered on the server and hydrated in
// a browser by `./hydrate.ts`. The server loads this module too: what a `ref` writes here it writes on
// whichever side it ran, and a server's stays empty.
import type { JSX } from "@solidjs/web"
import { createEffect, createMemo, createSignal, For } from "solid-js"
import { createGrip, createReorder, createRune, createWard, createWards } from "../src/hooks/index.ts"
import { stateOf } from "./hook-ward-states.ts"

/** A card's names, and its tag's. */
const CARD_NAMES = { rest: { y: 0 }, hover: { y: -2 } }
const TAG_NAMES = { rest: { opacity: 1 }, hover: { opacity: 0.8 } }

/**
 * A ward spread on an element the server rendered, and one that follows it on another: the storefront
 * gallery's card and tag (DW4). As the page hydrates, each is handed its element by its `ref`.
 */
export const HSpread = (): JSX.Element => {
  const card = createWard({ variants: CARD_NAMES, initial: "rest", animate: "rest", whileHover: "hover" })
  const tag = createWard({ follow: card, variants: TAG_NAMES })
  return (
    <a data-k="card" href="#card" {...card}>
      <span data-k="tag" {...tag}>
        tag
      </span>
    </a>
  )
}

/** What each `ref` was handed, on this side. */
export const handed: Array<{ readonly rune: string; readonly subject: HTMLElement; readonly connected: boolean }> = []

const tells = (rune: string) => createRune({ ref: (subject) => void handed.push({ rune, subject, connected: subject.isConnected }) })

/**
 * A ward with a `ref` among its runes, a constant's and a function rune's, before another ward and a
 * plain element: what its `ref`s are run by takes none of Solid's hydration ids, or the two after it
 * would miss the server's.
 */
export const HRef = (): JSX.Element => {
  const fromItsBody = createRune(() => ({ ref: (subject) => void handed.push({ rune: "a function rune's", subject, connected: subject.isConnected }) }))
  const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } }, tells("a constant's"), fromItsBody)
  const after = createWard({ animate: { opacity: 1 } })
  return (
    <section>
      <div data-k="card" {...card}>
        card
      </div>
      <p data-k="after" {...after}>
        after
      </p>
      <span data-k="plain">plain</span>
    </section>
  )
}

/**
 * A ward given its Subject, an element the page's own markup renders with a role of its own, and
 * never spread on it: the server's markup has nothing of the ward's, and what its rune sets is the
 * hooks' to write on the server's element as the page hydrates.
 */
export const HGiven = (): JSX.Element => {
  const page = (
    <article data-k="page" role="note">
      a page
    </article>
  ) as HTMLElement
  createWard({ subject: page }, { props: { role: "main", "data-routed": true } })
  return (
    <section>
      {page}
      <span data-k="plain">plain</span>
    </section>
  )
}

/** How a test shows and hides `HReads`' ward once the page has hydrated: the component's own signal's setter, on this side. */
export const showing: { set: (shown: boolean) => void } = { set: () => undefined }

/** What `HReads`' function rune's effect was told, on this side: a server runs no effect, and tells nothing. */
export const told: Array<string> = []

/**
 * A ward shown as the page opens, with a function rune that reads whether it's shown, mounted and
 * leaving: in its `props`, in a memo and in an effect made in its body. The server's markup says
 * shown; hydrated, the same element says so still, and follows the ward as it leaves.
 */
export const HReads = (): JSX.Element => {
  const [open, setOpen] = createSignal(true)
  showing.set = setOpen
  const marks = createRune((ward) => {
    const leaving = createMemo(() => ward.exiting())
    createEffect(
      () => stateOf(ward.shown(), ward.mounted(), leaving()),
      (now) => void told.push(now),
    )
    return { props: { "data-shown": ward.shown, inert: leaving } }
  })
  const drawer = createWard({ show: open }, { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.2 } }, marks)
  return (
    <section>
      <aside data-k="drawer" {...drawer}>
        drawer
      </aside>
      <span data-k="plain">plain</span>
    </section>
  )
}

/** How a test writes what `HProps`' rune follows, once the page has hydrated: the component's own signal's setter, on this side. */
export const marking: { set: (marked: boolean) => void } = { set: () => undefined }

/**
 * A ward whose runes set attributes, a value's and one that follows a signal, before a ward spread
 * through `with` and a plain element: the server's markup carries the first ward's, and the elements
 * after it still claim the server's.
 */
export const HProps = (): JSX.Element => {
  // False on a server, and as the page hydrates.
  const [marked, setMarked] = createSignal(false)
  marking.set = setMarked
  const modal = createRune({ props: { role: "dialog", "aria-modal": "true", "data-marked": marked } })
  const drawer = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } }, modal)
  const through = createWard({ animate: { opacity: 1 } }, { props: { role: "note" } })
  return (
    <section>
      <aside data-k="drawer" {...drawer}>
        drawer
      </aside>
      <p data-k="through" {...through.with({ style: { color: "red" } })}>
        through
      </p>
      <span data-k="plain">plain</span>
    </section>
  )
}

/** Each new order `HReorder`'s list was handed, joined, on this side: a server hands none. */
export const reordered: Array<string> = []

/**
 * A list on `createReorder` (the Reorder round's RT6), its rows fading in, before a plain element:
 * fixed to the viewport, so a drag reaches it wherever the page puts its host. The server's markup
 * carries the list and its rows; hydrated, the same elements reorder by a drag.
 */
export const HReorder = (): JSX.Element => {
  const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c", "d"])
  const list = createReorder({
    each: order,
    onReorder: (next) => {
      reordered.push(next.join(""))
      setOrder(next)
    },
  })
  // Its rows the app's (probe: behaviour-runes, Q10): `createWards` of each item's behaviour.
  const rows = createWards(order, (row) => list.item(row.item), { initial: { opacity: 0 }, animate: { opacity: 1 } })
  return (
    <section>
      <style>
        {".hx-list{position:fixed;left:40px;top:40px;display:flex;flex-direction:column;gap:10px;margin:0;padding:0;width:200px}" +
          ".hx-row{width:200px;height:50px;box-sizing:border-box;border:1px solid #333;background:#9cf;list-style:none}"}
      </style>
      <ul class="hx-list" data-k="list" {...list}>
        <For each={rows()}>
          {(row) => (
            <li class="hx-row" data-k={row.item} data-value={row.item} {...row}>
              {row.item}
            </li>
          )}
        </For>
      </ul>
      <span data-k="plain">plain</span>
    </section>
  )
}

/** What a gripped list's drags told: each new order, joined (GP7). */
export const gripped: Array<string> = []

/**
 * A list whose rows each have a grip (probe: behaviour-runes, GP7), made in the row's callback before the
 * row's spread is read: the server's markup has the grips and the rows as the client's, and hydrated,
 * a row drags by its grip.
 */
export const HGrip = (): JSX.Element => {
  const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c"])
  const list = createReorder({
    each: order,
    onReorder: (next) => {
      gripped.push(next.join(""))
      setOrder(next)
    },
  })
  const rows = createWards(order, (row) => list.item(row.item))
  return (
    <section>
      <style>
        {".hg-list{position:fixed;left:40px;top:40px;display:flex;flex-direction:column;gap:10px;margin:0;padding:0;width:200px}" +
          ".hg-row{display:flex;width:200px;height:50px;box-sizing:border-box;border:1px solid #333;background:#9cf;list-style:none}" +
          ".hg-grip{width:40px;height:50px;background:gray;border:0;padding:0}"}
      </style>
      <ul class="hg-list" data-k="list" {...list}>
        <For each={rows()}>
          {(row) => {
            const grip = createWard(createGrip(row))
            return (
              <li class="hg-row" data-k={row.item} data-value={row.item} {...row}>
                <button class="hg-grip" data-k={`grip-${row.item}`} data-grip={row.item} {...grip} />
                {row.item}
              </li>
            )
          }}
        </For>
      </ul>
    </section>
  )
}

/** The grip `HGripApi` makes for its API alone, on this side (#1129, GP12). */
export const apiGrips: Array<{ readonly cancel: () => void }> = []

/**
 * A row that drags by its body, and a grip of it made for its API alone, given to no ward (#1129, GP12): the server
 * renders the row as one with no grips, as the client does.
 */
export const HGripApi = (): JSX.Element => {
  const row = createWard({ drag: "x", dragSnapToOrigin: true, transition: { duration: 0.05 } })
  apiGrips.push(createGrip(row))
  return (
    <section>
      <style>{".hga-row{position:fixed;left:200px;top:120px;width:60px;height:60px;background:teal}"}</style>
      <div class="hga-row" data-k="row" {...row} />
    </section>
  )
}
