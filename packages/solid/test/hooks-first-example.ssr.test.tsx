// The proposal's full example (probe: hooks-first): the shop the discussion draft shows, kept here as
// code so that what the draft prints compiles and renders. Between the two marks it is the draft's,
// line for line, but for its imports' path. No `<WardicProvider>`, no `makeWard`, no Features listed.
//
// - EX1: it renders on a server: a card for each product at its Starting style, three runes' `initial`
//   joined into it, its entrance played from the server's CSS, and no details while nothing is picked.
// - EX2: a filter's products alone are rendered.
import { createHover, createSpring, type Ward } from "@wardic/solid"
import { type JSX, renderToString } from "@solidjs/web"
import { type Accessor, createEffect, createMemo, createSignal, For, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { createRune, createPresence, createWard, createWards } from "../src/hooks/index.ts"
import { headCss, propertyOf, timing } from "./appear-markup.ts"
import { tagsOf } from "./ssr.ts"

interface Product {
  readonly id: string
  readonly name: string
  readonly tagline: string
  readonly category: string
  readonly photo: string
}

// --- the draft's example ---------------------------------------------------------------------------

// Runes: motion as values, each typed and checked here, where it's written. Each says one thing, and
// any number of them join into one ward, on one element.
const fadeIn = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 } })
const grow = createRune({ initial: { scale: 0.9 }, animate: { scale: 1 } })
const rise = createRune({ initial: { y: 12 }, animate: { y: 0 } })
const lift = createRune({ whileHover: { y: -4 } })
const press = createRune({ whileTap: { scale: 0.97 } })
// A rune with a setting is a function that returns one.
const spring = (stiffness: number) => createRune({ transition: { type: "spring", stiffness, damping: 28 } })

// A rune that needs its ward is a function of it, like a plugin: it's handed the ward, listens to it,
// and what it returns joins the ward's config. This one turns its element toward the pointer over it.
const tilt = (degrees: number) =>
  createRune((ward) => {
    const [turn, setTurn] = createSignal(0)
    createEffect(ward.when("hover"), ({ point, element }) => {
      const box = element.getBoundingClientRect()
      setTurn(((point.x - box.left) / box.width - 0.5) * 2 * degrees)
    })
    createEffect(ward.when("hoverEnd"), () => {
      setTurn(0)
    })
    return { style: { rotateY: createSpring(turn, { stiffness: 260, damping: 22 }) } }
  })

// A hook holds state, and the runes that depend on it. This one reads some other ward's hover through a
// sensor, and gives a rune that zooms while it's hovered. It works with any ward.
function createZoom(over: Ward) {
  const hovered = createHover(over)
  // eslint-disable-next-line no-ternary -- the draft's own line, for a reader who knows no Effect
  return createRune({ animate: () => ({ scale: hovered() ? 1.06 : 1 }) })
}

// A bigger hook, made of hooks: a shop's state, with no markup and no ward.
function createShop(products: Accessor<ReadonlyArray<Product>>) {
  const [category, setCategory] = createSignal("All")
  // What the filter shows: a memo, so the list is worked out once a change, and whatever reads it gets the same one.
  const shown = createMemo(() => products().filter((product) => category() === "All" || product.category === category()))
  const [picked, pick] = createSignal<Product>()
  return { category, setCategory, shown, picked, pick }
}

// The component makes the wards it spreads, from the runes.
function Shop(props: { readonly products: ReadonlyArray<Product> }) {
  const shop = createShop(() => props.products)
  // A card for each product: eight runes, joined into each card's one ward.
  const cards = createWards(
    { each: shop.shown, key: (product) => product.id },
    // How it enters: each adds its own keys to `initial` and `animate`. With no `exit`, it leaves the way it came.
    fadeIn,
    grow,
    rise,
    // How it answers the pointer.
    lift,
    press,
    tilt(6),
    spring(400),
    // How it moves when the list changes: it slides to its new place, and one taken out leaves the flow at once.
    { layout: true, pop: true },
  )
  // The picked product's details: two of the same runes, on a slower spring. The last one leaves before the next enters.
  const details = createWard(fadeIn, rise, spring(260))
  const showing = createPresence(details, shop.picked)
  return (
    <>
      <Filters value={shop.category()} onChange={shop.setCategory} />
      <ul class="shelf">
        <For each={cards()}>
          {(card) => {
            // The card's photo, a ward of its own: it zooms while the card is hovered.
            const photo = createWard(createZoom(card))
            return (
              <li {...card} onClick={() => shop.pick(card.item)}>
                <img {...photo} src={card.item.photo} alt="" />
                {card.item.name}
              </li>
            )
          }}
        </For>
      </ul>
      <Show when={showing()} keyed>
        {(product) => (
          <aside {...details}>
            <h2>{product.name}</h2>
            <p>{product.tagline}</p>
          </aside>
        )}
      </Show>
    </>
  )
}

// --- the end of the draft's example ----------------------------------------------------------------

function Filters(props: { readonly value: string; readonly onChange: (next: string) => void }) {
  return (
    <For each={["All", "Vases", "Plates"]}>
      {(name) => (
        <button aria-pressed={String(props.value === name) as "true" | "false"} onClick={() => props.onChange(name)}>
          {name}
        </button>
      )}
    </For>
  )
}

const PRODUCTS: ReadonlyArray<Product> = [
  { id: "lagoon-vase", name: "Lagoon Vase", tagline: "Two glazes, one kiln", category: "Vases", photo: "/lagoon.webp" },
  { id: "poppy-plate", name: "Poppy Plate", tagline: "Hand painted", category: "Plates", photo: "/poppy.webp" },
]

const page = (ui: () => JSX.Element): string =>
  renderToString(() => (
    <html>
      <head>
        <title>t</title>
      </head>
      <body>{ui()}</body>
    </html>
  ))

describe("the proposal's full example (probe: hooks-first)", () => {
  it("EX1: the shop renders on a server, each card at its Starting style, with no details", () => {
    const html = page(() => <Shop products={PRODUCTS} />)
    const cards = tagsOf(html).filter((tag) => tag.name === "li")
    expect(cards.length, "a card for each product").toBe(2)
    expect(cards[0]?.style.opacity, "at its Starting style: `fadeIn`'s part of it").toBe("0")
    expect(cards[0]?.style.transform, "with `rise`'s and `grow`'s, the three joined into one `initial`").toBe("translate3d(0px, 12px, 0px) scale(0.9, 0.9)")
    const slot = propertyOf(cards[0]?.style.animation)
    expect(slot, "its entrance played from the server's CSS").not.toBe("")
    expect(timing(headCss(html), slot).normal).not.toBe("")
    expect(tagsOf(html).some((tag) => tag.name === "aside"), "and no details while nothing is picked").toBe(false)
  })

  it("EX2: a filter's products alone are rendered", () => {
    const html = page(() => <Shop products={PRODUCTS.filter((product) => product.category === "Vases")} />)
    expect(tagsOf(html).filter((tag) => tag.name === "li").length).toBe(1)
    expect(html).toContain("Lagoon Vase")
    expect(html).not.toContain("Poppy Plate")
  })
})
