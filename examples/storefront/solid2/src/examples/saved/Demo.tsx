import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createPart, createWard, createWards, type RowWard } from "@wardic/solid/hooks"
import { type Accessor, action, createMemo, createOptimisticStore, createSignal, For, onFlush, Show } from "solid-js"
import { arrivalTwin, useArrivals } from "~/lib/arrivals.tsx"
import { useReducedMotion } from "~/lib/preferences.tsx"
import { addToCart } from "~/server/store.ts"

const SAVED = PRODUCTS.filter((product) => ["bottle-vase", "tulip-bowl", "painted-jug", "cut-carafe"].includes(product.id))

// A row's motion, in parts that each do one thing. The parts a list is given are every row's, joined
// into one ward.

// What a row says of itself, for what follows it: "away" before it's there, "here" once it is.
const named = createPart({ initial: "away", animate: "here" })
// Here, it's whole. It has no "away" of its own: a row that comes back is there at once, so its photo,
// flying home from the cart, is never dimmed by it.
const whole = createPart({ variants: { here: { opacity: 1 } } })
// What follows it comes one after the other.
const oneByOne = createPart({ followers: { stagger: 0.06 } })
// It keeps its place by layout: when a row above it goes, it moves up to close the gap.
const settles = createPart({ layout: true })
// On a spring, so the rows close up softly.
const closesUp = createPart({ transition: { layout: { type: "spring", visualDuration: 0.4, bounce: 0.15 } } })
// Leaving, it steps out of the list at once, held where it was: the gap closes while it goes.
const stepsOut = createPart({ pop: true })
// And it fades as it goes, moved or removed.
const fades = createPart({ exit: { opacity: 0, transition: { type: "tween", duration: 0.22, ease: "easeOut" } } })

// A row's words and its buttons follow it in. They name no state themselves: the row does, and this
// says what each means for them.
const comesIn = createPart({
  variants: { away: { opacity: 0, x: 12 }, here: { opacity: 1, x: 0 } },
  transition: { type: "spring", visualDuration: 0.35, bounce: 0 },
})

// A photo the store sent back comes home from the cart on a spring.
const homing = createPart({ transition: { layout: { type: "spring", visualDuration: 0.5, bounce: 0.18 } } })

// "Move to cart" gives under a press, and springs back.
const gives = createPart({ whileTap: { scale: 0.96 } })
const snappy = createPart({ transition: { type: "spring", stiffness: 520, damping: 30 } })

/**
 * The pieces saved for later, as state with no markup.
 *
 * - `pieces()` is what the list shows: the pieces still saved, less any on their way to the cart. A
 *   move takes its piece out at once, an optimistic write; if the store refuses it, Solid drops the
 *   write as the action settles, and the piece comes back. Quick moves don't trip over each other.
 * - `move(piece)` moves one to the cart, `remove(piece)` takes one off the list, and `restore()` saves
 *   them all again. `empty()` is whether none is left.
 * - `failure()` is what the store said of a move it refused.
 *
 * A move also tells the shell's arrivals: the piece's photo has a twin in the cart button from then
 * on, and none if the store refuses.
 */
export function createSaved() {
  // The pieces still saved: what the list settles on once a move has landed.
  const [kept, setKept] = createSignal<ReadonlyArray<Product>>(SAVED)
  const [saved, setSaved] = createOptimisticStore<Array<Product>>(() => [...kept()], [])
  const [failure, setFailure] = createSignal<string>()
  // The system's setting, or the header's switch.
  const reduced = useReducedMotion()
  const { arrive, recall } = useArrivals()

  const without = (piece: Product) => (list: ReadonlyArray<Product>) => list.filter((one) => one.id !== piece.id)
  const moveToCart = action(function* (piece: Product) {
    setSaved(without(piece))
    yield addToCart(piece.id, 1)
    setKept(without(piece))
  })
  // A click: the move takes its piece out, then its photo's twin appears in the cart button, and
  // Wardic flies the photo there from the row it left (under reduced motion, nothing flies). The
  // twin's write comes after the click's flush, the row's leave: an update of its own, it doesn't wait
  // with the action for the store (#618, S4: `onFlush`, not `flush(fn)`). A piece already on its way,
  // its leaving row clicked again, is left alone.
  const move = (piece: Product) => {
    if (!saved.some((one) => one.id === piece.id)) return
    setFailure(undefined)
    moveToCart(piece).catch((error: unknown) => {
      // Refused: its piece is back, and its twin leaves the cart button, its photo flying back.
      recall(piece.id)
      setFailure(`${piece.name} wasn't moved: ${messageOf(error)}`)
    })
    if (!reduced()) onFlush(() => arrive({ id: piece.id, src: photoOf(piece.id).small }))
  }

  return {
    pieces: () => saved,
    empty: () => saved.length === 0,
    failure,
    move,
    remove: (piece: Product) => void setKept(without(piece)),
    restore: () => void setKept(SAVED),
  }
}

/**
 * The list's rows, as motion with no markup.
 *
 * - `rows()` is a ward for each piece, made of the parts above. One that leaves stays in it until it
 *   has faded, stepped out of the list, so the rows below close the gap while it goes. The rows the
 *   page opens with have no entrance.
 * - `photo(row)` is a row's photo, the twin of the one in the cart button: moved to the cart, the one
 *   there flies from it; sent back, it flies home from there.
 * - `words(row)` is what follows a row in: its words, then its buttons.
 * - `press()` is a button that gives under a press.
 */
export function createSavedRows(pieces: Accessor<ReadonlyArray<Product>>) {
  const rows = createWards({ each: pieces, key: (piece) => piece.id, initial: false }, named, whole, oneByOne, settles, closesUp, stepsOut, fades)
  const photo = (row: RowWard<Product>) => createWard(arrivalTwin(() => row.item.id), homing)
  const words = (row: RowWard<Product>) => createWard({ follow: row }, comesIn)
  const press = () => createWard(gives, snappy)
  return { rows, photo, words, press }
}

export default function SavedForLater() {
  const saved = createSaved()
  const list = createSavedRows(saved.pieces)

  return (
    <div class="saved">
      <ul class="saved-list">
        <For each={list.rows()}>
          {(row) => {
            // The row's piece is the store's, so its photo is read where it's followed (#460).
            const photo = createMemo(() => photoOf(row.item.id))
            const twin = list.photo(row)
            const text = list.words(row)
            const actions = list.words(row)
            const press = list.press()
            return (
              <li class="saved-row" {...row}>
                <div class="photo" {...twin}>
                  <img src={photo().small} srcset={srcsetOf(photo())} sizes="72px" width={photo().width} height={photo().height} alt={row.item.name} />
                </div>
                <div class="saved-text" {...text}>
                  <span class="name">{row.item.name}</span>
                  <span class="price">{formatPrice(row.item.price)}</span>
                </div>
                <div class="saved-actions" {...actions}>
                  <button class="button accent" {...press} onClick={() => saved.move(row.item)}>
                    Move to cart
                  </button>
                  <button class="button quiet" onClick={() => saved.remove(row.item)}>
                    Remove
                  </button>
                </div>
              </li>
            )
          }}
        </For>
      </ul>
      <Show when={saved.empty()}>
        <p class="saved-empty muted">
          Nothing saved for later.{" "}
          <button class="button quiet" onClick={saved.restore}>
            Save them again
          </button>
        </p>
      </Show>
      <Show when={saved.failure()}>
        {(message) => (
          <p class="error-line" role="alert">
            {message()}
          </p>
        )}
      </Show>
    </div>
  )
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
