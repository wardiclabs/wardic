import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf } from "@wardic/example-storefront-shared/images"
import type { CartLine, Product } from "@wardic/example-storefront-shared/server"
import { createPart, createWard, createWards } from "@wardic/solid/hooks"
import { type Accessor, action, createMemo, createOptimisticStore, createSignal, For, Loading, onSettled, refresh, Show } from "solid-js"
import { cart, products } from "~/lib/store.ts"
import { addToCart, setCartQuantity } from "~/server/store.ts"

const SUGGESTED = ["white-bowl", "celadon-bowl", "slip-dish", "painted-jug"]

// The drawer slides in from the right edge; a line arrives from the right and leaves the same way.
const slide = createPart({ initial: { x: 460 }, animate: { x: 0 }, exit: { x: 460 }, transition: { type: "spring", stiffness: 380, damping: 40 } })
const slideIn = createPart({ initial: { opacity: 0, x: 32 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: 32 } })
const fade = createPart({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })

/** A cart line as the drawer's draft writes it: its quantity changed in place. */
type DraftLine = { -readonly [K in keyof CartLine]: CartLine[K] }

/** The most of one piece a line holds. */
const MAX_QUANTITY = 99

/**
 * A drawer's motion and state, with no markup: `show()` and `close()` open and shut it, and Escape
 * shuts it too. Its backdrop fades and the drawer slides, each shown while it's open; `mounted()` stays
 * true until both have left, for the `<Show>` that takes them off the page. Spread `backdrop` and
 * `drawer` on their elements.
 */
export function createDrawer() {
  const [open, setOpen] = createSignal(false)
  const close = () => setOpen(false)
  const backdrop = createWard({ show: open }, fade)
  const drawer = createWard({ show: open }, slide)
  onSettled(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })
  return { open, show: () => setOpen(true), close, mounted: () => backdrop.mounted() || drawer.mounted(), backdrop, drawer }
}

/**
 * A cart's lists, as motion with no markup, made as its drawer opens: the lines and suggestions there
 * then don't animate in, and what comes later does. `lines()` and `offers()` are a ward for each line
 * and each suggestion, one that goes kept until it has gone and popped out of the flow at once
 * (`pop`), so what's below slides into its place. `empty` shows while there are no lines,
 * and `section` is the suggestions' block, which only travels as lines come and go.
 */
export function createCartLists(options: { readonly lines: ReadonlyArray<DraftLine>; readonly suggestions: Accessor<ReadonlyArray<string>> }) {
  return {
    // Each line is a layout element.
    lines: createWards({ each: () => options.lines, key: (one) => one.productId, initial: false }, slideIn, { layout: true, pop: true }),
    empty: createWard({ show: () => options.lines.length === 0, enter: false }, fade),
    section: createWard({ layout: "position" }),
    offers: createWards({ each: options.suggestions, initial: false }, fade, { layout: "position", pop: true }),
  }
}

export default function CartDrawer() {
  const cartDrawer = createDrawer()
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

  // What's on the page while the drawer is: made as it opens, so its lists start from what's there then.
  const Open = () => {
    const lists = createCartLists({ lines, suggestions })
    return (
      <>
          <div class="backdrop" {...cartDrawer.backdrop} onClick={cartDrawer.close} />
          <aside class="drawer" role="dialog" aria-modal="true" aria-label="Your cart" {...cartDrawer.drawer}>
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
                    <For each={lists.lines()}>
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
                <p class="cart-empty" {...lists.empty}>
                  Your cart is empty.
                </p>
                {/* The suggestions sit under the lines and slide down as lines arrive: layout="position",
                    as their block only travels. One added to the cart leaves, and the rest close up. */}
                <Show when={suggestions().length > 0}>
                  <section class="suggestions" {...lists.section}>
                    <h3>You might also like</h3>
                    <ul>
                        <For each={lists.offers()}>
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
      <Show when={cartDrawer.mounted()}>
        <Open />
      </Show>
    </div>
  )
}


function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
