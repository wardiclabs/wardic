import type { JSX } from "@solidjs/web"
import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import { createPart, createWard } from "@wardic/solid/hooks"
import { type Accessor, children, createSignal, Show } from "solid-js"

const pieceOf = (id: string) => {
  const piece = PRODUCTS.find((product) => product.id === id)
  if (piece === undefined) throw new Error(`No product "${id}"`)
  return piece
}

const PIECE = pieceOf("moon-vase")

// A tile lifts under the pointer and gives as it's pressed.
const lift = createPart({
  whileHover: { y: -4 },
  whileTap: { scale: 0.97 },
  transition: { type: "spring", stiffness: 400, damping: 28 },
})

/**
 * One element's lift, as motion with no markup. `subject` is an element someone else rendered: the
 * ward goes on it here, with nothing spread and nothing wrapped round it.
 */
export function createLift(subject: Accessor<JSX.Element>) {
  return createWard({ subject }, lift)
}

/** Lifts the one element it's handed. It renders that element, and none of its own. */
function Lift(props: { readonly children?: JSX.Element }) {
  // Resolved once: reading it is what makes the element.
  const child = children(() => props.children)
  createLift(child)
  return <>{child()}</>
}

export default function LiftedTiles() {
  const [wrapped, setWrapped] = createSignal(false)
  const photo = photoOf(PIECE.id)

  return (
    <div class="tiles">
      {/* A link, a button and a figure: three kinds of element, one lift, and no wrapper on any. */}
      <Lift>
        <a class="tile" href="/entrances/product-grid">
          <strong>The whole shop</strong>
          <span class="muted">Every piece, in one grid</span>
        </a>
      </Lift>
      <Lift>
        <button class="tile" aria-pressed={String(wrapped()) as "true" | "false"} onClick={() => setWrapped(!wrapped())}>
          <strong>Gift wrap</strong>
          <span class="muted">
            <Show when={wrapped()} fallback="Add it to the order">
              Added ✓
            </Show>
          </span>
        </button>
      </Lift>
      <Lift>
        <figure class="tile">
          <img src={photo.small} srcset={srcsetOf(photo)} sizes="200px" width={photo.width} height={photo.height} alt={PIECE.name} />
          <figcaption>
            {PIECE.name} · {formatPrice(PIECE.price)}
          </figcaption>
        </figure>
      </Lift>
    </div>
  )
}
