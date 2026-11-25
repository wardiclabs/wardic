import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createPart, createPresence, createWard, createWards, type HookWard } from "@wardic/solid/hooks"
import { createMemo, createSignal, For, onSettled, Show } from "solid-js"

const SHELF = PRODUCTS.filter((product) => ["moon-vase", "celadon-bowl", "cut-carafe"].includes(product.id))

/** Three pieces from other shelves, to go with one. */
const pairingsOf = (piece: Product): ReadonlyArray<Product> => PRODUCTS.filter((other) => other.category !== piece.category).slice(0, 3)

// The view says "closed" and "open", and everything in it comes and goes under those names: its
// backdrop, its panel and each suggestion follow the view's ward. The suggestions slide in after the
// panel, and out before it: closing, the panel and the backdrop wait a moment, so the list visibly
// goes first, and the view stays until they've all gone.
const dim = createPart({ variants: { closed: { opacity: 0, transition: { delay: 0.16 } }, open: { opacity: 1 } } })

const rise = createPart({
  initial: { opacity: 0, y: 24, scale: 0.97 },
  variants: {
    open: { opacity: 1, y: 0, scale: 1 },
    closed: { opacity: 0, y: 16, scale: 0.97, transition: { type: "tween", duration: 0.2, delay: 0.16 } },
  },
})

const slideIn = createPart({
  initial: { opacity: 0, x: 16 },
  variants: {
    open: { opacity: 1, x: 0, transition: { type: "spring", stiffness: 300, damping: 26, delay: 0.12 } },
    closed: { opacity: 0, x: -16, transition: { type: "tween", duration: 0.16 } },
  },
  // Dismissed by itself, a suggestion leaves the way it does with the view.
  exit: "closed",
})

// A shelf's "Quick view" lifts under the pointer and gives as it's pressed.
const nudge = createPart({ whileHover: { y: -1 }, whileTap: { scale: 0.96 } })

/**
 * A piece's suggestions, as motion and state with no markup: `rows()` is a ward for each one still
 * there, a dismissed one kept until it has slid off, the rest closing the gap. Each follows `view`,
 * so they leave with it, each by its own exit, and it waits for them.
 */
export function createPairings(piece: Product, view: HookWard) {
  const all = pairingsOf(piece)
  // "Not for me" takes a suggestion out of the list.
  const [dismissed, setDismissed] = createSignal<ReadonlyArray<string>>([])
  const left = createMemo(() => all.filter((other) => !dismissed().includes(other.id)))
  const rows = createWards({ each: left, key: (other) => other.id }, { follow: view, layout: true }, slideIn)
  const dismiss = (other: Product) => setDismissed((gone) => [...gone, other.id])
  return { rows, dismiss }
}

/**
 * A shelf whose pieces open in a quick view, as motion and state with no markup.
 *
 * - `showing()` is the piece whose view is on the page: the open one, and still it while its view
 *   leaves (`createPresence`), so the view has its piece to draw until it has gone.
 * - `view` is the view's ward, and its presence's: it only names its states. Its `backdrop` and its
 *   `panel` follow it in and out.
 * - `pairings(piece)` is that piece's suggestions, made where its view is: they follow `view` too.
 */
export function createQuickView() {
  const [open, setOpen] = createSignal<Product>()
  const close = () => setOpen(undefined)
  const view = createWard({ initial: "closed", animate: "open" })
  const backdrop = createWard({ follow: view }, dim)
  const panel = createWard({ follow: view }, rise)
  const showing = createPresence(view, open)
  const pairings = (piece: Product) => createPairings(piece, view)

  onSettled(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  return { showing, open: setOpen, close, view, backdrop, panel, pairings }
}

export default function QuickView() {
  const quick = createQuickView()

  return (
    <>
      <ul class="shelf">
        <For each={SHELF}>
          {(product) => {
            const photo = photoOf(product.id)
            const button = createWard(nudge)
            return (
              <li class="shelf-item">
                <div class="photo">
                  <img src={photo.small} srcset={srcsetOf(photo)} sizes="160px" width={photo.width} height={photo.height} alt={product.name} />
                </div>
                <div class="line">
                  <span class="name">{product.name}</span>
                  <span class="price">{formatPrice(product.price)}</span>
                </div>
                <button class="button quiet" {...button} onClick={() => quick.open(product)}>
                  Quick view
                </button>
              </li>
            )
          }}
        </For>
      </ul>
      <Show when={quick.showing()} keyed>
        {(piece) => {
          const photo = photoOf(piece.id)
          const pairings = quick.pairings(piece)
          return (
            <>
              <div class="backdrop" {...quick.backdrop} onClick={quick.close} />
              <div class="detail-frame" {...quick.view}>
                <article class="quick-view" role="dialog" aria-modal="true" aria-label={piece.name} {...quick.panel}>
                  <div class="photo">
                    <img src={photo.small} srcset={srcsetOf(photo)} sizes="200px" width={photo.width} height={photo.height} alt={piece.name} />
                  </div>
                  <div class="quick-view-body">
                    <h2 class="name">{piece.name}</h2>
                    <p class="price">{formatPrice(piece.price)}</p>
                    <p class="muted">{piece.description}</p>
                    <h3>Pairs well with</h3>
                    <ul class="pairings">
                      <For each={pairings.rows()}>
                        {(row) => (
                          <li class="pairing" {...row}>
                            <img src={photoOf(row.item.id).thumb} width="40" height="40" alt="" />
                            <span class="name">{row.item.name}</span>
                            <span class="price">{formatPrice(row.item.price)}</span>
                            <button class="icon-button" aria-label={`Not for me: ${row.item.name}`} onClick={() => pairings.dismiss(row.item)}>
                              ✕
                            </button>
                          </li>
                        )}
                      </For>
                    </ul>
                  </div>
                  <button class="icon-button close" onClick={quick.close} aria-label="Close">
                    ✕
                  </button>
                </article>
              </div>
            </>
          )
        }}
      </Show>
    </>
  )
}
