import { createAnimationFrame, createReducedMotionConfig, createScroll, createSpring, createTransform, createVelocity } from "@wardic/solid"
import { createSignal, For, onSettled } from "solid-js"
import { createRune, createWard } from "@wardic/solid/hooks"

const NEWS = ["Free delivery on orders over $60", "The Lagoon glaze is back, in small batches", "Every piece wrapped by hand", "The studio is open on Saturdays", "Free returns within 30 days"]

/** Its own pace, in pixels a second. */
const PACE = 50

/**
 * A leaning ticker, as state: a bar that leans into the page's scroll, and a track that runs at `pace`
 * pixels a second, faster with the scroll and backwards as it scrolls up. `leans` is the bar's rune and
 * `runs` the track's. The track holds its content twice, and wraps at one copy's width: give the first
 * copy to `measure`.
 */
export function createLeaningBar(options: { readonly pace?: number } = {}) {
  const pace = options.pace ?? PACE
  let copy: HTMLElement | undefined
  const { scrollY } = createScroll()
  // How fast the page scrolls, through a spring: a flick eases off rather than stopping dead.
  const velocity = createSpring(createVelocity(scrollY), { stiffness: 400, damping: 50 })
  // The bar leans into the scroll, and runs up to five times its pace.
  const skewX = createTransform(velocity, [-2000, 0, 2000], [12, 0, -12])
  const boost = createTransform(velocity, [-2000, 0, 2000], [-4, 0, 4])
  const reduced = createReducedMotionConfig()
  // Under reduced motion the bar stands straight.
  const lean = () => {
    if (reduced()) return 0
    return skewX
  }

  // The track holds the news twice, so it runs on without a seam: its x wraps at one copy's width.
  const [x, setX] = createSignal(0)
  let width = 1
  onSettled(() => {
    const measured = copy
    if (measured === undefined) return
    const observer = new ResizeObserver(() => (width = Math.max(1, measured.offsetWidth)))
    observer.observe(measured)
    return () => observer.disconnect()
  })
  let direction = -1
  createAnimationFrame((_, delta) => {
    if (reduced()) return
    const factor = boost()
    // Scrolling down runs it on, scrolling up turns it round, and it keeps the way it last went.
    if (factor > 0) direction = -1
    if (factor < 0) direction = 1
    const next = x() + direction * pace * (delta / 1000) * (1 + Math.abs(factor))
    setX(((next % width) - width) % width)
  })
  return {
    /** The bar leans by the scroll's speed. */
    leans: createRune({ style: () => ({ skewX: lean() }) }),
    /** The track runs by its own count of the frames. */
    runs: createRune({ style: { x } }),
    /** The first copy of the track's content: the width the track wraps at. */
    measure: (el: HTMLElement) => {
      copy = el
    },
  }
}

/** The news, once: the track holds it twice. */
function News() {
  return <For each={NEWS}>{(item) => <span class="leaning-item">{item}</span>}</For>
}

/** The studio's news running across the page: scroll, and it leans with you and runs faster, backwards as you scroll up. */
export default function LeaningBar() {
  const ticker = createLeaningBar()
  const bar = createWard(ticker.leans)
  const track = createWard(ticker.runs)

  return (
    <div class="leaning">
      <div class="leaning-bar" {...bar}>
        <div class="leaning-track" {...track}>
          <div class="leaning-copy" ref={ticker.measure}>
            <News />
          </div>
          <div class="leaning-copy" aria-hidden="true">
            <News />
          </div>
        </div>
      </div>
      <p class="muted leaning-hint">Scroll the page, slowly or in a flick, either way.</p>
    </div>
  )
}
