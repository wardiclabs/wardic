import type { JSX } from "@solidjs/web"
import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { createPart, createWard, createWards } from "@wardic/solid/hooks"
import { type Accessor, children, createMemo, createSignal, For, Show } from "solid-js"

const pieceOf = (id: string) => {
  const piece = PRODUCTS.find((product) => product.id === id)
  if (piece === undefined) throw new Error(`No product "${id}"`)
  return piece
}

const PIECE = pieceOf("moon-vase")

/** What wrapping a piece adds to its order. */
const WRAP = 6

// The note fades in once its card has started to grow, and out quickly as it folds away.
const fade = createPart({
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { type: "tween", duration: 0.2, delay: 0.1 } },
  exit: { opacity: 0, transition: { type: "tween", duration: 0.12 } },
})

// How it sits in a card that resizes around it. Out of the flow as it starts to leave, so the card
// shrinks while it fades (`pop`). Moved with the card, never stretched by it (`layout: "position"`).
const folds = createPart({ pop: true, layout: "position" })

/**
 * Whether one element is on the page, as motion with no markup. `subject` is an element someone else
 * rendered, and `open` says whether it's there: this gives a ward for it while it is, and until it has
 * faded once it isn't. Closed, it's taken off the page, not hidden on it, so each opening is a new
 * ward on it with no place it was before: a layout element kept hidden on the page is measured as an
 * empty box at the page's corner, and travels in from there when it's shown. The one there as the page
 * opens has no entrance.
 */
export function createFold(subject: Accessor<JSX.Element>, open: Accessor<boolean>) {
  // What's on the page: the element while it's open, and nothing once it's closed.
  const there = createMemo(() => open() && subject())
  return createWards({ value: there, initial: false }, (row) => ({ subject: row.item }), fade, folds)
}

/** Folds away the one element it's handed, and brings it back. It renders that element, and none of its own. */
function Fold(props: { readonly open: boolean; readonly children?: JSX.Element }) {
  // Resolved once: reading it is what makes the element.
  const child = children(() => props.children)
  const open = createMemo(() => props.open)
  const rows = createFold(child, open)
  // The element as it is, with nothing around it. In a fragment, so its item is read where it's followed.
  return <For each={rows()}>{(row) => <>{row.item}</>}</For>
}

/**
 * An order's card, as motion and state with no markup: whether its note is `open()`, and the wards of
 * the card's own elements. The card is a layout element, so it grows and shrinks around the note, its
 * corners and shadow kept as it scales; its `lines` and its `button` move with it and keep their shape.
 */
export function createOrderCard() {
  const [open, setOpen] = createSignal(true)
  return {
    open,
    toggle: () => setOpen(!open()),
    card: createWard({ layout: true }),
    lines: createWard({ layout: "position" }),
    button: createWard({ layout: "position" }),
  }
}

export default function GiftNote() {
  const order = createOrderCard()

  return (
    <div class="order-card" {...order.card}>
      <div class="order-lines" {...order.lines}>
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
      <button class="button quiet" {...order.button} aria-expanded={String(order.open()) as "true" | "false"} aria-controls="gift-note" onClick={order.toggle}>
        <Show when={order.open()} fallback="Show the gift note">
          Hide the gift note
        </Show>
      </button>
    </div>
  )
}
