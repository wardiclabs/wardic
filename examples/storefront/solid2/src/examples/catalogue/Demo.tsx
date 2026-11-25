/**
 * The catalogue and a piece's page, two routes under one layout (#479). The routes:
 * `routes/transitions/catalogue.tsx` renders `Catalogue` around its outlet, `catalogue/index.tsx`
 * the `CatalogueList`, and `catalogue/[id].tsx` a `CataloguePiece`.
 */
import { useParams } from "@solidjs/router"
import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import type { JSX } from "@solidjs/web"
import { arc } from "@wardic/solid"
import { createPart, createWard, createWards } from "@wardic/solid/hooks"
import { type Accessor, action, children, createEffect, createMemo, createOptimistic, createSignal, For, Match, Show, Switch } from "solid-js"
import { addToCart } from "~/server/store.ts"

const PIECES = PRODUCTS.slice(0, 6)
const HOME = "/transitions/catalogue"

const pieceOf = (id: string | undefined): Product | undefined => PIECES.find((piece) => piece.id === id)
const nextOf = (piece: Product): Product => PIECES[(PIECES.indexOf(piece) + 1) % PIECES.length] as Product

// Each page fades in and out; what the two share flies on top of that.
const fade = createPart({
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { type: "tween", duration: 0.25 },
})

// Another piece on the same page slides on, the last one off the other way.
const slide = createPart({
  initial: { opacity: 0, x: 32 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -32 },
})

// The photo's flight bows a little (#438): Motion's default layout tween, along an arc.
const FLIGHT = { layout: { type: "tween", duration: 0.45, ease: [0.4, 0, 0.1, 1], path: arc({ strength: 0.25 }) } } as const

/**
 * A layout's pages, as motion with no markup: `outlet` is what the router shows, and what this gives
 * is a ward for each page on the page. A navigation hands the outlet the next page, so there are two
 * for a moment: the one that came, and the one it took the place of until that has faded out. The
 * leaving one is popped out of the flow where it was (`pop`), so the next is in place at once, and a
 * `layoutId` the two share flies between them.
 *
 * The wards are the layout's, since a navigation ends everything the leaving page made, and each
 * page's root is its ward's Subject (`subject`): the layout moves an element it didn't render, with
 * nothing around it. A server's markup is the page's own, so the page there as the site opens has no
 * entrance (`initial: false`).
 */
export function createPages(outlet: Accessor<JSX.Element>) {
  return createWards({ value: outlet, initial: false }, (page) => ({ subject: page.item }), fade, { pop: true })
}

/**
 * A piece's page, as motion with no markup: `heroes()` is a ward for each piece on it. Another id keeps
 * this route, and so this page: its content leaves and enters by its own wards, the last piece sliding
 * off as the next slides on. Not on the page's first render, where the photo flies (`initial: false`).
 */
export function createPieceTurn(piece: Accessor<Product | undefined>) {
  return createWards({ value: piece, key: (shown) => shown.id, initial: false }, slide, { pop: true })
}

/** The layout: its pages around the router's outlet. */
export default function Catalogue(props: { readonly children?: JSX.Element }) {
  // Resolved once: reading the outlet makes its page.
  const outlet = children(() => props.children)
  const pages = createPages(outlet)
  return (
    <div class="catalogue">
      {/* Each page as it is, with nothing around it. In a fragment, so its item is read where it's followed. */}
      <For each={pages()}>{(page) => <>{page.item}</>}</For>
    </div>
  )
}

function Photo(props: { readonly piece: Product; readonly sizes: string }) {
  // The piece may be a row's, which follows it: read where it's followed.
  const photo = createMemo(() => photoOf(props.piece.id))
  // The card's photo and the piece's hero: one `layoutId`, so it flies from one page to the other.
  const twin = createWard({ layoutId: () => `catalogue-${props.piece.id}`, transition: FLIGHT })
  return (
    <div class="photo" {...twin}>
      <img src={photo().small} srcset={srcsetOf(photo())} sizes={props.sizes} width={photo().width} height={photo().height} alt={props.piece.name} />
    </div>
  )
}

