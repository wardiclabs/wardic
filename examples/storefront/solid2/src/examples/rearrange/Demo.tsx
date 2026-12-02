import { createRune } from "@wardic/solid/hooks"
import { createEffect, createSignal, For, Show } from "solid-js"
import { wardic } from "~/lib/wardic.ts"

const PIECES = [
  { id: "sofa", name: "Sofa", x: 24, y: 24, width: 120, height: 52 },
  { id: "table", name: "Table", x: 64, y: 112, width: 72, height: 44 },
  { id: "lamp", name: "Lamp", x: 236, y: 32, width: 44, height: 44 },
] as const

type Piece = (typeof PIECES)[number]

/** How long "Slow connection" holds the import back: long enough to try a drag before `drag` arrives. */
const HOLD_MS = 1500

const placeOf = (piece: Piece) => ({ left: `${piece.x}px`, top: `${piece.y}px`, width: `${piece.width}px`, height: `${piece.height}px` })

// A piece's motion, in runes that each do one thing.

// It's dragged, and stays where it's let go.
const dragged = createRune({ drag: true, dragMomentum: false })
// It gives a little at the room's walls, and no further.
const walled = (walls: () => HTMLElement | undefined) => createRune({ dragConstraints: walls, dragElastic: 0.1 })
// In the hand, it's a little bigger.
const lifted = createRune({ whileDrag: { scale: 1.05 } })

/**
 * A room whose pieces stay put until asked, as state.
 *
 * - `wanted()` is whether "Rearrange" was pressed, and `rearrange()` presses it. `slow()` and
 *   `setSlow(on)` are the "Slow connection" switch.
 * - `loadDrag()` loads `drag`, held back under "Slow connection": the room's own load, for a ward maker
 *   of its own (`wardic.with`), whose first ward has the page fetch it. Until it arrives, a drag does
 *   nothing.
 * - `inside` is a piece's rune for the walls it's dragged inside, and `times` its rune that hears the
 *   ward's `ready`, that `drag` is here: the first piece to say so times it.
 * - `arrivedIn()` is how long `drag` took, from the press: absent until it has arrived. `state()` is
 *   where the room is: "still", "loading" or "arrived".
 * - `walls(element)` takes the plan: the pieces are dragged inside it.
 *
 * A ward brings the Features its own config uses, with nothing to name. This room names `drag` itself,
 * as a load of its own, for one reason: so "Slow connection" can hold it back.
 */
export function createRearrange() {
  const [wanted, setWanted] = createSignal(false)
  const [slow, setSlow] = createSignal(false)
  const [arrivedIn, setArrivedIn] = createSignal<number>()
  let plan: HTMLElement | undefined
  let pressedAt = 0
  let held = false

  return {
    wanted,
    slow,
    setSlow: (on: boolean) => void setSlow(on),
    arrivedIn,
    // The room's `drag`. A page that has fetched it once, this one or another, has it at once.
    loadDrag: async () => {
      if (held) await new Promise((resolve) => setTimeout(resolve, HOLD_MS))
      return (await import("~/lib/drag-feature.ts")).drag
    },
    inside: walled(() => plan),
    // A function rune, since it listens to the ward it's part of: ready, a drag moves the piece from now on.
    times: createRune((piece) => {
      createEffect(piece.when("ready"), () => {
        setArrivedIn((known) => known ?? Math.round(performance.now() - pressedAt))
      })
      return {}
    }),
    rearrange: () => {
      pressedAt = performance.now()
      held = slow()
      setWanted(true)
    },
    state: () => {
      if (!wanted()) return "still"
      if (arrivedIn() === undefined) return "loading"
      return "arrived"
    },
    walls: (element: HTMLElement) => {
      plan = element
    },
  }
}

export default function Rearrange() {
  const room = createRearrange()
  // The room's ward maker: the page's, with its `drag` loaded the first time one of its wards is made.
  const lazy = wardic.with(room.loadDrag)

  return (
    <div class="room-demo">
      <div class="lazy-bar">
        <button class="button accent rearrange" disabled={room.wanted()} onClick={room.rearrange}>
          Rearrange
        </button>
        <label class="switch">
          <input type="checkbox" checked={room.slow()} disabled={room.wanted()} onChange={(event) => room.setSlow(event.currentTarget.checked)} />
          <span>Slow connection</span>
        </label>
        <output class="lazy-status" aria-live="polite">
          <Show when={room.wanted()} fallback={<><code>drag</code> isn't loaded: the pieces stay put.</>}>
            <Show when={room.arrivedIn() !== undefined} fallback={<>Loading <code>drag</code>… a drag now does nothing.</>}>
              <code>drag</code> arrived in {room.arrivedIn()} ms.
            </Show>
          </Show>
        </output>
      </div>
      <div class="room-frame">
        <div class="room-plan" ref={room.walls} data-drag={room.state()}>
          {/* Plain markup until they're wanted; then each piece is on a ward, and the first ward made fetches `drag`. */}
          <Show when={room.wanted()} fallback={<For each={PIECES}>{(one) => <div class="room-piece" data-id={one.id} style={placeOf(one)}>{one.name}</div>}</For>}>
            <For each={PIECES}>
              {(one) => {
                const piece = lazy.createWard(dragged, room.inside, lifted, room.times, { style: placeOf(one) })
                return (
                  <div class="room-piece" data-id={one.id} {...piece}>
                    {one.name}
                  </div>
                )
              }}
            </For>
          </Show>
        </div>
      </div>
    </div>
  )
}
