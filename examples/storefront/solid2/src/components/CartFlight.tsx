/**
 * The cart's fly-in (#526): a piece moved to the cart from Saved for later flies here. A ward brings the
 * Features its own config uses, each loaded the first time a ward on the page asks for it: the twin's
 * `layoutId` asks for `layout`, which the page whose rows lay out has loaded already. So the shell
 * imports none, no page hands one over, and a page that never flies a photo never loads the projection
 * engine.
 */
import { arc } from "@wardic/solid"
import { createRune, createWards, type Row } from "@wardic/solid/hooks"
import { createEffect, For } from "solid-js"
import { type Arrival, arrivalTwin, useArrivals } from "~/lib/arrivals.tsx"

// The flight into the cart bows along an arc (#438), one value for every flight, as its side is kept.
const TOSS = arc()

// An arrival's motion, in runes that each do one thing.

// Tossed in: its flight from the row it left, along the arc.
const tossed = createRune({ transition: { layout: { type: "tween", duration: 0.6, ease: [0.45, 0, 0.55, 1], path: TOSS } } })
// Landed, it shrinks away into the icon.
const shrinks = createRune({ exit: { scale: 0.3, opacity: 0, transition: { type: "tween", duration: 0.25 } } })

/**
 * A flight's landing lets it go, `landed` told its piece's id: a function rune, since it listens to the
 * ward it's part of. One a row.
 */
const landsFor = (row: Row<Arrival>, landed: (id: string) => void) => {
  // Its piece's id, read here, in the row's own function, which the list calls untracked: a row's key
  // never changes, and read as its landing is told, Solid would report it.
  const id = row.item.id
  return createRune((flight) => {
    createEffect(flight.when("layoutComplete"), () => landed(id))
    return {}
  })
}

/**
 * The fly-in: the pieces on their way, in the cart button. A ward for each, kept until it has shrunk
 * away, made of four runes: `arrivalTwin`, the page's own (it's its row photo's twin, so Wardic flies it
 * here from that row), `tossed` and `shrinks`, above, and its landing's.
 */
export function CartFlight() {
  const { arrivals, landed } = useArrivals()
  const arriving = createWards({ each: arrivals, key: (piece) => piece.id }, (row) => arrivalTwin(() => row.item.id), tossed, shrinks, (row) => landsFor(row, landed))
  return <For each={arriving()}>{(piece) => <img class="cart-arrival" src={piece.item.src} alt="" {...piece} />}</For>
}
