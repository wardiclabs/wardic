// Fixtures for `noscript: "css"`'s browser tests on Solid 2 (#1111): each export is rendered on the server
// (Node) by the hydrate project's commands, and shown in Chromium with no script, with scripts and no
// hydration, or hydrated. Each element to watch carries `data-k`. Not a test file itself.
import { DomLive } from "@wardic/dom"
import { createBatch, wardic, WardicProvider } from "@wardic/solid"
import type { JSX } from "@solidjs/web"

/** A page with `noscript="css"`, its Appear animations on or off. */
const page = (children: () => JSX.Element, appear = false): JSX.Element => (
  <WardicProvider env={DomLive} noscript="css" appear={appear}>
    {children()}
  </WardicProvider>
)

/** A card rising in at full opacity, its CSS at half: `card` a plain class, `layered` a Tailwind-like layer's. */
export const NFade = (): JSX.Element =>
  page(() => (
    <>
      <wardic.div data-k="card" class="card" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "tween", duration: 0.3 }} />
      <wardic.div data-k="layered" class="layered" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "tween", duration: 0.3 }} />
    </>
  ))

/** A switch: its checkbox, and its thumb at rest, which the app's CSS moves while the box is checked. */
export const NSwitch = (): JSX.Element =>
  page(() => (
    <label>
      <input data-k="box" class="peer" type="checkbox" />
      <wardic.span data-k="thumb" class="thumb" initial={false} animate={{ x: 0 }} />
    </label>
  ))

/**
 * A list's items fading in as Appear animations, staggered by 0.8 s, their CSS at half opacity: the second
 * waits out its stagger's delay, its element's own `animation-delay`, which the rule fills forwards only.
 */
export const NAppear = (): JSX.Element => {
  const variants = { hidden: { opacity: 0 }, shown: { opacity: 1 } }
  return page(
    () => (
      <wardic.ul initial="hidden" animate="shown" variants={{ hidden: {}, shown: {} }} transition={{ type: "tween", duration: 0.3, staggerChildren: 0.8 }}>
        <wardic.li data-k="first" class="card" variants={variants} />
        <wardic.li data-k="late" class="card" variants={variants} />
      </wardic.ul>
    ),
    true,
  )
}

/** A Batch's member rising in, its CSS at half opacity: what the Batch draws, from its arrival on. */
export const NBatch = (): JSX.Element =>
  page(() => {
    const grid = createBatch({ count: 1, initial: { opacity: 0, x: 20 }, animate: () => ({ opacity: 1, x: 0 }), transition: { type: "tween", duration: 0.3 } })
    return <div data-k="member" class="card" {...grid.at(0)} />
  })
