import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { ward } from "~/lib/wardic.ts"
import { createEffect, createMemo, createSignal, For, Loading } from "solid-js"
import { products } from "~/lib/store.ts"

const item = {
  hidden: { opacity: 0, y: 24 },
  shown: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 240, damping: 24 } },
} as const

// Under the pointer the card lifts, and its photo eases in. The photo hears the hover as state.
const lift = { y: -4, transition: { type: "spring", stiffness: 400, damping: 28 } } as const

/** The photo's scale, by whether its card is under the pointer. */
const ZOOM: Record<"true" | "false", { readonly scale: number }> = { true: { scale: 1.05 }, false: { scale: 1 } }

/**
 * A product grid's motion and state, with no markup: the grid names a variant, and each card follows
 * it in, `stagger` seconds after the one before. Spread `grid` on the list, and call `card()` once for
 * each card, where the card is made.
 */
export function createProductGrid(options: { readonly stagger?: number; readonly delay?: number } = {}) {
  const grid = ward({
    variants: { hidden: {}, shown: { followers: { stagger: options.stagger ?? 0.06, delay: options.delay ?? 0.1 } } },
    initial: "hidden",
    animate: "shown",
  })
  /** One card: it follows the grid in and lifts under the pointer, and its photo eases in with the hover. */
  const card = () => {
    const made = ward({ follow: grid, variants: item, whileHover: lift })
    const [hovered, setHovered] = createSignal(false)
    createEffect(made.when("hoverStart"), () => {
      setHovered(true)
    })
    createEffect(made.when("hoverEnd"), () => {
      setHovered(false)
    })
    const photo = ward({ animate: () => ZOOM[String(hovered()) as "true" | "false"] })
    return { card: made, photo, hovered }
  }
  return { grid, card }
}

function Card(props: { readonly product: Product; readonly grid: ReturnType<typeof createProductGrid> }) {
  const image = photoOf(props.product.id)
  const motion = props.grid.card()
  return (
    <li class="product-card" {...motion.card}>
      <div class="photo">
        <img {...motion.photo} src={image.small} srcset={srcsetOf(image)} sizes="(max-width: 640px) 50vw, 240px" width={image.width} height={image.height} alt={props.product.name} />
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
  const shop = createProductGrid()
  return (
    <Loading fallback={<p class="muted">Loading the shop…</p>}>
      <ul class="product-grid" {...shop.grid}>
        <For each={all()}>{(product) => <Card product={product} grid={shop} />}</For>
      </ul>
    </Loading>
  )
}
