import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createRune, createPresence, createWard } from "@wardic/solid/hooks"
import { createMemo, createSignal, For, Loading, Match, Show, Switch } from "solid-js"
import { wordOf } from "~/lib/words.ts"
import { product } from "~/lib/store.ts"

const TABS = ["Description", "Details", "Delivery"] as const
type Tab = (typeof TABS)[number]

// The panel that's going fades up and out, then the next fades up in.
const fadesUp = createRune({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { type: "tween", duration: 0.18 },
})

// The panel there as the page opens doesn't fade in (`enter: false`); each one after it does.
const entersLater = createRune({ enter: false })

// The mark under a tab: one `layoutId` for every tab's, which carries it from tab to tab.
const indicates = createRune({ layoutId: "tab-indicator" })

export default function ProductTabs() {
  const piece = createMemo(() => product("lagoon-vase"))
  const [tab, setTab] = createSignal<Tab>("Description")
  const photo = photoOf("lagoon-vase")
  // The panel, and its presence's: `shown()` is the tab on the page, one at a time, so the last panel
  // leaves before the next enters.
  const panel = createWard(fadesUp, entersLater)
  const shown = createPresence(panel, tab)
  return (
    <Loading fallback={<p class="muted">Loading the piece…</p>}>
      <article class="product-page">
        <div class="photo">
          <img src={photo.small} srcset={srcsetOf(photo)} sizes="(max-width: 720px) 100vw, 420px" width={photo.width} height={photo.height} alt={piece().name} />
        </div>
        <div class="product-info">
          <h2 class="name">{piece().name}</h2>
          <p class="price">{formatPrice(piece().price)}</p>
          <div class="tabs" role="tablist" aria-label="About this piece">
            <For each={TABS}>
              {(name) => {
                // One indicator, under whichever tab is selected.
                const indicator = createWard(indicates)
                return (
                  <button class="tab" role="tab" aria-selected={wordOf(tab() === name)} aria-controls="piece-panel" onClick={() => setTab(name)}>
                    {name}
                    <Show when={tab() === name}>
                      <span class="tab-indicator" {...indicator} />
                    </Show>
                  </button>
                )
              }}
            </For>
          </div>
          <div class="tab-panel" id="piece-panel" role="tabpanel" aria-label={tab()}>
            <Show when={shown()} keyed>
              {(showing) => (
                <div {...panel}>
                  <PanelFor tab={showing} piece={piece()} />
                </div>
              )}
            </Show>
          </div>
        </div>
      </article>
    </Loading>
  )
}

function PanelFor(props: { readonly tab: Tab; readonly piece: Product }) {
  return (
    <Switch>
      <Match when={props.tab === "Description"}>
        <p>{props.piece.description}</p>
      </Match>
      <Match when={props.tab === "Details"}>
        <ul class="details">
          <For each={props.piece.details}>{(detail) => <li>{detail}</li>}</For>
        </ul>
      </Match>
      <Match when={props.tab === "Delivery"}>
        <p>Ships in two to three working days, wrapped in recycled paper. Delivery is free over $100, and you can return a piece within 30 days, unused and in its box.</p>
      </Match>
    </Switch>
  )
}
