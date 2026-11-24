import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import type { HookWard } from "@wardic/solid/hooks"
import { ward } from "~/lib/wardic.ts"
import { createEffect, createMemo, createSignal, For, Loading } from "solid-js"
import { products } from "~/lib/store.ts"

// The grid names a variant; each card follows it, delayed by its place.
const grid = {
  hidden: {},
  shown: { followers: { stagger: 0.06, delay: 0.1 } },
}

const item = {
  hidden: { opacity: 0, y: 24 },
  shown: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 240, damping: 24 } },
} as const

// Under the pointer the card lifts, and its photo eases in. The photo hears the hover as state.
const lift = { y: -4, transition: { type: "spring", stiffness: 400, damping: 28 } } as const

/** The photo's scale, by whether its card is under the pointer. */
const ZOOM: Record<"true" | "false", { readonly scale: number }> = { true: { scale: 1.05 }, false: { scale: 1 } }

function Card(props: { readonly product: Product; readonly grid: HookWard }) {
  const image = photoOf(props.product.id)
  // The card follows the grid, and lifts under the pointer; its hover's start and end are the photo's state.
  const card = ward({ follow: props.grid, variants: item, whileHover: lift })
  const [hovered, setHovered] = createSignal(false)
  createEffect(card.when("hoverStart"), () => {
    setHovered(true)
  })
  createEffect(card.when("hoverEnd"), () => {
    setHovered(false)
  })
  const photo = ward({ animate: () => ZOOM[String(hovered()) as "true" | "false"] })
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
  const list = ward({ variants: grid, initial: "hidden", animate: "shown" })
  return (
    <Loading fallback={<p class="muted">Loading the shop…</p>}>
      <ul class="product-grid" {...list}>
        <For each={all()}>{(product) => <Card product={product} grid={list} />}</For>
      </ul>
    </Loading>
  )
}
