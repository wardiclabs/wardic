import { domAnimation, layout } from "@wardic/solid"
import { elements, makeWard, Presence } from "@wardic/solid/hooks"
import { createSignal, For } from "solid-js"

// This page lays out: its own Wardic instance brings `layout`, so pages that don't never load it.
const { w } = makeWard({ features: [domAnimation, layout], elements })

/** Chips that pop in and out: each plays its `exit` before it goes, and the rest close the gap. */
export default function Chips() {
  const [chips, setChips] = createSignal([1, 2, 3])
  let next = 4
  const add = () => setChips((all) => [...all, next++])
  const remove = (chip: number) => setChips((all) => all.filter((one) => one !== chip))
  return (
    <div class="sample-stack">
      <button class="sample-button" onClick={add}>
        Add
      </button>
      <ul class="sample-chips">
        {/* pop takes a leaving chip out of the row at once, so the rest move up as it goes. */}
        <Presence pop>
          <For each={chips()}>
            {(chip) => (
              <w.li class="sample-chip" layout initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }}>
                <button aria-label={`Remove ${chip}`} onClick={() => remove(chip)}>
                  {chip} ×
                </button>
              </w.li>
            )}
          </For>
        </Presence>
      </ul>
    </div>
  )
}
