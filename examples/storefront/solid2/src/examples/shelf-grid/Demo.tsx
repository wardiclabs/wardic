import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createReorder, createRune, createWards } from "@wardic/solid/hooks"
import { createMemo, createSignal, For } from "solid-js"

const PIECES = PRODUCTS.slice(0, 8)

// A piece picked up comes forward off the shelf, onto the deepest of the theme's shadows.
const lifts = createRune({ whileDrag: { scale: 1.06, "box-shadow": "var(--shadow-l)" } })
const springy = createRune({ transition: { type: "spring", stiffness: 460, damping: 34 } })

/**
 * A shelf arranged by its visitor, as state: `order()` is its pieces in the order they're in, and `list`
 * the grid's group, which reorders them, with `list.item(piece)` the group's rune for each. `axis: "xy"`:
 * a piece is dragged any way across the grid, the others making room as it passes, and all four arrow
 * keys move it.
 */
export function createShelf(pieces: ReadonlyArray<Product>) {
  const [order, setOrder] = createSignal(pieces)
  const list = createReorder({ each: order, onReorder: setOrder, axis: "xy" })
  return { order, list }
}

export default function ShelfGrid() {
  const shelf = createShelf(PIECES)
  // A ward for each piece: the list's rune for it, and the looks every piece shares.
  const rows = createWards(shelf.order, (row) => shelf.list.item(row.item), lifts, springy)

  return (
    <ul class="shelf-grid" {...shelf.list}>
      <For each={rows()}>
        {(row) => {
          // A row's item follows its key: read where it's followed.
          const photo = createMemo(() => photoOf(row.item.id))
          return (
            <li class="shelf-tile" data-id={row.item.id} {...row}>
              <img src={photo().small} srcset={srcsetOf(photo())} sizes="160px" width={photo().width} height={photo().height} alt="" draggable="false" />
              <span class="name">{row.item.name}</span>
            </li>
          )
        }}
      </For>
    </ul>
  )
}
