import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf } from "@wardic/example-storefront-shared/images"
import type { Product, Wishlist } from "@wardic/example-storefront-shared/server"
import { createDragControls, type WardicDragControls } from "@wardic/solid"
import { createRune, createReorder, createWard, createWards, type Row, type RowWard } from "@wardic/solid/hooks"
import { type Accessor, action, createEffect, createMemo, createOptimistic, createSignal, For, Loading, Show, until, untrack } from "solid-js"
import { visitorName } from "~/lib/store.ts"
import { moveInSharedWishlist, resetSharedWishlist } from "~/server/store.ts"
import { sharedWishlistFeed } from "~/server/wishlist.ts"

/** Who moved which piece last. */
type Move = NonNullable<Wishlist["lastMove"]>

// A row's motion, in runes that each do one thing. The runes a list is given are every row's, joined
// into one ward: the first says what a row calls its states, and the next two say what "held" is.

// What a row says of itself, for itself and for what follows it: "ready" under the pointer or a
// keyboard's focus, "held" while it's dragged or lifted with the keys.
const states = createRune({ whileHover: "ready", whileFocus: "ready", whileDrag: "held" })
// Held, it comes up off the list a little.
const lift = createRune({ variants: { held: { scale: 1.03 } } })
// And casts the deeper shadow, the theme's own, where it rests on the shallow one.
const shadow = createRune({ variants: { held: { "box-shadow": "var(--shadow-m)" } } })
// All of it on one quick spring: a row picked up shouldn't lag the hand.
const springy = createRune({ transition: { type: "spring", stiffness: 520, damping: 34 } })

// A row's grip follows the row: faint at rest, it shows as the row's ready, and grows as it's held.
// It names none of these itself. The row does, and the grip says what each means for it.
const handle = createRune({
  initial: false,
  animate: { opacity: 0.45, scale: 1 },
  variants: { ready: { opacity: 1 }, held: { opacity: 1, scale: 1.3 } },
})

// The line that says who moved what fades in, and the one it replaces fades out beside it.
const fade = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })

/**
 * A list everyone shares, as state with no markup: its order, and what a visitor's own hands do to it.
 *
 * - `order()` is the order to show. The store's, live: each move anyone makes, as it's made. While I
 *   hold a piece, it's everyone else's order with my piece where my hands have it: yours stays yours.
 * - `reorder(next)` is my hands' order, as a piece passes another; `hold(piece)` and `release()` are a
 *   hold's start and end, a drag's or a keyboard lift's; `drop(piece, next)` saves a move.
 * - `lastMove()` is who moved what last, `me()` is this visitor's name, and `problem()` is what the
 *   store said of a move it refused.
 */
export function createSharedWishlist() {
  // The list as the store has it, live. One call of the live source, read through one memo: the
  // server's render shows its first value, and the browser goes on with the feed.
  const source = sharedWishlistFeed()
  const server = createMemo(() => source)
  const [problem, setProblem] = createSignal<string>()
  const me = createMemo(() => visitorName())
  const lastMove = createMemo(() => server().lastMove)

  // The order the list shows when nothing is held: the store's, or my drop's while it's on its way.
  // An optimistic value: it goes back to the store's by itself once the move has landed.
  const [shown, setShown] = createOptimistic<ReadonlyArray<string>>(() => server().items)
  // The order my hands have made of the list, and the piece in my hand: from a hold's start to its end.
  const [mine, setMine] = createSignal<ReadonlyArray<string>>()
  const [held, setHeld] = createSignal<string>()

  // Another visitor's move ends a keyboard lift (a group drops a lift when its values change), and
  // saves it where it is.
  const order = () => {
    const local = mine() ?? shown()
    const id = held()
    if (id === undefined) return local
    return withHeldAt(server().items, local, id)
  }

  // A drop is a move: "put it after this one", which the store applies to its order as it is then,
  // so it means the same whatever others moved meanwhile. My order shows until the feed has it.
  const move = action(function* (id: string, values: ReadonlyArray<string>) {
    setShown(values)
    setProblem(undefined)
    const saved: Wishlist = yield moveInSharedWishlist(id, pieceBefore(values, id))
    yield until(() => server().version >= saved.version)
  })

  return {
    order,
    me,
    lastMove,
    problem,
    reorder: (next: ReadonlyArray<string>) => void setMine(next),
    hold: (id: string) => {
      setMine(untrack(order))
      setHeld(id)
    },
    drop: (id: string, values: ReadonlyArray<string>) => {
      move(id, values).catch((error: unknown) => setProblem(messageOf(error)))
    },
    release: () => {
      setMine(undefined)
      setHeld(undefined)
    },
    reset: () => resetSharedWishlist(),
  }
}

/**
 * The list's rows, as motion with no markup, for a `wishlist` to reorder.
 *
 * - `list` is the list's group: spread it on the list's element. `list.rows()` is a ward for each
 *   piece, in the order shown, dragged along the list or moved with the keys, and made of the runes
 *   above.
 * - `grip(row)` is a row's grip, made once in each row: it follows its row.
 *
 * The group tells of each hold and each reorder, and each is the wishlist's to act on: a hold's start
 * puts the piece in my hand; a reorder that changed the order is a move to save, with the piece and the
 * order it left; the hold's end, after it, lets the piece go.
 */
