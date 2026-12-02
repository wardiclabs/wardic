import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createRune, createPresence, createWard, createWards } from "@wardic/solid/hooks"
import { createMemo, createSignal, For, Show } from "solid-js"
import { closesOnEscape, dialog } from "~/lib/behaviours.ts"

const SHELF = PRODUCTS.filter((product) => ["moon-vase", "celadon-bowl", "cut-carafe"].includes(product.id))

/** Three pieces from other shelves, to go with one. */
const pairingsOf = (piece: Product): ReadonlyArray<Product> => PRODUCTS.filter((other) => other.category !== piece.category).slice(0, 3)

// The view says "closed" and "open", and everything in it comes and goes under those names: its
// backdrop, its panel and each suggestion follow the view's ward. The suggestions slide in after the
// panel, and out before it: closing, the panel and the backdrop wait a moment, so the list visibly
// goes first, and the view stays until they've all gone.
const dims = createRune({ variants: { closed: { opacity: 0, transition: { delay: 0.16 } }, open: { opacity: 1 } } })

const risesIn = createRune({
  initial: { opacity: 0, y: 24, scale: 0.97 },
  variants: {
    open: { opacity: 1, y: 0, scale: 1 },
    closed: { opacity: 0, y: 16, scale: 0.97, transition: { type: "tween", duration: 0.2, delay: 0.16 } },
  },
})

const slidesIn = createRune({
  initial: { opacity: 0, x: 16 },
  variants: {
    open: { opacity: 1, x: 0, transition: { type: "spring", stiffness: 300, damping: 26, delay: 0.12 } },
    closed: { opacity: 0, x: -16, transition: { type: "tween", duration: 0.16 } },
  },
  // Dismissed by itself, a suggestion leaves the way it does with the view.
  exit: "closed",
})

// A shelf's "Quick view" lifts under the pointer and gives as it's pressed.
const nudges = createRune({ whileHover: { y: -1 }, whileTap: { scale: 0.96 } })

// The view names its two states; everything in it follows those names.
const opens = createRune({ initial: "closed", animate: "open" })

// A suggestion keeps its place by layout: a dismissed one's gap closes up.
const resizes = createRune({ layout: true })

/**
 * A piece's suggestions, as state: `left()` is those still there, and `dismiss(other)`, "Not for me",
 * takes one out.
 */
export function createPairings(piece: Product) {
  const all = pairingsOf(piece)
  const [dismissed, setDismissed] = createSignal<ReadonlyArray<string>>([])
  const left = createMemo(() => all.filter((other) => !dismissed().includes(other.id)))
  const dismiss = (other: Product) => setDismissed((gone) => [...gone, other.id])
  return { left, dismiss }
}

/** A shelf's quick view, as state: `open()` is the piece shown, `show(piece)` opens one, `close()` closes it. */
export function createQuickView() {
  const [open, setOpen] = createSignal<Product>()
  return { open, show: setOpen, close: () => setOpen(undefined) }
}

export default function QuickView() {
  const quick = createQuickView()
  // The view, and its presence's: `showing()` is the piece whose view is on the page, the open one and
  // still it while its view leaves, so the view has its piece to draw until it has gone. Escape closes it
  // while it's on the page. Its backdrop and its panel follow it in and out, and the panel is the dialog:
  // its `dialog` rune says so on its element.
  const view = createWard(opens, closesOnEscape(quick.close))
  const showing = createPresence(view, quick.open)
  const backdrop = createWard({ follow: view }, dims)
  const panel = createWard({ follow: view }, risesIn, dialog)

  return (
    <>
      <ul class="shelf">
        <For each={SHELF}>
          {(product) => {
            const photo = photoOf(product.id)
            const button = createWard(nudges)
            return (
              <li class="shelf-item">
                <div class="photo">
                  <img src={photo.small} srcset={srcsetOf(photo)} sizes="160px" width={photo.width} height={photo.height} alt={product.name} />
                </div>
                <div class="line">
                  <span class="name">{product.name}</span>
                  <span class="price">{formatPrice(product.price)}</span>
                </div>
                <button class="button quiet" {...button} onClick={() => quick.show(product)}>
                  Quick view
                </button>
              </li>
            )
          }}
        </For>
      </ul>
      <Show when={showing()} keyed>
        {(piece) => {
          const photo = photoOf(piece.id)
          const pairings = createPairings(piece)
          // A ward for each suggestion still there, a dismissed one kept until it has slid off. Each follows
          // the view, so they leave with it, each by its own exit, and it waits for them.
          const rows = createWards({ each: pairings.left, key: (other) => other.id }, { follow: view }, resizes, slidesIn)
          return (
            <>
              <div class="backdrop" {...backdrop} onClick={quick.close} />
              <div class="detail-frame" {...view}>
                <article class="quick-view" aria-label={piece.name} {...panel}>
                  <div class="photo">
                    <img src={photo.small} srcset={srcsetOf(photo)} sizes="200px" width={photo.width} height={photo.height} alt={piece.name} />
                  </div>
                  <div class="quick-view-body">
                    <h2 class="name">{piece.name}</h2>
                    <p class="price">{formatPrice(piece.price)}</p>
                    <p class="muted">{piece.description}</p>
                    <h3>Pairs well with</h3>
                    <ul class="pairings">
                      <For each={rows()}>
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
