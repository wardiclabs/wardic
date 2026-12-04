import { stagger } from "@wardic/solid"
import { createRune, createWard } from "@wardic/solid/hooks"
import { createSignal, For } from "solid-js"

const ITEMS = ["Vases", "Bowls", "Plates", "Jugs"]

// The list names a variant, and times the items that follow it: in from the first, out from the last.
const spacesItsItems = createRune({
  variants: {
    open: { followers: { delay: stagger(0.07) } },
    closed: { followers: { delay: stagger(0.05, { from: "last" }) } },
  },
})
// Each item's own target for each of the list's names.
const slidesIn = createRune({
  variants: {
    open: { opacity: 1, x: 0 },
    closed: { opacity: 0, x: -24 },
  },
})

export default function Variants() {
  const [open, setOpen] = createSignal(true)
  const list = createWard({ initial: "closed", animate: () => (open() ? "open" : "closed") }, spacesItsItems)
  return (
    <div class="sample-stack">
      <button class="sample-button" onClick={() => setOpen(!open())}>
        {open() ? "Close" : "Open"}
      </button>
      <ul class="sample-list" {...list}>
        <For each={ITEMS}>
          {(name) => {
            // Each item follows the list, written out beside it.
            const item = createWard({ follow: list }, slidesIn)
            return (
              <li class="sample-item" {...item}>
                {name}
              </li>
            )
          }}
        </For>
      </ul>
    </div>
  )
}
