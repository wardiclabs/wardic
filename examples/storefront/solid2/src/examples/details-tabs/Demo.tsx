import { Tabs } from "@kobalte/core/tabs"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import { createPart, createWard } from "@wardic/solid/hooks"
import { createMemo, createSignal, For, Loading, Show } from "solid-js"
import { product } from "~/lib/store.ts"

// A panel fades up in each time its tab is chosen.
const fadeIn = createPart({
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  transition: { type: "tween", duration: 0.2 },
})

// The piece's details, in its catalog's order: its size, its material, its care.
const TABS = ["Size", "Material", "Care"]

/**
 * A piece's details in tabs, as motion and state with no markup.
 *
 * - `tab()` is the tab chosen, and `setTab` is the tabs' own to call.
 * - `panel()` is a panel's ward, made once for each. Kobalte renders a panel only while its tab is
 *   chosen, and each time it does, the panel's element enters afresh, from its `initial`.
 * - `underline()` is the mark inside a tab, made once in each: one `layoutId` for them all, which
 *   carries it from tab to tab.
 *
 * A panel is the library's to render. Its ward is spread on it, as on an element: a ward is a `ref`
 * and a `style`, and the library hands both on to the element its part renders.
 */
export function createDetailsTabs() {
  const [tab, setTab] = createSignal("Size")
  const panel = () => createWard(fadeIn)
  const underline = () => createWard({ layoutId: "details-underline" })
  return { tab, setTab, panel, underline }
}

export default function DetailsTabs() {
  const piece = createMemo(() => product("moon-vase"))
  const details = createDetailsTabs()
  const photo = photoOf("moon-vase")
  return (
    <Loading fallback={<p class="muted">Loading the piece…</p>}>
      <article class="product-page details-tabs">
        <div class="photo">
          <img src={photo.small} srcset={srcsetOf(photo)} sizes="(max-width: 720px) 100vw, 420px" width={photo.width} height={photo.height} alt={piece().name} />
        </div>
        <div class="product-info">
          <h2 class="name">{piece().name}</h2>
          <p class="price">{formatPrice(piece().price)}</p>
          {/* Kobalte's tabs: the arrow keys, Home and End, one tab in the Tab order, and the roles. */}
          <Tabs value={details.tab()} onChange={details.setTab}>
            <Tabs.List class="tabs" aria-label="About this piece">
              <For each={TABS}>
                {(name) => {
                  // One underline, inside whichever trigger is selected.
                  const underline = details.underline()
                  return (
                    <Tabs.Trigger class="tab" value={name}>
                      {name}
                      <Show when={details.tab() === name}>
                        <span class="tab-indicator" {...underline} />
                      </Show>
                    </Tabs.Trigger>
                  )
                }}
              </For>
            </Tabs.List>
            <For each={TABS}>
              {(name, index) => {
                const panel = details.panel()
                return (
                  <Tabs.Content class="tab-panel" value={name} {...panel}>
                    {piece().details[index()]}
                  </Tabs.Content>
                )
              }}
            </For>
          </Tabs>
        </div>
      </article>
    </Loading>
  )
}
