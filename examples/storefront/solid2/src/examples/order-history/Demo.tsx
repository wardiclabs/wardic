import { formatDay, formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf } from "@wardic/example-storefront-shared/images"
import type { Order, Product } from "@wardic/example-storefront-shared/server"
import { createRune, createPresence, createWard, useAnimateLayout } from "@wardic/solid/hooks"
import { createMemo, createSignal, For, Loading, Show } from "solid-js"
import { wordOf } from "~/lib/words.ts"
import { orders, products } from "~/lib/store.ts"

// An order's pieces fade in once its row has started to open, and out quickly as it closes.
const fades = createRune({
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { type: "tween", duration: 0.2, delay: 0.1 } },
  exit: { opacity: 0, transition: { type: "tween", duration: 0.1 } },
})

// An order's row is a layout element: it grows as its pieces show, and moves when the list is sorted
// again. Its summary only travels.
const resizes = createRune({ layout: true })
const travels = createRune({ layout: "position" })

// Closing, an order's pieces leave the flow at once, travelling from where they're held (`pop`), so the
// row shrinks while they fade, and then they're taken off the page.
const travelsAside = createRune({ layout: "position", pop: true })
// An order open as the page loads doesn't fade in (`enter: false`).
const entersLater = createRune({ enter: false })

const SORTS = { newest: "Newest first", oldest: "Oldest first", total: "Highest total" } as const
type Sort = keyof typeof SORTS
const SORT_KEYS = Object.keys(SORTS) as ReadonlyArray<Sort>

/** `orders` in `sort`'s order: they come newest first. */
function sortedBy(orders: ReadonlyArray<Order>, sort: Sort): ReadonlyArray<Order> {
  if (sort === "oldest") return [...orders].reverse()
  if (sort === "total") return [...orders].sort((a, b) => b.total - a.total)
  return orders
}

export default function OrderHistory() {
  const history = createMemo(() => orders())
  const all = createMemo(() => products())
  const [open, setOpen] = createSignal<string>()
  const [sort, setSort] = createSignal<Sort>("newest")
  const [sorting, setSorting] = createSignal(false)
  const animateLayout = useAnimateLayout()

  // A re-sort moves the orders without resizing any, and nothing else tells them they've moved:
  // declare it, so each one animates from where it is now, inside the scrolled panel too. Its
  // promise settles once they've all landed: the list is busy until then.
  const sortBy = async (next: Sort) => {
    setSorting(true)
    await animateLayout(() => setSort(next))
    setSorting(false)
  }
  const toggle = (id: string) => {
    if (open() === id) setOpen(undefined)
    else setOpen(id)
  }
  const productOf = (id: string): Product | undefined => all().find((product) => product.id === id)

  return (
    <section class="orders-panel" aria-label="Your orders">
      <header class="orders-head">
        <h2>Your orders</h2>
        <label class="sort">
          <span>Sort</span>
          <select value={sort()} onChange={(event) => sortBy(event.currentTarget.value as Sort)}>
            <For each={SORT_KEYS}>{(key) => <option value={key}>{SORTS[key]}</option>}</For>
          </select>
        </label>
      </header>
      <Loading fallback={<p class="muted">Loading your orders…</p>}>
        {/* A scrolling panel: Wardic measures each row where it's drawn, however far the panel has
            scrolled, so opening one lower down moves the rows below it, and nothing else. */}
        <ul class="orders" aria-busy={wordOf(sorting())}>
          <For each={sortedBy(history(), sort())}>
            {(order) => {
              // Whether this order is the open one: a memo, so a row hears its own turn, not every other row's.
              const opened = createMemo(() => open() === order.id)
              const row = createWard(resizes)
              const summary = createWard(travels)
              // Its pieces are there while it's open: each opening is a new element, which their ward fades in.
              const lines = createWard(fades, travelsAside, entersLater)
              const showing = createPresence(lines, opened)
              return (
              <li class="order" {...row}>
                <button class="order-summary" {...summary} aria-expanded={wordOf(opened())} onClick={() => toggle(order.id)}>
                  <span class="order-id">{order.id}</span>
                  <span class="order-day">{formatDay(order.placedOn)}</span>
                  <span class="status" data-status={order.status}>
                    {order.status}
                  </span>
                  <span class="order-total">{formatPrice(order.total)}</span>
                </button>
                <Show when={showing()}>
                  <ul class="order-lines" {...lines}>
                    <For each={order.lines}>{(line) => <OrderLine line={line} product={productOf(line.productId)} />}</For>
                  </ul>
                </Show>
              </li>
              )
            }}
          </For>
        </ul>
      </Loading>
    </section>
  )
}

function OrderLine(props: { readonly line: Order["lines"][number]; readonly product: Product | undefined }) {
  return (
    <li>
      <img src={photoOf(props.line.productId).thumb} width="40" height="40" alt="" />
      <Show when={props.product}>{(product) => <span>{product().name}</span>}</Show>
      <span class="muted">× {props.line.quantity}</span>
    </li>
  )
}
