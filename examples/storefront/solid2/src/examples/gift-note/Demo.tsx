import type { JSX } from "@solidjs/web"
import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { createPart, createWard } from "@wardic/solid/hooks"
import { type Accessor, children, createMemo, createSignal, Show } from "solid-js"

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
// And there as the page opens, so with no entrance then (`enter: false`).
const folds = createPart({ pop: true, layout: "position", enter: false })

/**
 * Whether one element is on the page, as motion with no markup. `subject` is an element someone else
 * rendered, and `open` says whether it shows: closed, it fades where it was while what's around it
 * closes up, then is hidden.
 */
export function createFold(subject: Accessor<JSX.Element>, open: Accessor<boolean>) {
  return createWard({ subject, show: open }, fade, folds)
}

/** Folds away the one element it's handed, and brings it back. It renders that element, and none of its own. */
function Fold(props: { readonly open: boolean; readonly children?: JSX.Element }) {
  // Resolved once: reading it is what makes the element.
  const child = children(() => props.children)
  const open = createMemo(() => props.open)
  createFold(child, open)
  return <>{child()}</>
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
