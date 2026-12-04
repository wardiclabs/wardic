import { createReorder, createWard } from "@wardic/solid/hooks"
import { createSignal, For } from "solid-js"

/** A list to put in order: drag a row, or focus it and lift it with Space, then use the arrows. */
export default function Shelf() {
  const [rows, setRows] = createSignal(["Bowls", "Plates", "Cups", "Jugs"])
  // The order is the app's: the list hands each new one back as a row crosses another.
  const list = createReorder({ each: rows, onReorder: setRows })
  return (
    <ul class="sample-list sample-reorder" {...list}>
      <For each={rows()}>
        {(name) => {
          // Each row's behaviour: its drag along the list, its keyboard lift, and its move to its place.
          const row = createWard(list.item(name))
          return (
            <li class="sample-row" {...row}>
              {name}
            </li>
          )
        }}
      </For>
    </ul>
  )
}