export function createWishRows(wishlist: ReturnType<typeof createSharedWishlist>) {
  // Each piece's drag controls, made the first time its row or its grip asks: a row is picked up by its
  // grip alone, so a press on its photo or its name doesn't drag it.
  const controls = new Map<string, WardicDragControls>()
  const controlsOf = (id: string): WardicDragControls => {
    const known = controls.get(id)
    if (known !== undefined) return known
    const made = createDragControls()
    controls.set(id, made)
    return made
  }
  // Every row's own: its drag starts from its controls, never from its own press.
  const byGrip = (row: Row<string>) => ({ dragListener: false, dragControls: controlsOf(row.item) })
  const list = createReorder({ each: wishlist.order, onReorder: wishlist.reorder }, states, lift, shadow, springy, byGrip)
  createEffect(list.when("holdStart"), (start) => wishlist.hold(start.value))
  createEffect(list.when("reorderEnd"), (end) => wishlist.drop(end.value, end.values))
  createEffect(list.when("holdEnd"), () => wishlist.release())
  const grip = (row: RowWard<string>) => createWard({ follow: row }, handle)
  // A press on a row's grip starts its row's drag.
  const dragFrom = (row: RowWard<string>) => (event: PointerEvent) => controlsOf(row.item).start(event)
  return { list, grip, dragFrom }
}

/**
 * The last move's line, as motion with no markup: a ward for the move there now, and one for the move
 * it replaced until that has faded. A move there as the page opens doesn't fade in.
 */
export function createMoveLines(last: Accessor<Move | undefined>) {
  return createWards({ value: last, initial: false }, fade)
}

const productOf = (id: string): Product | undefined => PRODUCTS.find((product) => product.id === id)

const nameOf = (id: string) => {
  const product = productOf(id)
  if (product === undefined) return id
  return product.name
}

export default function SharedWishlist() {
  const wishlist = createSharedWishlist()
  const who = (name: string) => {
    if (name === wishlist.me()) return "You"
    return name
  }

  // The list, under the page's `<Loading>`: its order reads the store.
  const List = () => {
    const rows = createWishRows(wishlist)
    return (
      <ul class="wish-list" {...rows.list}>
        <For each={rows.list.rows()}>
          {(row) => {
            const grip = rows.grip(row)
            return (
              <li class="wish" data-id={row.item} {...row}>
                <img src={photoOf(row.item).thumb} width="56" height="56" alt="" draggable="false" />
                <Show when={productOf(row.item)}>
                  {(product) => (
                    <span class="wish-text">
                      <strong>{product().name}</strong>
                      <span class="muted">{formatPrice(product().price)}</span>
                    </span>
                  )}
                </Show>
                <span class="grip" aria-hidden="true" {...grip} onPointerDown={rows.dragFrom(row)}>
                  ⋮⋮
                </span>
              </li>
            )
          }}
        </For>
      </ul>
    )
  }

  // Who moved what last, under the foot's `<Loading>`: it reads the store too.
  const Moved = () => {
    const lines = createMoveLines(wishlist.lastMove)
    return (
      <For each={lines()}>
        {(line) => (
          <p class="moved-by muted" {...line}>
            {who(line.item.by)} moved the {nameOf(line.item.productId)}.
          </p>
        )}
      </For>
    )
  }

  return (
    <div class="wishlist">
      <header class="wishlist-head">
        <p class="muted">
          Shared by everyone who opens this page.{" "}
          <Loading>
            You're <strong>{wishlist.me()}</strong>:
          </Loading>{" "}
          open it in a private window too, and rearrange it in both.
        </p>
        <button class="button quiet" onClick={wishlist.reset}>
          Put it back
        </button>
      </header>
      <Loading fallback={<p class="muted">Loading the wishlist…</p>}>
        <List />
      </Loading>
      <Loading>
        <div class="wishlist-foot">
          <Moved />
          <Show when={wishlist.problem()}>
            {(message) => (
              <p class="error-line" role="alert">
                {message()}
              </p>
            )}
          </Show>
        </div>
      </Loading>
    </div>
  )
}

/**
 * `server`'s order, with `id` just after the piece above it in `local`, or first if none is: `local`
 * itself when that's the same order. A keyboard lift ends when the group's values change to any
 * other array than the one it handed out (ADR-0037), so an unchanged order must be the same array.
 */
function withHeldAt(server: ReadonlyArray<string>, local: ReadonlyArray<string>, id: string): ReadonlyArray<string> {
  const others = server.filter((one) => one !== id)
  const above = local
    .slice(0, local.indexOf(id))
    .filter((one) => others.includes(one))
    .at(-1)
  const merged = placedAfter(others, above, id)
  if (sameOrder(merged, local)) return local
  return merged
}

/** `others` with `id` just after `above`, or first without one. */
function placedAfter(others: ReadonlyArray<string>, above: string | undefined, id: string): ReadonlyArray<string> {
  if (above === undefined) return [id, ...others]
  const at = others.indexOf(above) + 1
  return [...others.slice(0, at), id, ...others.slice(at)]
}

function sameOrder(a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean {
  return a.length === b.length && a.every((one, i) => one === b[i])
}

/** The piece just before `id` in `values`, or `null` when it's first. */
function pieceBefore(values: ReadonlyArray<string>, id: string): string | null {
  const index = values.indexOf(id)
  if (index <= 0) return null
  return values[index - 1] as string
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
