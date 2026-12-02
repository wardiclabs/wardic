import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createReorder, createRune, createWards } from "@wardic/solid/hooks"
import { createMemo, createSignal, For } from "solid-js"

const PIECES = PRODUCTS.slice(4, 7)

// A piece picked up comes forward a little, onto the deeper of the theme's shadows.
const lifts = createRune({ whileDrag: { scale: 1.04, "box-shadow": "var(--shadow-m)" } })
const springy = createRune({ transition: { type: "spring", stiffness: 480, damping: 34 } })

/**
 * Pieces compared side by side, in the order their visitor wants, as state: `order()` is the pieces in
 * their order, and `list` the row's group, with `list.item(piece)` the group's rune for each. `axis:
 * "x"`: they're dragged along the row, and the keyboard's left and right arrows move them.
 */
export function createSideBySide(pieces: ReadonlyArray<Product>) {
  const [order, setOrder] = createSignal(pieces)
  const list = createReorder({ each: order, onReorder: setOrder, axis: "x" })
  return { order, list }
}

export default function SideBySide() {
  const compared = createSideBySide(PIECES)
  // A ward for each piece: the list's rune for it, and the looks every piece shares.
  const rows = createWards(compared.order, (row) => compared.list.item(row.item), lifts, springy)

  return (
    <ul class="side-by-side" {...compared.list}>
      <For each={rows()}>
        {(row) => {
          // A row's item follows its key: read where it's followed.
          const photo = createMemo(() => photoOf(row.item.id))
          return (
            <li class="side-card" data-id={row.item.id} {...row}>
              <img src={photo().small} srcset={srcsetOf(photo())} sizes="200px" width={photo().width} height={photo().height} alt="" draggable="false" />
              <span class="name">{row.item.name}</span>
              <span class="price">{formatPrice(row.item.price)}</span>
              <span class="muted">{row.item.details[0]}</span>
            </li>
          )
        }}
      </For>
    </ul>
  )
}
