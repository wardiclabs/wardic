import { createDrag } from "@wardic/solid"
import { createRune, createWard } from "@wardic/solid/hooks"
import { Show } from "solid-js"

const growsOnHover = createRune({ whileHover: { scale: 1.04 } })
// Dragged sideways, and back home when it's let go.
const slides = createRune({ drag: "x", dragSnapToOrigin: true, dragElastic: 0.3 })

/** A card's hover and drag, read as state: its ward's own hover, and a sensor's samples of its drag. */
export default function Sensors() {
  const card = createWard(growsOnHover, slides)
  const dragged = createDrag(card)
  return (
    <div class="sample-stack">
      <div class="sample-card" {...card}>
        Drag me
      </div>
      <p class="sample-note">
        <Show when={card.hovering()} fallback="Away">
          Over
        </Show>
        , dragged {Math.round(dragged()?.offset.x ?? 0)}px
      </p>
    </div>
  )
}
