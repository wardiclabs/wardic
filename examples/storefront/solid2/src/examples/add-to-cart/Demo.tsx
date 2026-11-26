import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import { createRune, createWard } from "@wardic/solid/hooks"
import { action, createEffect, createMemo, createOptimistic, createSignal, Loading, Match, Show, Switch } from "solid-js"
import { product } from "~/lib/store.ts"
import { addToCart } from "~/server/store.ts"

// "View cart" slides out from behind the button once the piece is in the cart.
const slideIn = createRune({
  initial: { opacity: 0, x: -12 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -12, transition: { type: "tween", duration: 0.12 } },
})

/**
 * An "added" notice's motion and state, with no markup: `show()` says a piece went in, and `added()`
 * stays true for `ms` from then. The button's width follows its label as the label changes, and the
 * way to the cart slides out while the notice shows, then back in before it hides. Spread `button`,
 * `label` and `link` on their elements.
 */
export function createAddedNotice(ms = 3000) {
  // The last add that went through: a new one each time, so each shows for its own time.
  const [shown, setShown] = createSignal<object>()
  const added = () => shown() !== undefined
  // It stays `ms` from when it shows, then the button offers to add again (#618, S4).
  createEffect(shown, (last) => {
    if (last === undefined) return
    const reset = setTimeout(() => setShown(undefined), ms)
    return () => clearTimeout(reset)
  })
  // The button's width follows its label: `layout` animates the change, and the label,
  // `layout: "position"`, travels with it instead of stretching.
  const button = createWard({ layout: true })
  const label = createWard({ layout: "position" })
  // The way to the cart is shown while the notice is: it slides in, and slides back out before it hides.
  const link = createWard({ show: added }, slideIn)
  return { added, show: () => setShown({}), clear: () => setShown(undefined), button, label, link }
}

export default function AddToCart() {
  const piece = createMemo(() => product("poppy-plate"))
  const photo = photoOf("poppy-plate")
  const [quantity, setQuantity] = createSignal(1)
  // "Added ✓", and the way to the cart beside it, for three seconds after each add that goes through.
  const notice = createAddedNotice()
  const [failure, setFailure] = createSignal<string>()
  // "Adding…" is an optimistic value: set inside the action, it shows at once, and goes back by
  // itself when the action settles, whether the store answered or refused.
  const [adding, setAdding] = createOptimistic(false)

  const buy = action(function* (id: string, howMany: number) {
    setAdding(true)
    notice.clear()
    setFailure(undefined)
    try {
      yield addToCart(id, howMany)
      notice.show()
    } catch (error) {
      setFailure(messageOf(error))
    }
  })

  return (
    <Loading fallback={<p class="muted">Loading the piece…</p>}>
      <article class="buy-box">
        <div class="photo">
          <img src={photo.small} srcset={srcsetOf(photo)} sizes="160px" width={photo.width} height={photo.height} alt={piece().name} />
        </div>
        <div class="buy-body">
          <h2 class="name">{piece().name}</h2>
          <p class="muted">{piece().tagline}</p>
          <p class="price">{formatPrice(piece().price)}</p>
          <div class="buy-row">
            <div class="stepper" role="group" aria-label="Quantity">
              <button aria-label="One fewer" disabled={quantity() === 1} onClick={() => setQuantity(quantity() - 1)}>
                −
              </button>
              <span aria-live="polite">{quantity()}</span>
              <button aria-label="One more" disabled={quantity() === piece().stock} onClick={() => setQuantity(quantity() + 1)}>
                +
              </button>
            </div>
            <button class="button accent buy" {...notice.button} disabled={adding()} onClick={() => buy(piece().id, quantity())}>
              <span {...notice.label}>
                <Switch fallback="Add to cart">
                  <Match when={adding()}>Adding…</Match>
                  <Match when={notice.added()}>Added ✓</Match>
                </Switch>
              </span>
            </button>
            <a class="view-cart" href="/layout/cart-drawer" {...notice.link}>
              View cart →
            </a>
          </div>
          <Show when={failure()}>
            {(message) => (
              <p class="error-line" role="alert">
                {message()}
              </p>
            )}
          </Show>
        </div>
      </article>
    </Loading>
  )
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
