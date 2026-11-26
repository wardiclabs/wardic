import { formatDay, formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf } from "@wardic/example-storefront-shared/images"
import type { Order, Product } from "@wardic/example-storefront-shared/server"
import { createRune, createPresence, createWard, useAnimateLayout } from "@wardic/solid/hooks"
import { type Accessor, createMemo, createSignal, For, Loading, Show } from "solid-js"
import { orders, products } from "~/lib/store.ts"

// An order's pieces fade in once its row has started to open, and out quickly as it closes.
const reveal = createRune({
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { type: "tween", duration: 0.2, delay: 0.1 } },
  exit: { opacity: 0, transition: { type: "tween", duration: 0.1 } },
})

/**
 * One order's motion, with no markup, for whether it's `open`. Spread `row` on the order, `summary` on
 * its button and `lines` on its pieces, rendered while `showing()` says so, in a `<Show>`. The row is a
 * layout element: it grows as its pieces show, and moves when the list is sorted again. Its pieces are
 * there while it's open (`createPresence`): each opening is a new element, which their ward fades in
 * where it is. Closing, they leave the flow at once (`pop`), so the row shrinks while they fade, and
 * then they're taken off the page. An order open as the page loads doesn't fade in (`enter: false`).
 */
export function createOrderRow(open: Accessor<boolean>) {
  const pieces = createWard(reveal, { pop: true, layout: "position", enter: false })
  return {
    row: createWard({ layout: true }),
    summary: createWard({ layout: "position" }),
    lines: pieces,
    showing: createPresence(pieces, open),
  }
}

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
        <ul class="orders" aria-busy={String(sorting()) as "true" | "false"}>
          <For each={sortedBy(history(), sort())}>
            {(order) => {
              // Whether this order is the open one: a memo, so a row hears its own turn, not every other row's.
              const opened = createMemo(() => open() === order.id)
              const motion = createOrderRow(opened)
              return (
              <li class="order" {...motion.row}>
                <button class="order-summary" {...motion.summary} aria-expanded={String(opened()) as "true" | "false"} onClick={() => toggle(order.id)}>
                  <span class="order-id">{order.id}</span>
                  <span class="order-day">{formatDay(order.placedOn)}</span>
                  <span class="status" data-status={order.status}>
                    {order.status}
                  </span>
                  <span class="order-total">{formatPrice(order.total)}</span>
                </button>
                <Show when={motion.showing()}>
                  <ul class="order-lines" {...motion.lines}>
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
