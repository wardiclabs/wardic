import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createRune, createPresence, createWard, type HookWard, type Rune } from "@wardic/solid/hooks"
import { createMemo, createSignal, For, Loading, Show } from "solid-js"
import { modal } from "~/lib/behaviours.ts"
import { products } from "~/lib/store.ts"

// The view's backdrop and its text come and go with the view: each follows the view's frame, which
// says "closed" and "open", and these are what the two do under those names.
const fade = createRune({ variants: { closed: { opacity: 0 }, open: { opacity: 1 } } })
// The text fades in once the card has grown into the view, and out at once when it closes.
const riseIn = createRune({
  initial: { opacity: 0, y: 8 },
  variants: {
    open: { opacity: 1, y: 0, transition: { delay: 0.15 } },
    closed: { opacity: 0, transition: { type: "tween", duration: 0.1 } },
  },
})

/**
 * A grid whose cards open into a detail view, as motion and state with no markup.
 *
 * - `showing()` is the piece whose view is on the page: the open one, and still it while its view
 *   leaves (`createPresence`), so the view has its piece to draw until it has gone.
 * - `frame` is the view's ward, and its presence's: its `backdrop` and its `text` follow it in and out.
 * - `twins(piece)` is a piece's four wards, made once where its card is and once where its view is. Each
 *   pair shares a `layoutId`, so a card grows into its view, its photo, name and price carried across,
 *   and as the view starts to leave they fly back: a leaving ward hands the twins inside it to their
 *   others, and stays on the page until they've landed.
 * - `twins(piece, ...card)` gives its card's ward more runes: the view's card is the dialog, so it's
 *   made with `modal(close)`, which says so on its element and has Escape close it while it's there.
 */
export function createProductDetail() {
  const [open, setOpen] = createSignal<Product>()
  const close = () => setOpen(undefined)
  const frame = createWard({ initial: "closed", animate: "open" })
  const backdrop = createWard({ follow: frame }, fade)
  const text = createWard({ follow: frame }, riseIn)
  const showing = createPresence(frame, open)
  const twins = (piece: Product, ...card: ReadonlyArray<Rune>) => ({
    card: createWard({ layoutId: `card-${piece.id}` }, ...card),
    photo: createWard({ layoutId: `photo-${piece.id}` }),
    // Text only travels: `layout: "position"` moves it to its new place without stretching it.
    name: createWard({ layoutId: `name-${piece.id}`, layout: "position" }),
    price: createWard({ layoutId: `price-${piece.id}`, layout: "position" }),
  })

  return { showing, open: setOpen, close, frame, backdrop, text, twins }
}

export default function ProductDetail() {
  const all = createMemo(() => products())
  const detail = createProductDetail()

  return (
    <Loading fallback={<p class="muted">Loading the shop…</p>}>
      <ul class="product-grid">
        <For each={all()}>
          {(product) => {
            // Each part of the card has a twin in the detail view: the same layoutId.
            const twin = detail.twins(product)
            return (
              <li>
                <button class="product-card" {...twin.card} onClick={() => detail.open(product)} aria-label={`Open ${product.name}`}>
                  <Photo product={product} twin={twin.photo} />
                  <div class="line">
                    <span class="name" {...twin.name}>
                      {product.name}
                    </span>
                    <span class="price" {...twin.price}>
                      {formatPrice(product.price)}
                    </span>
                  </div>
                </button>
              </li>
            )
          }}
        </For>
      </ul>
      <Show when={detail.showing()} keyed>
        {(product) => {
          const twin = detail.twins(product, modal(detail.close))
          return (
            <>
              <div class="backdrop" {...detail.backdrop} onClick={detail.close} />
              {/* A position: fixed frame: the twins meet where each is drawn, however far the page has scrolled. */}
              <div class="detail-frame" {...detail.frame}>
                <article class="detail" {...twin.card} aria-label={product.name}>
                  <Photo product={product} twin={twin.photo} />
                  <div class="detail-body">
                    <h2 class="name" {...twin.name}>
                      {product.name}
                    </h2>
                    <p class="price" {...twin.price}>
                      {formatPrice(product.price)}
                    </p>
                    <div class="detail-text" {...detail.text}>
                      <p>{product.description}</p>
                      <ul class="details">
                        <For each={product.details}>{(line) => <li>{line}</li>}</For>
                      </ul>
                      <button class="button accent">Add to cart</button>
                    </div>
                  </div>
                  <button class="icon-button close" onClick={detail.close} aria-label="Close">
                    ✕
                  </button>
                </article>
              </div>
            </>
          )
        }}
      </Show>
    </Loading>
  )
}

function Photo(props: { readonly product: Product; readonly twin: HookWard }) {
  const photo = createMemo(() => photoOf(props.product.id))
  return (
    <div class="photo" {...props.twin}>
      <img src={photo().small} srcset={srcsetOf(photo())} sizes="(max-width: 640px) 100vw, 480px" width={photo().width} height={photo().height} alt={props.product.name} />
    </div>
  )
}
