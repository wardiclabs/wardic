import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createReorder, createRune, createWards } from "@wardic/solid/hooks"
import { createSignal, For } from "solid-js"

const PIECES = PRODUCTS.slice(0, 4)

// A piece picked up comes off the list a little, onto the deeper of the theme's shadows.
const lifts = createRune({ whileDrag: { scale: 1.03, "box-shadow": "var(--shadow-m)" } })
// On a quick spring: a row picked up shouldn't lag the hand.
const springy = createRune({ transition: { type: "spring", stiffness: 520, damping: 34 } })

/**
 * A shortlist in the order its visitor wants, as state: `order()` is its pieces in their order, and
 * `list` the list's group, spread on the list's element, with `list.item(piece)` the group's rune for
 * each: dragged up and down, or moved with the keys.
 */
export function createShortlist(pieces: ReadonlyArray<Product>) {
  const [order, setOrder] = createSignal(pieces)
  const list = createReorder({ each: order, onReorder: setOrder })
  return { order, list }
}

export default function Shortlist() {
  const shortlist = createShortlist(PIECES)
  // A ward for each piece, in its order: the list's rune for it, and the looks every piece shares.
  const rows = createWards(shortlist.order, (row) => shortlist.list.item(row.item), lifts, springy)

  return (
    <ol class="shortlist" {...shortlist.list}>
      <For each={rows()}>
        {(row) => (
          <li class="shortlist-row" data-id={row.item.id} {...row}>
            {/* A row's place among the rows, as it is now. */}
            <span class="rank">{row.index() + 1}</span>
            <img src={photoOf(row.item.id).thumb} width="44" height="44" alt="" draggable="false" />
            <span class="name">{row.item.name}</span>
            <span class="price">{formatPrice(row.item.price)}</span>
          </li>
        )}
      </For>
    </ol>
  )
}
