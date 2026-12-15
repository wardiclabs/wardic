import type { JSX } from "@solidjs/web"
import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import { createRune, createWard, type AnyRune } from "@wardic/solid/hooks"
import { children, createSignal, Show, untrack } from "solid-js"
import { wordOf } from "~/lib/words.ts"

const pieceOf = (id: string) => {
  const piece = PRODUCTS.find((product) => product.id === id)
  if (piece === undefined) throw new Error(`No product "${id}"`)
  return piece
}

const PIECE = pieceOf("moon-vase")

// A tile's motion, in runes that each do one thing. The runes given to a ward are joined into one:
// three of these say what happens under the pointer, and a tile there does all three at once.
const SHADOW = "0 18px 32px -14px rgb(40 30 20 / 0.4)"

// Under the pointer, or a keyboard's focus, it rises.
const lifts = createRune({ whileHover: { y: -6 }, whileFocus: { y: -6 } })
// And casts a shadow as it does.
const castsShadow = createRune({ whileHover: { "box-shadow": SHADOW }, whileFocus: { "box-shadow": SHADOW } })
// Pressed, it gives.
const gives = createRune({ whileTap: { scale: 0.97 } })
// A photo leans a little as it's picked up.
const leans = createRune({ whileHover: { rotate: -1.5 } })
// All of it on one spring, soft enough to settle without a snap.
const springy = createRune({ transition: { type: "spring", stiffness: 300, damping: 22 } })

/**
 * Lifts the one element it's handed, with the `runes` that tile adds. It renders that element, and none
 * of its own: the element is someone else's, and its ward, its `subject`, goes on it here, with nothing
 * spread and nothing wrapped round it. Every tile rises, casts its shadow and springs.
 */
function Lift(props: { readonly runes?: ReadonlyArray<AnyRune>; readonly children?: JSX.Element }) {
  // Resolved once: reading it is what makes the element.
  const child = children(() => props.children)
  // A ward's runes are its own from the start: read once.
  const more = untrack(() => props.runes ?? [])
  createWard({ subject: child }, lifts, castsShadow, springy, ...more)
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
      {/* What's pressed gives as well. */}
      <Lift runes={[gives]}>
        <button class="tile" aria-pressed={wordOf(wrapped())} onClick={() => setWrapped(!wrapped())}>
          <strong>Gift wrap</strong>
          <span class="muted">
            <Show when={wrapped()} fallback="Add it to the order">
              Added ✓
            </Show>
          </span>
        </button>
      </Lift>
      {/* And a photo leans as it's picked up. */}
      <Lift runes={[gives, leans]}>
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
