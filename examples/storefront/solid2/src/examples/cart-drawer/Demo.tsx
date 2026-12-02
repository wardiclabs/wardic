import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf } from "@wardic/example-storefront-shared/images"
import type { CartLine, Product } from "@wardic/example-storefront-shared/server"
import { createRune, createWard, createWards } from "@wardic/solid/hooks"
import { action, createMemo, createOptimisticStore, createSignal, For, Loading, refresh, Show } from "solid-js"
import { inertAsItLeaves, modal } from "~/lib/behaviours.ts"
import { cart, products } from "~/lib/store.ts"
import { addToCart, setCartQuantity } from "~/server/store.ts"

const SUGGESTED = ["white-bowl", "celadon-bowl", "slip-dish", "painted-jug"]

// The drawer slides in from the right edge; a line arrives from the right and leaves the same way.
const slides = createRune({ initial: { x: 460 }, animate: { x: 0 }, exit: { x: 460 }, transition: { type: "spring", stiffness: 380, damping: 40 } })
const slidesIn = createRune({ initial: { opacity: 0, x: 32 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: 32 } })
const fades = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })

// A line is a layout element, popped out of the flow as it goes, so what's below slides into its place.
const stepsAside = createRune({ layout: true, pop: true })
// The suggestions' block, and each suggestion, only travel as lines come and go; one that goes pops out too.
const travels = createRune({ layout: "position" })
const travelsAside = createRune({ layout: "position", pop: true })

/** A cart line as the drawer's draft writes it: its quantity changed in place. */
type DraftLine = { -readonly [K in keyof CartLine]: CartLine[K] }

/** The most of one piece a line holds. */
const MAX_QUANTITY = 99

/** A drawer, as state: `open()` is whether it's open, and `show()` and `close()` open and shut it. */
export function createDrawer() {
  const [open, setOpen] = createSignal(false)
  return { open, show: () => setOpen(true), close: () => setOpen(false) }
}

