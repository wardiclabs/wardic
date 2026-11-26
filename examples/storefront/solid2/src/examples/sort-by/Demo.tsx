import { Select } from "@kobalte/core/select"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createRune, createPresence, createWard, type HookWard, useAnimateLayout } from "@wardic/solid/hooks"
import { createMemo, createSignal, For, Loading, Show } from "solid-js"
import { products } from "~/lib/store.ts"

// The list grows from the edge it opens from, and shrinks back there as it goes. Kobalte writes that
// edge into a variable, which the list's own style reads.
const grow = createRune({
  initial: { opacity: 0, scale: 0.94 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.94 },
  transition: { type: "tween", duration: 0.16 },
  style: { "transform-origin": "var(--kb-select-content-transform-origin)" },
})

const ORDERS = ["Featured", "Price, low to high", "Price, high to low", "Name"]

/** `pieces` in `order`: they come featured first. */
function sortedBy(pieces: ReadonlyArray<Product>, order: string): ReadonlyArray<Product> {
  if (order === "Price, low to high") return [...pieces].sort((a, b) => a.price - b.price)
  if (order === "Price, high to low") return [...pieces].sort((a, b) => b.price - a.price)
  if (order === "Name") return [...pieces].sort((a, b) => a.name.localeCompare(b.name))
  return pieces
}

/**
 * A shop's order and the select that picks it, as motion and state with no markup.
 *
 * - `order()` is the order, and `sortBy(next)` changes it. A re-sort moves the pieces without resizing
 *   any, and nothing else tells them they've moved: it's declared (`useAnimateLayout`), so each slides
 *   from where it is to its new place.
 * - `open()` is whether the select is open, and `setOpen` is the select's own to call.
 * - `showing()` is whether its list is on the page: while it's open, and until it has shrunk away
 *   (`createPresence`). `list` is the list's ward, and its presence's.
 * - `card()` is a card's ward, made once in each: a layout element, which a re-sort slides.
 *
 * The list is the library's to render. Its ward is spread on it, as on an element: a ward is a `ref`
 * and a `style`, and the library hands both on to the element its part renders.
 */
export function createSort() {
  const [order, setOrder] = createSignal("Featured")
  const [open, setOpen] = createSignal(false)
  const animateLayout = useAnimateLayout()
  const sortBy = (next: string | null) => {
    if (next !== null) animateLayout(() => setOrder(next))
  }
  const list = createWard(grow)
  const showing = createPresence(list, open)
  const card = () => createWard({ layout: true })
  return { order, sortBy, open, setOpen, showing, list, card }
}

export default function SortBy() {
  const pieces = createMemo(() => products())
  const sort = createSort()
  const sorted = createMemo(() => sortedBy(pieces(), sort.order()))

  return (
    <div>
      <div class="sort-head">
        <h2>The shop</h2>
        {/* forceMount: Kobalte keeps its list mounted, and `showing()` decides when it goes, so it
            can shrink away. Kobalte's own presence waits only for CSS animations. */}
        <Select
          options={ORDERS}
          value={sort.order()}
          onChange={sort.sortBy}
          open={sort.open()}
          onOpenChange={sort.setOpen}
          forceMount
          gutter={6}
          itemComponent={(props) => (
            <Select.Item item={props.item} class="select-item">
              <Select.ItemLabel>{props.item.rawValue}</Select.ItemLabel>
              <Select.ItemIndicator>✓</Select.ItemIndicator>
            </Select.Item>
          )}
        >
          <Select.Trigger class="select-trigger" aria-label="Sort by">
            <span class="muted">Sort by</span>
            <Select.Value<string>>{(state) => state.selectedOption()}</Select.Value>
            <Select.Icon>⌄</Select.Icon>
          </Select.Trigger>
          <Select.Portal>
            <Show when={sort.showing()}>
              <Select.Content class="select-list" {...sort.list}>
                <Select.Listbox />
              </Select.Content>
            </Show>
          </Select.Portal>
        </Select>
      </div>
      <Loading fallback={<p class="muted">Loading the shop…</p>}>
        <ul class="shop-items" data-view="grid">
          <For each={sorted()}>
            {(piece) => {
              // Made once for each card, here where the card is.
              const card = sort.card()
              return <Card piece={piece} card={card} />
            }}
          </For>
        </ul>
      </Loading>
    </div>
  )
}

function Card(props: { readonly piece: Product; readonly card: HookWard }) {
  const photo = photoOf(props.piece.id)
  return (
    <li class="shop-item" {...props.card}>
      <div class="photo">
        <img src={photo.small} srcset={srcsetOf(photo)} sizes="(max-width: 640px) 50vw, 240px" width={photo.width} height={photo.height} alt={props.piece.name} />
      </div>
      <span class="name">{props.piece.name}</span>
      <span class="price">{formatPrice(props.piece.price)}</span>
    </li>
  )
}
