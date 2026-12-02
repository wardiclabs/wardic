import type { JSX } from "@solidjs/web"
import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { createRune, createWard, createWards } from "@wardic/solid/hooks"
import { children, createMemo, createSignal, For, Show } from "solid-js"
import { wordOf } from "~/lib/words.ts"

const pieceOf = (id: string) => {
  const piece = PRODUCTS.find((product) => product.id === id)
  if (piece === undefined) throw new Error(`No product "${id}"`)
  return piece
}

const PIECE = pieceOf("moon-vase")

/** What wrapping a piece adds to its order. */
const WRAP = 6

// The note fades in once its card has started to grow, and out quickly as it folds away.
const fades = createRune({
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { type: "tween", duration: 0.2, delay: 0.1 } },
  exit: { opacity: 0, transition: { type: "tween", duration: 0.12 } },
})

// How it sits in a card that resizes around it. Out of the flow as it starts to leave, so the card
// shrinks while it fades (`pop`). Moved with the card, never stretched by it (`layout: "position"`).
const folds = createRune({ pop: true, layout: "position" })

// The card is a layout element, so it grows and shrinks around the note, its corners and shadow kept as
// it scales; its lines and its button move with it and keep their shape.
const resizes = createRune({ layout: true })
const travels = createRune({ layout: "position" })

/**
 * Folds away the one element it's handed, and brings it back. It renders that element, and none of its
 * own: a ward for it while it's open, and until it has faded once it isn't. Closed, it's taken off the
 * page, not hidden on it, so each opening is a new ward on it with no place it was before: a layout
 * element kept hidden on the page is measured as an empty box at the page's corner, and travels in from
 * there when it's shown. The one there as the page opens has no entrance.
 */
function Fold(props: { readonly open: boolean; readonly children?: JSX.Element }) {
  // Resolved once: reading it is what makes the element.
  const child = children(() => props.children)
  // What's on the page: the element while it's open, and nothing once it's closed.
  const there = createMemo(() => props.open && child())
  const rows = createWards({ value: there, initial: false }, (row) => ({ subject: row.item }), fades, folds)
  // The element as it is, with nothing around it. In a fragment, so its item is read where it's followed.
  return <For each={rows()}>{(row) => <>{row.item}</>}</For>
}

/** An order's card, as state: whether its note is `open()`, and `toggle()` to fold it away or bring it back. */
export function createOrderCard() {
  const [open, setOpen] = createSignal(true)
  return { open, toggle: () => setOpen(!open()) }
}

export default function GiftNote() {
  const order = createOrderCard()
  const card = createWard(resizes)
  const lines = createWard(travels)
  const button = createWard(travels)

  return (
    <div class="order-card" {...card}>
      <div class="order-lines" {...lines}>
        <div class="order-line">
          <span class="name">{PIECE.name}</span>
          <span class="price">{formatPrice(PIECE.price)}</span>
        </div>
        <div class="order-line">
          <span>Gift wrap</span>
          <span class="price">{formatPrice(WRAP)}</span>
        </div>
      </div>
      {/* The note is the page's own element. `Fold` moves it, and the card's wards make room. */}
      <Fold open={order.open()}>
        <blockquote class="gift-note" id="gift-note">
          Happy housewarming. May it never hold anything but flowers.
        </blockquote>
      </Fold>
      <button class="button quiet" {...button} aria-expanded={wordOf(order.open())} aria-controls="gift-note" onClick={order.toggle}>
        <Show when={order.open()} fallback="Show the gift note">
          Hide the gift note
        </Show>
      </button>
    </div>
  )
}
