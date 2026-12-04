import { createRune, createWard } from "@wardic/solid/hooks"
import { createSignal } from "solid-js"

// A stiff spring, so the knob snaps across.
const snappy = createRune({ transition: { type: "spring", stiffness: 500, damping: 30 } })

/** A switch: the stylesheet moves its knob across, and `layout` animates the move. */
export default function Switch() {
  const [on, setOn] = createSignal(false)
  // Nothing re-renders in Solid: `layoutDependency` says when to look for a move.
  const movesAcross = createRune({ layout: true, layoutDependency: on })
  const knob = createWard(movesAcross, snappy)
  return (
    <button class="sample-switch" role="switch" aria-checked={on() ? "true" : "false"} aria-label="Lights" onClick={() => setOn(!on())}>
      <span class="sample-knob" {...knob} />
    </button>
  )
}
