import { createRune, createWard } from "@wardic/solid/hooks"

// Grows while it's dragged.
const liftsWhileDragged = createRune({ whileDrag: { scale: 1.15 } })
// Dragged sideways, and back home when it's let go.
const slidesHome = createRune({ drag: "x", dragSnapToOrigin: true })

/** A ball held inside its arena, and one that drags across and springs back. */
export default function Drag() {
  let arena!: HTMLDivElement
  // Dragged anywhere inside the arena, and a little past its edges.
  const heldIn = createRune({ drag: true, dragConstraints: () => arena, dragElastic: 0.2 })
  const ball = createWard(heldIn, liftsWhileDragged)
  const slider = createWard(slidesHome, liftsWhileDragged)
  return (
    <div class="sample-arena" ref={arena}>
      <div class="sample-ball" {...ball} />
      <div class="sample-ball sample-ball-alt" {...slider} />
    </div>
  )
}
