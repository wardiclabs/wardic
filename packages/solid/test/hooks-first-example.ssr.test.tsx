// The proposal's full example (probe: hooks-first): the shop the discussion draft shows, kept here as
// code so that what the draft prints compiles and renders. Between the two marks it is the draft's,
// line for line, but for its imports' path. No `<WardicProvider>`, no `makeWard`, no Features listed.
//
// - EX1: it renders on a server: a card for each product at its Starting style, its entrance played
//   from the server's CSS, and no details while nothing is picked.
// - EX2: a filter's products alone are rendered.
import { createHover, type Ward } from "@wardic/solid"
import { type JSX, renderToString } from "@solidjs/web"
import { type Accessor, createSignal, For, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { createPresence, createWard, createWards } from "../src/hooks/index.ts"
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

// Motion is plain values. Write a piece once, and use it in any ward.
const growIn = { initial: { opacity: 0, scale: 0.9 }, animate: { opacity: 1, scale: 1 } }
const fadeUp = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 } }
const lift = { whileHover: { y: -4 }, whileTap: { scale: 0.98 } }

// A small hook: a photo that zooms while some other ward is hovered. It works with any ward.
function createZoom(over: Ward) {
  const hovered = createHover(over)
  // eslint-disable-next-line no-ternary -- the draft's own line, for a reader who knows no Effect
  return createWard({ animate: () => ({ scale: hovered() ? 1.06 : 1 }) })
}

// A bigger hook, made of hooks: a shop's motion and its state, with no markup.
function createShop(products: Accessor<ReadonlyArray<Product>>) {
  const [picked, pick] = createSignal<Product>()
  // A card for each product, made of three pieces. One a filter takes out stays until it has shrunk away.
  const cards = createWards({ each: products, key: (product) => product.id }, growIn, lift, { layout: true, pop: true })
  // The picked product's details: the last one leaves before the next one enters.
  const details = createWard(fadeUp)
  const showing = createPresence(details, picked)
  return { cards, details, showing, pick }
}

// The component is markup.
function Shop(props: { readonly products: ReadonlyArray<Product> }) {
  const [category, setCategory] = createSignal("All")
  const shop = createShop(() => props.products.filter((product) => category() === "All" || product.category === category()))
  return (
    <>
      <Filters value={category()} onChange={setCategory} />
      <ul class="shelf">
        <For each={shop.cards()}>
          {(card) => {
            const photo = createZoom(card)
            return (
              <li {...card} onClick={() => shop.pick(card.item)}>
                <img {...photo} src={card.item.photo} alt="" />
                {card.item.name}
              </li>
            )
          }}
        </For>
      </ul>
      <Show when={shop.showing()} keyed>
        {(product) => (
          <aside {...shop.details}>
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
    expect(cards[0]?.style.opacity, "at its Starting style").toBe("0")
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
