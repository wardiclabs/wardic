// Fixtures for the hooks' hydration tests (probe: hooks-first), rendered on the server and hydrated in
// a browser by `./hydrate.ts`. The server loads this module too: what a `ref` writes here it writes on
// whichever side it ran, and a server's stays empty.
import type { JSX } from "@solidjs/web"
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
