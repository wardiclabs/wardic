import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createRune, createWard, type HookWard } from "@wardic/solid/hooks"
import { createMemo, For, Loading } from "solid-js"
import { wordOf } from "~/lib/words.ts"
import { products } from "~/lib/store.ts"

// The grid names a state for its cards, and they follow it in, one after another.
const reveals = createRune({
  variants: { hidden: {}, shown: { followers: { stagger: 0.06, delay: 0.1 } } },
  initial: "hidden",
  animate: "shown",
})

// A card rises in by the grid's names.
const risesIn = createRune({
  variants: {
    hidden: { opacity: 0, y: 24 },
    shown: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 240, damping: 24 } },
  },
})

// Under the pointer the card lifts.
const lifts = createRune({ whileHover: { y: -4, transition: { type: "spring", stiffness: 400, damping: 28 } } })

/** The photo's scale, by whether its card is under the pointer. */
const ZOOM: Record<"true" | "false", { readonly scale: number }> = { true: { scale: 1.05 }, false: { scale: 1 } }

function Card(props: { readonly product: Product; readonly grid: HookWard }) {
  const image = photoOf(props.product.id)
  // The card follows the grid in and lifts under the pointer; its photo eases in with the card's own
  // hover, read as state from the card's ward.
  const card = createWard({ follow: props.grid }, risesIn, lifts)
  const photo = createWard({ animate: () => ZOOM[wordOf(card.hovering())] })
  return (
    <li class="product-card" {...card}>
      <div class="photo">
        <img {...photo} src={image.small} srcset={srcsetOf(image)} sizes="(max-width: 640px) 50vw, 240px" width={image.width} height={image.height} alt={props.product.name} />
      </div>
      <div class="line">
        <span class="name">{props.product.name}</span>
        <span class="price">{formatPrice(props.product.price)}</span>
      </div>
      <p class="tagline">{props.product.tagline}</p>
    </li>
  )
}

export default function ProductGrid() {
  // An async memo: the grid waits for the products under <Loading>, then reveals them.
  const all = createMemo(() => products())
  const grid = createWard(reveals)
  return (
    <Loading fallback={<p class="muted">Loading the shop…</p>}>
      <ul class="product-grid" {...grid}>
        <For each={all()}>{(product) => <Card product={product} grid={grid} />}</For>
      </ul>
    </Loading>
  )
}
