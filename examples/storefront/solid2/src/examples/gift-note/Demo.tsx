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

// The note folds away upward, and comes back the way it went. It's there as the page opens, so it
// has no entrance then (`enter: false`).
const fold = createPart({
  initial: { opacity: 0, y: -6 },
  animate: { opacity: 1, y: 0 },
  enter: false,
  transition: { type: "tween", duration: 0.2 },
})

/**
 * Whether one element is on the page, as motion with no markup. `subject` is an element someone else
 * rendered, and `open` says whether it shows: closed, it leaves the way it came, then is hidden.
 */
export function createFold(subject: Accessor<JSX.Element>, open: Accessor<boolean>) {
  return createWard({ subject, show: open }, fold)
}

/** Folds away the one element it's handed, and brings it back. It renders that element, and none of its own. */
function Fold(props: { readonly open: boolean; readonly children?: JSX.Element }) {
  // Resolved once: reading it is what makes the element.
  const child = children(() => props.children)
  const open = createMemo(() => props.open)
  createFold(child, open)
  return <>{child()}</>
}

export default function GiftNote() {
  const [open, setOpen] = createSignal(true)

  return (
    <div class="order-card">
      <div class="order-line">
        <span class="name">{PIECE.name}</span>
        <span class="price">{formatPrice(PIECE.price)}</span>
      </div>
      <div class="order-line">
        <span>Gift wrap</span>
        <span class="price">{formatPrice(WRAP)}</span>
      </div>
      <Fold open={open()}>
        <blockquote class="gift-note" id="gift-note">
          Happy housewarming. May it never hold anything but flowers.
        </blockquote>
      </Fold>
      <button class="button quiet" aria-expanded={String(open()) as "true" | "false"} aria-controls="gift-note" onClick={() => setOpen(!open())}>
        <Show when={open()} fallback="Show the gift note">
          Hide the gift note
        </Show>
      </button>
    </div>
  )
}
