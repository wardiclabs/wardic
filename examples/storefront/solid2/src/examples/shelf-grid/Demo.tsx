import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createReorder, createRune, createWards } from "@wardic/solid/hooks"
import { createMemo, createSignal, For } from "solid-js"

const PIECES = PRODUCTS.slice(0, 8)

// A piece picked up comes forward off the shelf, onto the deepest of the theme's shadows.
const lift = createRune({ whileDrag: { scale: 1.06, "box-shadow": "var(--shadow-l)" } })
const springy = createRune({ transition: { type: "spring", stiffness: 460, damping: 34 } })

/**
 * A shelf arranged by its visitor, as motion and state with no markup. `list` is the grid's group,
 * and `rows()` is a ward for each piece, the list's behaviour for it. `axis: "xy"`: a piece is dragged
 * any way across the grid, the others making room as it passes, and all four arrow keys move it.
 */
export function createShelf(pieces: ReadonlyArray<Product>) {
  const [order, setOrder] = createSignal(pieces)
  const list = createReorder({ each: order, onReorder: setOrder, axis: "xy" })
  const rows = createWards(order, (row) => list.item(row.item), lift, springy)
  return { list, rows }
}

export default function ShelfGrid() {
  const shelf = createShelf(PIECES)

  return (
    <ul class="shelf-grid" {...shelf.list}>
      <For each={shelf.rows()}>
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
