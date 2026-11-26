// Fixtures for the hooks' hydration tests (probe: hooks-first), rendered on the server and hydrated in
// a browser by `./hydrate.ts`. The server loads this module too: what a `ref` writes here it writes on
// whichever side it ran, and a server's stays empty.
import type { JSX } from "@solidjs/web"
import { createSignal } from "solid-js"
import { createRune, createWard } from "../src/hooks/index.ts"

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
