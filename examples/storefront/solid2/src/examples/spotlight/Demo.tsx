import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createSpring, createTransform } from "@wardic/solid"
import { createRune, createWard } from "@wardic/solid/hooks"
import { createEffect, createSignal, For, untrack } from "solid-js"
import { useReducedMotion } from "~/lib/preferences.tsx"

const SHELF = PRODUCTS.filter((product) => ["poppy-plate", "blossom-jar", "slip-dish"].includes(product.id))

/** How far the eye is from an element, in px: its own depth, so it tilts as if in front of you wherever it sits. */
const DEPTH = 900

// Under the pointer the card's light comes on: a custom property the stylesheet's glow reads.
const lighting = {
  rest: { "--light": 0 },
  lit: { "--light": 1 },
} as const

/**
 * A rune for any ward: its element turns toward the pointer over it, up to `degrees` at its edge, and
 * carries where the pointer is as `--light-x` and `--light-y`. A function rune, since it listens to
 * the ward it's part of: it's handed that ward, and what it returns joins the ward's config as any
 * other rune does.
 */
const towardThePointer = (degrees: number) =>
  createRune((ward) => {
    const reduced = useReducedMotion()
    // Where the pointer is over the element, from -1 to 1 across and down: 0, 0 at its centre.
    const [across, setAcross] = createSignal(0)
    const [down, setDown] = createSignal(0)
    const springAcross = createSpring(across, { stiffness: 260, damping: 22 })
    const springDown = createSpring(down, { stiffness: 260, damping: 22 })
    // It turns toward the pointer; the light sits under it. Under reduced motion, no tilt: read
    // at each step of the spring, which runs outside Solid's tracking.
    const turn = (by: number) => (at: number) => {
      if (untrack(reduced)) return 0
      return at * by
    }
    // Its ward's hover, through `when` (#355): the pointer over it, from where it came in and at each
    // move, with the element it's over (#397), places the light and the tilt; when it leaves, it
    // eases back flat. Touch never hovers, so a finger moves nothing.
    createEffect(ward.when("hover"), ({ point, element }) => {
      // The point in the viewport, as a place on the element: -1 to 1 across and down.
      const box = element.getBoundingClientRect()
      const atAcross = ((point.x - box.left) / box.width) * 2 - 1
      const atDown = ((point.y - box.top) / box.height) * 2 - 1
      setAcross(atAcross)
      setDown(atDown)
      // Under reduced motion the light doesn't glide either: it's where the pointer is. Read as the
      // pointer moves, not followed: an effect's callback doesn't track.
      if (untrack(reduced)) {
        springAcross.jump(atAcross)
        springDown.jump(atDown)
      }
    })
    createEffect(ward.when("hoverEnd"), () => {
      setAcross(0)
      setDown(0)
    })
    // What it adds to its ward: a `style` that tilts it, in a depth of its own, and places the light.
    return {
      style: {
        transformPerspective: DEPTH,
        rotateY: createTransform(springAcross, turn(degrees)),
        rotateX: createTransform(springDown, turn(-degrees)),
        "--light-x": createTransform(springAcross, [-1, 1], ["0%", "100%"]),
        "--light-y": createTransform(springDown, [-1, 1], ["0%", "100%"]),
      },
    }
  })

/**
 * A spotlight card's motion, with no markup: under the pointer its light comes on, sits where the
 * pointer is, and the card turns toward it, up to `tilt` degrees at its edge. Two runes: the light
 * coming on, and {@link towardThePointer}. Spread `card` on the element; the stylesheet reads
 * `--light`, `--light-x` and `--light-y`.
 */
export function createSpotlight(options: { readonly tilt?: number } = {}) {
  const card = createWard({ variants: lighting, initial: "rest", animate: "rest", whileHover: "lit" }, towardThePointer(options.tilt ?? 8))
  return { card }
}

export default function Spotlight() {
  return (
    <ul class="spot-grid">
      <For each={SHELF}>{(product) => <SpotCard product={product} />}</For>
    </ul>
  )
}

function SpotCard(props: { readonly product: Product }) {
  // One spotlight a card: each has its own pointer, light and tilt.
  const spotlight = createSpotlight()
  const photo = photoOf(props.product.id)
  return (
    <li>
      <article class="spot-card" {...spotlight.card}>
        <div class="photo">
          <img src={photo.small} srcset={srcsetOf(photo)} sizes="(max-width: 640px) 100vw, 240px" width={photo.width} height={photo.height} alt={props.product.name} />
        </div>
        <div class="line">
          <span class="name">{props.product.name}</span>
          <span class="price">{formatPrice(props.product.price)}</span>
        </div>
      </article>
    </li>
  )
}
