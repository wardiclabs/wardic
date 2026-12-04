import { createRune, createWard } from "@wardic/solid/hooks"
import { createSignal } from "solid-js"

// Three ways to make the same trip.
const springy = createRune({ transition: { type: "spring", stiffness: 300, damping: 14 } })
const eased = createRune({ transition: { duration: 0.6, ease: "easeInOut" } })
const overshoots = createRune({ transition: { duration: 0.8, times: [0, 0.6, 1] } })

/** One toggle, three ways to get there: a spring, a tween, and keyframes. */
export default function Transitions() {
  const [moved, setMoved] = createSignal(false)
  // The trip: across, and back.
  const moves = createRune({ animate: () => ({ x: moved() ? 160 : 0 }) })
  // The same trip through keyframes, past the end and back each way, starting at its last stop.
  const movesThrough = createRune({ initial: false, animate: () => ({ x: moved() ? [0, 200, 160] : [160, -40, 0] }) })
  const spring = createWard(moves, springy)
  const tween = createWard(moves, eased)
  const keyframes = createWard(movesThrough, overshoots)
  return (
    <div class="sample-stack">
      <button class="sample-button" onClick={() => setMoved(!moved())}>
        Move
      </button>
      <div class="sample-box" {...spring}>
        spring
      </div>
      <div class="sample-box" {...tween}>
        tween
      </div>
      <div class="sample-box" {...keyframes}>
        keyframes
      </div>
    </div>
  )
}