export default function CartDrawer() {
  const cartDrawer = createDrawer()
  // The backdrop fades and the drawer slides, each shown while it's open. The drawer says it's a dialog
  // too, by its `modal` rune, which has Escape shut it, and is out of reach as it slides away.
  const backdrop = createWard({ show: cartDrawer.open }, fades)
  const drawer = createWard({ show: cartDrawer.open }, slides, modal(cartDrawer.close), inertAsItLeaves)
  // On the page until the backdrop and the drawer have both left.
  const mounted = () => backdrop.mounted() || drawer.mounted()
  const [problem, setProblem] = createSignal<string>()
  const all = createMemo(() => products())

  // The cart's lines, derived from the store's, keyed by product. A write inside an action shows at
  // once as a prediction over them, and is dropped when the action settles: the refreshed lines
  // then take its place, or, if the store refused, the line goes back to what it was.
  const [lines, setLines] = createOptimisticStore<Array<DraftLine>>(async () => [...(await cart()).lines], [], { key: "productId" })

  // The writes change the draft in place, so each line stays the one its row renders: a setter returning
  // new lines replaced each one, and its row was made again (#618, decision 3).
  const change = action(function* (id: string, quantity: number) {
    setLines((draft) => {
      const at = draft.findIndex((one) => one.productId === id)
      if (at === -1) return
      if (quantity <= 0) draft.splice(at, 1)
      else draft[at]!.quantity = Math.min(quantity, MAX_QUANTITY)
    })
    setProblem(undefined)
    try {
      yield setCartQuantity(id, quantity)
    } catch (error) {
      setProblem(messageOf(error))
    }
    // The store's answer names the cart (server/store.ts), so the router reads it again, for the
    // header and here, and the lines reconcile with it.
    refresh(lines)
  })

  const add = action(function* (id: string) {
    setLines((draft) => {
      const line = draft.find((one) => one.productId === id)
      if (line === undefined) draft.push({ productId: id, quantity: 1 })
      else line.quantity = Math.min(line.quantity + 1, MAX_QUANTITY)
    })
    setProblem(undefined)
    try {
      yield addToCart(id, 1)
    } catch (error) {
      setProblem(messageOf(error))
    }
    refresh(lines)
  })

  const productOf = (id: string): Product | undefined => all().find((product) => product.id === id)
  const priceOf = (id: string) => {
    const product = productOf(id)
    if (product === undefined) return 0
    return product.price
  }
  const count = () => lines.reduce((sum, one) => sum + one.quantity, 0)
  const subtotal = () => lines.reduce((sum, one) => sum + one.quantity * priceOf(one.productId), 0)
  // What's suggested: a memo, since a list's wards are made from it, and they should be handed the same list until it changes.
  const suggestions = createMemo(() => SUGGESTED.filter((id) => !lines.some((one) => one.productId === id)))

  // What's on the page while the drawer is: made as it opens, so its lists start from what's there then,
  // and what comes later animates in. A line or a suggestion that goes is kept until it has gone.
  const Open = () => {
    const lineRows = createWards({ each: () => lines, key: (one) => one.productId, initial: false }, slidesIn, stepsAside)
    const empty = createWard({ show: () => lines.length === 0, enter: false }, fades)
    const section = createWard(travels)
    const offers = createWards({ each: suggestions, initial: false }, fades, travelsAside)
    return (
      <>
          <div class="backdrop" {...backdrop} onClick={cartDrawer.close} />
          <aside class="drawer" aria-label="Your cart" {...drawer}>
            <header class="drawer-head">
              <h2>Your cart</h2>
              <button class="icon-button" aria-label="Close" onClick={cartDrawer.close}>
                ✕
              </button>
            </header>
            <Loading fallback={<p class="muted">Loading your cart…</p>}>
              <div class="drawer-body">
                <Show when={problem()}>
                  {(message) => (
                    <p class="error-line" role="alert">
                      {message()}
                    </p>
                  )}
                </Show>
                <ul class="cart-lines">
                    <For each={lineRows()}>
                      {(row) => {
                        // The row's line, read where it's used: the callback's own top doesn't track.
                        const one = () => row.item
                        return (
                        <li class="cart-line" {...row}>
                          <Show when={productOf(one().productId)}>
                            {(product) => (
                              <>
                                <img src={photoOf(one().productId).thumb} width="56" height="56" alt="" />
                                <div class="cart-line-text">
                                  <strong>{product().name}</strong>
                                  <span class="muted">{formatPrice(product().price)}</span>
                                </div>
                                <div class="stepper" role="group" aria-label={`${product().name} quantity`}>
                                  <button aria-label="One fewer" onClick={() => change(one().productId, one().quantity - 1)}>
                                    −
                                  </button>
                                  <span>{one().quantity}</span>
                                  <button aria-label="One more" onClick={() => change(one().productId, one().quantity + 1)}>
                                    +
                                  </button>
                                </div>
                                <button class="link-button" onClick={() => change(one().productId, 0)}>
                                  Remove
                                </button>
                              </>
                            )}
                          </Show>
                        </li>
                        )
                      }}
                    </For>
                </ul>
                <p class="cart-empty" {...empty}>
                  Your cart is empty.
                </p>
                {/* The suggestions sit under the lines and slide down as lines arrive: layout="position",
                    as their block only travels. One added to the cart leaves, and the rest close up. */}
                <Show when={suggestions().length > 0}>
                  <section class="suggestions" {...section}>
                    <h3>You might also like</h3>
                    <ul>
                        <For each={offers()}>
                          {(offer) => {
                            const id = () => offer.item
                            return (
                            <li {...offer}>
                              <Show when={productOf(id())}>
                                {(product) => (
                                  <button class="suggestion" onClick={() => add(id())}>
                                    <img src={photoOf(id()).thumb} width="44" height="44" alt="" />
                                    <span>{product().name}</span>
                                    <span class="add" aria-hidden="true">
                                      +
                                    </span>
                                  </button>
                                )}
                              </Show>
                            </li>
                            )
                          }}
                        </For>
                    </ul>
                  </section>
                </Show>
              </div>
              <footer class="drawer-foot">
                <span>Subtotal</span>
                <strong>{formatPrice(subtotal())}</strong>
                <button class="button accent" disabled={lines.length === 0}>
                  Check out
                </button>
              </footer>
            </Loading>
          </aside>
      </>
    )
  }

  return (
    <div class="cart-demo">
      <p class="muted">Your cart lives on the store: what you add here is in the header's cart too.</p>
      <Loading fallback={<button class="button accent open-cart">Open the cart</button>}>
        <button class="button accent open-cart" onClick={cartDrawer.show}>
          Open the cart · {count()}
        </button>
      </Loading>
      {/* On the page until the backdrop and the drawer have both left. */}
      <Show when={mounted()}>
        <Open />
      </Show>
    </div>
  )
}


function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