/** How a card's last "Add" ended, while it says so: a new one each time, so each shows for its own two seconds. */
interface Ended {
  readonly added: boolean
}

/**
 * A card's "Add" (#439): its press is its own (`propagate: { tap: false }`), so the card around it
 * doesn't squeeze as it's pressed. It sits beside the card's link, not in it, so a click on it opens
 * nothing: `propagate` keeps a press from the card's, not a click from the link's.
 */
function AddButton(props: { readonly piece: Product }) {
  // "Adding…" is an optimistic value, as add-to-cart's is: set inside the action, it shows at once, and
  // goes back by itself as the action settles. A plain signal set there lands only at the action's end
  // (#618, decision 3), so "Adding…" never showed.
  const [adding, setAdding] = createOptimistic(false)
  const [ended, setEnded] = createSignal<Ended>()
  // "Added ✓" or "Not added" stays two seconds from when it shows, then the button offers to add again.
  createEffect(ended, (shown) => {
    if (shown === undefined) return
    const reset = setTimeout(() => setEnded(undefined), 2000)
    return () => clearTimeout(reset)
  })
  const buy = action(function* (id: string) {
    setAdding(true)
    try {
      yield addToCart(id, 1)
      setEnded({ added: true })
    } catch {
      setEnded({ added: false })
    }
  })
  const press = createWard({ whileTap: { scale: 0.9 }, propagate: { tap: false } })
  return (
    <button class="button catalogue-add" {...press} aria-label={`Add ${props.piece.name} to the cart`} disabled={adding()} onClick={() => buy(props.piece.id)}>
      <Switch fallback="Add">
        <Match when={adding()}>Adding…</Match>
        <Match when={ended()?.added === true}>Added ✓</Match>
        <Match when={ended()?.added === false}>Not added</Match>
      </Switch>
    </button>
  )
}

/** The catalogue: `/transitions/catalogue`. */
export function CatalogueList() {
  return (
    <ul class="catalogue-list">
      <For each={PIECES}>
        {(piece) => {
          // The card squeezes a little as it's pressed, though not as its "Add" is.
          const item = createWard({ whileTap: { scale: 0.97 } })
          return (
            <li class="catalogue-item" {...item}>
              {/* noscroll: the demo sits partway down the page, so the router leaves its scroll be. */}
              <a class="catalogue-card" href={`${HOME}/${piece.id}`} noscroll>
                <Photo piece={piece} sizes="160px" />
                <span class="line">
                  <span class="name">{piece.name}</span>
                  <span class="price">{formatPrice(piece.price)}</span>
                </span>
              </a>
              <AddButton piece={piece} />
            </li>
          )
        }}
      </For>
    </ul>
  )
}

/** A piece's page: `/transitions/catalogue/:id`. */
export function CataloguePiece() {
  const params = useParams()
  const piece = createMemo(() => pieceOf(params.id))
  const heroes = createPieceTurn(piece)
  return (
    <article class="catalogue-piece">
      <Show when={piece()} fallback={<p class="muted">That piece isn't in the catalogue.</p>}>
        {(shown) => (
          <nav class="catalogue-nav">
            <a href={HOME} noscroll>
              ← The catalogue
            </a>
            <a href={`${HOME}/${nextOf(shown()).id}`} noscroll>
              Next piece →
            </a>
          </nav>
        )}
      </Show>
      <For each={heroes()}>
        {(hero) => (
          <div class="catalogue-hero" {...hero}>
            <Photo piece={hero.item} sizes="(max-width: 640px) 100vw, 320px" />
            <div class="catalogue-text">
              <h2>{hero.item.name}</h2>
              <p class="price">{formatPrice(hero.item.price)}</p>
              <p>{hero.item.description}</p>
              <ul class="details">
                <For each={hero.item.details}>{(detail) => <li>{detail}</li>}</For>
              </ul>
            </div>
          </div>
        )}
      </For>
    </article>
  )
}
