import { correctParentTransform } from "@wardic/solid"
import { createConfigScope, createRune, createWard } from "@wardic/solid/hooks"
import { createSignal, For } from "solid-js"

const PIECES = [
  { id: "sofa", name: "Sofa", x: 24, y: 24, width: 120, height: 52 },
  { id: "table", name: "Table", x: 64, y: 112, width: 72, height: 44 },
  { id: "lamp", name: "Lamp", x: 236, y: 32, width: 44, height: 44 },
] as const

/**
 * A room piece drags anywhere inside `within`, gives a little at its edges, stays where it's let go,
 * and grows while it's held.
 */
const movesWithin = (within: () => HTMLElement | undefined) =>
  createRune({ drag: true, dragConstraints: within, dragElastic: 0.1, dragMomentum: false, whileDrag: { scale: 1.05 } })

/** Where a piece starts, and its size, in the plan's own pixels. */
const placedAt = (at: (typeof PIECES)[number]) => ({ style: { left: `${at.x}px`, top: `${at.y}px`, width: `${at.width}px`, height: `${at.height}px` } })

export default function ArrangeRoom() {
  // The plan is zoomed with a CSS transform, so the pointer moves in the page's pixels while a
  // piece moves in the plan's: at 140% a piece would run ahead of the pointer, at 60% lag behind.
  const [zoom, setZoom] = createSignal(1)
  let plan!: HTMLDivElement
  // Every piece moves inside the plan.
  const moves = movesWithin(() => plan)
  // `correctParentTransform` turns each pointer point back through the plan's zoom, so a piece stays
  // under the pointer at any zoom, and its constraints are measured in the plan's pixels: a config
  // scope, given to each piece as a rune.
  const inPlan = createConfigScope({ transformPagePoint: correctParentTransform(() => plan) })

  return (
    <div class="room-demo">
      <label class="room-zoom">
        <span>Zoom</span>
        <input type="range" min="0.6" max="1.4" step="0.1" value={zoom()} onInput={(event) => setZoom(Number(event.currentTarget.value))} />
        <output>{Math.round(zoom() * 100)}%</output>
      </label>
      <div class="room-frame">
        <div class="room-plan" ref={plan} style={{ transform: `scale(${zoom()})` }}>
          <For each={PIECES}>
            {(piece) => {
              // One drag a piece, each where it starts, its points read in the plan's pixels.
              const item = createWard(moves, inPlan, placedAt(piece))
              return (
                <div class="room-piece" data-id={piece.id} {...item}>
                  {piece.name}
                </div>
              )
            }}
          </For>
        </div>
      </div>
    </div>
  )
}
