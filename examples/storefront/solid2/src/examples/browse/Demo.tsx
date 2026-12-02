import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import { CATEGORIES, type Product } from "@wardic/example-storefront-shared/server"
import { createRune, createWard, createWards, type RowWard } from "@wardic/solid/hooks"
import { createMemo, createSignal, For, Loading } from "solid-js"
import { products } from "~/lib/store.ts"

const FILTERS = ["All", ...CATEGORIES] as const
type Filter = (typeof FILTERS)[number]
type View = "grid" | "list"

// A product a filter brings in grows into place; one it takes out shrinks and fades where it was.
const growIn = createRune({
  initial: { opacity: 0, scale: 0.9 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.9 },
})

// A row is a layout element, popped out of the flow as it leaves, so the ones after it slide into its space.
const stepsAside = createRune({ layout: true, pop: true })

// The photo changes size between the views: plain layout, its corners kept round as it scales.
const resizes = createRune({ layout: true })

// Text only travels: `layout: "position"` moves it to its new place without stretching it.
const travels = createRune({ layout: "position" })

export default function Browse() {
  const all = createMemo(() => products())
  const [filter, setFilter] = createSignal<Filter>("All")
  const [view, setView] = createSignal<View>("grid")
  const shown = createMemo(() => all().filter((product) => filter() === "All" || product.category === filter()))
  // A ward for each product shown, one a filter takes out kept until it has gone. The products already
  // there when the page opens don't grow in (`initial: false`).
  const rows = createWards({ each: shown, key: (product) => product.id, initial: false }, growIn, stepsAside)

  return (
    <div class="shop">
      <div class="shop-toolbar">
        <div class="chips" role="group" aria-label="Category">
          <For each={FILTERS}>
            {(name) => (
              <button class="chip" aria-pressed={String(filter() === name) as "true" | "false"} onClick={() => setFilter(name)}>
                {name}
              </button>
            )}
          </For>
        </div>
        {/* Switching the view changes every card's size: each one sees it, and animates from where it was. */}
        <div class="segmented" role="group" aria-label="View">
          <button aria-pressed={String(view() === "grid") as "true" | "false"} onClick={() => setView("grid")}>
            Grid
          </button>
          <button aria-pressed={String(view() === "list") as "true" | "false"} onClick={() => setView("list")}>
            List
          </button>
        </div>
      </div>
      <Loading fallback={<p class="muted">Loading the shop…</p>}>
        <ul class="shop-items" data-view={view()}>
          <For each={rows()}>{(row) => <Item row={row} />}</For>
        </ul>
      </Loading>
    </div>
  )
}

/** A card: its row's ward, and the wards of what it holds, made here where it's rendered. */
function Item(props: { readonly row: RowWard<Product> }) {
  const row = props.row
  const photo = createWard(resizes)
  const name = createWard(travels)
  const price = createWard(travels)
  const tagline = createWard(travels)
  // The row's piece is the store's, so its image is read where it's followed, once for its four reads.
  const image = createMemo(() => photoOf(row.item.id))
  return (
    <li class="shop-item" {...row}>
      <div class="photo" {...photo}>
        <img src={image().small} srcset={srcsetOf(image())} sizes="(max-width: 640px) 50vw, 240px" width={image().width} height={image().height} alt={row.item.name} />
      </div>
      <span class="name" {...name}>
        {row.item.name}
      </span>
      <span class="price" {...price}>
        {formatPrice(row.item.price)}
      </span>
      <span class="tagline" {...tagline}>
        {row.item.tagline}
      </span>
    </li>
  )
}
