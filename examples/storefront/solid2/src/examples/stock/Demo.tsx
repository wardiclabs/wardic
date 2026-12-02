import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { photoOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createRune, createWard } from "@wardic/solid/hooks"
import { type Accessor, createMemo, createSignal, For, isPending, Loading, Show } from "solid-js"
import { wordOf } from "~/lib/words.ts"
import { stock } from "~/lib/store.ts"

/** When the stock is counted: now, or after the next delivery. */
type When = "now" | "delivery"

/** A shelf holds eight of a piece: a full meter. */
const SHELF = 8

const PIECES = PRODUCTS.filter((product) => ["blossom-jar", "bottle-vase", "tulip-bowl", "lagoon-vase"].includes(product.id))

const FILL = { type: "spring", stiffness: 140, damping: 22 } as const

/** A meter's bar: it fills from empty to `level`, a share from 0 to 1, on a spring. One for each meter. */
const fills = (level: Accessor<number>) => createRune({ initial: { scaleX: 0 }, animate: () => ({ scaleX: level() }), transition: FILL })

export default function Stock() {
  const [when, setWhen] = createSignal<When>("now")
  // Each piece's count, from the store: an async memo, so what reads it waits for it. Under
  // `<Loading>` the meters wait as a skeleton for the first count; a later one keeps the bars where
  // they are until it lands.
  const levels = createMemo(() => stock(when()))
  return (
    <div class="stock">
      <div class="stock-head">
        <div class="segmented" role="group" aria-label="When">
          <button aria-pressed={wordOf(when() === "now")} onClick={() => setWhen("now")}>
            Now
          </button>
          <button aria-pressed={wordOf(when() === "delivery")} onClick={() => setWhen("delivery")}>
            After the delivery
          </button>
        </div>
      </div>
      <Loading fallback={<Skeleton />}>
        <p class="stock-status muted" aria-live="polite">
          <Show when={isPending(() => levels())} fallback="The store's count">
            Checking the store…
          </Show>
        </p>
        <ul class="stock-list">
          <For each={PIECES}>{(piece) => <StockRow piece={piece} left={() => levels()[piece.id] ?? 0} />}</For>
        </ul>
      </Loading>
    </div>
  )
}

function StockRow(props: { readonly piece: Product; readonly left: () => number }) {
  // One meter a row: its bar fills to the piece's share of a shelf.
  const share = createMemo(() => props.left() / SHELF)
  const fill = createWard(fills(share))
  return (
    <li class="stock-row">
      <img src={photoOf(props.piece.id).thumb} width="48" height="48" alt="" />
      <span class="name">{props.piece.name}</span>
      <span class="meter">
        <span class="meter-fill" {...fill} />
      </span>
      {/* "filling…" while the bar's on its way, by its own word (`animating()`), then the count once it lands. */}
      <span class="stock-label">
        <Show when={fill.animating()} fallback={`✓ ${props.left()} left`}>
          filling…
        </Show>
      </span>
    </li>
  )
}

function Skeleton() {
  return (
    <ul class="stock-list" aria-busy="true">
      <For each={PIECES}>
        {() => (
          <li class="stock-row">
            <span class="skeleton stock-skeleton-photo" />
            <span class="skeleton stock-skeleton-line" />
          </li>
        )}
      </For>
    </ul>
  )
}
