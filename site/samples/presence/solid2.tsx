import { createRune, createWards } from "@wardic/solid/hooks"
import { createSignal, For } from "solid-js"

// Each chip grows in from small, and shrinks out the same way.
const popsIn = createRune({ initial: { opacity: 0, scale: 0.6 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 0.6 } })
// A leaving chip is taken out of the row at once, and the rest move up into its place as it goes.
const closesTheGap = createRune({ pop: true, layout: true })

/** Chips that pop in and out: each plays its `exit` before it goes, and the rest close the gap. */
export default function Chips() {
  const [chips, setChips] = createSignal([1, 2, 3])
  let next = 4
  const add = () => setChips((all) => [...all, next++])
  const remove = (chip: number) => setChips((all) => all.filter((one) => one !== chip))
  // A ward for each chip: one that leaves the list stays among the rows until its exit has played.
  const rows = createWards(chips, popsIn, closesTheGap)
  return (
    <div class="sample-stack">
      <button class="sample-button" onClick={add}>
        Add
      </button>
      <ul class="sample-chips">
        <For each={rows()}>
          {(row) => (
            <li class="sample-chip" {...row}>
              <button aria-label={`Remove ${row.item}`} onClick={() => remove(row.item)}>
                {row.item} ×
              </button>
            </li>
          )}
        </For>
      </ul>
    </div>
  )
}
