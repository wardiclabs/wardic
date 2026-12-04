import { createRune, createWard } from "@wardic/solid/hooks"
import { createSignal, For, Show } from "solid-js"

const TABS = ["Bowls", "Plates", "Cups"]

// Every tab's underline has the same `layoutId`, so the one that's drawn flies from where the last one was.
const flies = createRune({ layoutId: "underline" })

function Underline() {
  const underline = createWard(flies)
  return <span class="sample-underline" {...underline} />
}

/** Tabs with one underline, which flies to the tab that's picked. */
export default function Tabs() {
  const [picked, setPicked] = createSignal("Bowls")
  return (
    <div class="sample-tabs" role="tablist" aria-label="Shelves">
      <For each={TABS}>
        {(name) => (
          <button class="sample-tab" role="tab" aria-selected={picked() === name ? "true" : "false"} onClick={() => setPicked(name)}>
            {name}
            <Show when={picked() === name}>
              <Underline />
            </Show>
          </button>
        )}
      </For>
    </div>
  )
}
