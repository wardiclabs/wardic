import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import { CATEGORIES, type Product } from "@wardic/example-storefront-shared/server"
import { createPart, createWard, createWards } from "@wardic/solid/hooks"
import { type Accessor, createMemo, createSignal, For, Loading } from "solid-js"
import { products } from "~/lib/store.ts"

const FILTERS = ["All", ...CATEGORIES] as const
type Filter = (typeof FILTERS)[number]
type View = "grid" | "list"

// A product a filter brings in grows into place; one it takes out shrinks and fades where it was.
const growIn = createPart({
  initial: { opacity: 0, scale: 0.9 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.9 },
})

/**
 * A shop's shelf of products, as motion with no markup: `rows()` is a ward for each product shown, one
 * a filter takes out kept until it has gone. Each is a layout element, popped out of the flow as it
 * leaves (`pop`), so the ones after it slide into its space. The products already there
 * when the page opens don't grow in (`initial: false`). `inside()` is the wards of what a card holds,
 * made once in each card: its photo resizes with the view, and its words only travel.
 */
export function createShelf(shown: Accessor<ReadonlyArray<Product>>) {
  const rows = createWards({ each: shown, key: (product) => product.id, initial: false }, growIn, { layout: true, pop: true })
  const inside = () => ({
    // The photo changes size between the views: plain layout, its corners kept round as it scales.
    photo: createWard({ layout: true }),
    // Text only travels: `layout: "position"` moves it to its new place without stretching it.
    name: createWard({ layout: "position" }),
    price: createWard({ layout: "position" }),
    tagline: createWard({ layout: "position" }),
  })
  return { rows, inside }
}

export default function Browse() {
  const all = createMemo(() => products())
  const [filter, setFilter] = createSignal<Filter>("All")
  const [view, setView] = createSignal<View>("grid")
  const shown = createMemo(() => all().filter((product) => filter() === "All" || product.category === filter()))
  const shelf = createShelf(shown)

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
          <For each={shelf.rows()}>{(row) => <Item row={row} shelf={shelf} />}</For>
        </ul>
      </Loading>
    </div>
  )
}

type Shelf = ReturnType<typeof createShelf>

function Item(props: { readonly row: ReturnType<Shelf["rows"]>[number]; readonly shelf: Shelf }) {
  const row = props.row
  const inside = props.shelf.inside()
  const photo = () => photoOf(row.item.id)
  return (
    <li class="shop-item" {...row}>
      <div class="photo" {...inside.photo}>
        <img src={photo().small} srcset={srcsetOf(photo())} sizes="(max-width: 640px) 50vw, 240px" width={photo().width} height={photo().height} alt={row.item.name} />
      </div>
      <span class="name" {...inside.name}>
        {row.item.name}
      </span>
      <span class="price" {...inside.price}>
        {formatPrice(row.item.price)}
      </span>
      <span class="tagline" {...inside.tagline}>
        {row.item.tagline}
      </span>
    </li>
  )
}
