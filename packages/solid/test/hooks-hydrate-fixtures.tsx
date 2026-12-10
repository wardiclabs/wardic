// Fixtures for the hooks' server render and hydration (#1124's PR 4, Q4's step 5), rendered on the server and
// hydrated in a browser by `./appear-hydrate-harness.ts` and `./hydrate.ts`. The server loads this module too:
// a setter a fixture keeps here is the browser's, once it has hydrated.
import { DomLive } from "@wardic/dom"
import { WardicProvider } from "@wardic/solid"
import type { JSX } from "@solidjs/web"
import { createSignal } from "solid-js"
import { createWard } from "../src/hooks/index.ts"

const BOX = { width: "40px", height: "40px" }

/** A slow tween's entrance, long enough for a hydration in the middle of it. */
export const HH1 = (): JSX.Element => {
  const card = createWard({ initial: { opacity: 0, x: 0 }, animate: { opacity: 1, x: 200 }, transition: { type: "tween", duration: 1.2 }, style: BOX })
  return <div data-k="slow" {...card} />
}

/** A ward with no entrance (`enter: false`), and one the server plays none for (`appear: false`), which enters once it hydrates. */
export const HH2 = (): JSX.Element => {
  const still = createWard({ initial: { opacity: 0, x: 0 }, animate: { opacity: 1, x: 100 }, enter: false, style: BOX })
  const late = createWard({ initial: { opacity: 0, x: 0 }, animate: { opacity: 1, x: 100 }, appear: false, transition: { type: "tween", duration: 0.6 }, style: BOX })
  return (
    <section>
      <div data-k="still" {...still} />
      <div data-k="late" {...late} />
    </section>
  )
}

/** How a test shows `HH3`'s ward once the page has hydrated: its own signal's setter, on this side. */
export const opening: { set: (open: boolean) => void } = { set: () => undefined }

/** A `show` ward hidden as the page opens, shown once it has hydrated. */
export const HH3 = (): JSX.Element => {
  const [open, setOpen] = createSignal(false)
  opening.set = setOpen
  const drawer = createWard({ show: open, initial: { opacity: 0, x: -40 }, animate: { opacity: 1, x: 0 }, transition: { type: "tween", duration: 0.4 }, style: BOX })
  return (
    <section>
      <aside data-k="drawer" {...drawer} />
      <span data-k="plain">plain</span>
    </section>
  )
}

/** A ward rising in on a page whose starting look is behind its `noscript` switch (#1111). */
const Rising = (): JSX.Element => {
  const card = createWard({ initial: { opacity: 0, y: 40 }, animate: { opacity: 1, y: 0 }, transition: { type: "tween", duration: 0.3 }, style: BOX })
  return <div data-k="card" {...card} />
}

/** {@link Rising} under a provider with `noscript="css"` and no Appear animations. */
export const HH4 = (): JSX.Element => (
  <WardicProvider env={DomLive} noscript="css" appear={false}>
    <Rising />
  </WardicProvider>
)

/**
 * A leader whose followers come in a little after it, an eighth of a second apart, each on a slow tween of its own:
 * the storefront's banner (/server/before-hydration), long enough for a hydration in the middle of each.
 */
export const HH5 = (): JSX.Element => {
  const banner = createWard({ variants: { hidden: {}, shown: { followers: { stagger: 0.12, delay: 0.1 } } }, initial: "hidden", animate: "shown" })
  const photo = createWard({ follow: banner }, { variants: { hidden: { opacity: 0, x: 0 }, shown: { opacity: 1, x: 200, transition: { type: "tween", duration: 1.6 } } }, style: BOX })
  const line = createWard({ follow: banner }, { variants: { hidden: { opacity: 0, x: 0 }, shown: { opacity: 1, x: 200, transition: { type: "tween", duration: 1.6 } } }, style: BOX })
  return (
    <section {...banner}>
      <div data-k="photo" {...photo} />
      <div data-k="line" {...line} />
    </section>
  )
}
