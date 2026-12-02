import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createRune, createPresence, createWard, type HookWard } from "@wardic/solid/hooks"
import { createMemo, createSignal, For, Loading, Show } from "solid-js"
import { modal } from "~/lib/behaviours.ts"
import { products } from "~/lib/store.ts"

// The view's frame says "closed" and "open"; its backdrop and its text follow it, and these are what the
// two do under those names.
const opens = createRune({ initial: "closed", animate: "open" })
const fades = createRune({ variants: { closed: { opacity: 0 }, open: { opacity: 1 } } })
// The text fades in once the card has grown into the view, and out at once when it closes.
const risesIn = createRune({
  initial: { opacity: 0, y: 8 },
  variants: {
    open: { opacity: 1, y: 0, transition: { delay: 0.15 } },
    closed: { opacity: 0, transition: { type: "tween", duration: 0.1 } },
  },
})

// Text only travels: `layout: "position"` moves it to its new place without stretching it.
const travels = createRune({ layout: "position" })

/**
 * A piece's twins, one rune for each of its card's parts, used where its card is and again where its view
 * is. Each pair shares a `layoutId`, so a card grows into its view, its photo, name and price carried
 * across, and as the view starts to leave they fly back: a leaving ward hands the twins inside it to their
 * others, and stays on the page until they've landed.
 */
const twinsOf = (piece: Product) => ({
  card: createRune({ layoutId: `card-${piece.id}` }),
  photo: createRune({ layoutId: `photo-${piece.id}` }),
  name: createRune({ layoutId: `name-${piece.id}` }),
  price: createRune({ layoutId: `price-${piece.id}` }),
})

/** Which piece's view is open, as state: `open()` reads it, `show(piece)` opens one, `close()` closes it. */
export function createProductDetail() {
  const [open, setOpen] = createSignal<Product>()
  return { open, show: setOpen, close: () => setOpen(undefined) }
}

export default function ProductDetail() {
  const all = createMemo(() => products())
  const detail = createProductDetail()
  // The view's frame, and its presence's: `showing()` is the piece whose view is on the page, the open
  // one and still it while its view leaves, so the view has its piece to draw until it has gone. Its
  // backdrop and its text follow it in and out.
  const frame = createWard(opens)
  const showing = createPresence(frame, detail.open)
  const backdrop = createWard({ follow: frame }, fades)
  const text = createWard({ follow: frame }, risesIn)

  return (
    <Loading fallback={<p class="muted">Loading the shop…</p>}>
      <ul class="product-grid">
        <For each={all()}>
          {(product) => {
            // Each part of the card has a twin in the detail view: the same layoutId.
            const twin = twinsOf(product)
            const card = createWard(twin.card)
            const photo = createWard(twin.photo)
            const name = createWard(twin.name, travels)
            const price = createWard(twin.price, travels)
            return (
              <li>
                <button class="product-card" {...card} onClick={() => detail.show(product)} aria-label={`Open ${product.name}`}>
                  <Photo product={product} twin={photo} />
                  <div class="line">
                    <span class="name" {...name}>
                      {product.name}
                    </span>
                    <span class="price" {...price}>
                      {formatPrice(product.price)}
                    </span>
                  </div>
                </button>
              </li>
            )
          }}
        </For>
      </ul>
      <Show when={showing()} keyed>
        {(product) => {
          const twin = twinsOf(product)
          // The view's card is the dialog: `modal(close)` says so on its element, and has Escape close it.
          const card = createWard(twin.card, modal(detail.close))
          const photo = createWard(twin.photo)
          const name = createWard(twin.name, travels)
          const price = createWard(twin.price, travels)
          return (
            <>
              <div class="backdrop" {...backdrop} onClick={detail.close} />
              {/* A position: fixed frame: the twins meet where each is drawn, however far the page has scrolled. */}
              <div class="detail-frame" {...frame}>
                <article class="detail" {...card} aria-label={product.name}>
                  <Photo product={product} twin={photo} />
                  <div class="detail-body">
                    <h2 class="name" {...name}>
                      {product.name}
                    </h2>
                    <p class="price" {...price}>
                      {formatPrice(product.price)}
                    </p>
                    <div class="detail-text" {...text}>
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
