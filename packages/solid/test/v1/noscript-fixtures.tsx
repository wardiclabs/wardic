// Fixtures for `noscript: "css"`'s hydration test on Solid 1 (#1111): rendered on the server (Node) by the
// v1-hydrate project's commands, and hydrated in Chromium. Not a test file itself.
import { DomLive } from "@wardic/dom"
import { wardic, WardicProvider } from "@wardic/solid/v1"
import type { JSX } from "solid-js"

/** A card rising in at full opacity, on a page with `noscript="css"`. */
export const NFade = (): JSX.Element => (
  <WardicProvider env={DomLive} noscript="css" appear={false}>
    <wardic.div data-k="card" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "tween", duration: 0.3 }} />
  </WardicProvider>
)

/** A list's items fading in as Appear animations, staggered by 0.8 s, on a page with `noscript="css"`. */
export const NAppear = (): JSX.Element => {
  const variants = { hidden: { opacity: 0 }, shown: { opacity: 1 } }
  return (
    <WardicProvider env={DomLive} noscript="css">
      <wardic.ul initial="hidden" animate="shown" variants={{ hidden: {}, shown: {} }} transition={{ type: "tween", duration: 0.3, staggerChildren: 0.8 }}>
        <wardic.li data-k="first" variants={variants} />
        <wardic.li data-k="late" variants={variants} />
      </wardic.ul>
    </WardicProvider>
  )
}
