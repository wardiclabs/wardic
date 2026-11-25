import type { JSX } from "@solidjs/web"
import { createPart, createWards } from "@wardic/solid/hooks"
import { type Accessor, children, createSignal, For, Show } from "solid-js"

const METHODS = [
  { id: "standard", label: "Standard", line: "Arrives in 3 to 5 days", cost: "Free" },
  { id: "express", label: "Express", line: "Arrives tomorrow before noon", cost: "$12" },
  { id: "collect", label: "Collect", line: "Ready at the studio in an hour", cost: "Free" },
] as const

type Method = (typeof METHODS)[number]

// The new estimate rises in as the old one goes on up and out.
const turn = createPart({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { type: "tween", duration: 0.2 },
})

/**
 * A slot's contents, as motion with no markup. `current` is the one element someone else puts there,
 * and swaps for another: this gives a ward for the element showing, and one for the element it took
 * the place of until that has gone, out of the flow so the new one is in place at once (`pop`). Each
 * ward goes on its own element (`subject`). The one there as the page opens has no entrance.
 */
export function createSwap(current: Accessor<JSX.Element>) {
  return createWards({ value: current, initial: false }, (row) => ({ subject: row.item }), turn, { pop: true })
}

/** A slot for one element at a time: swapped for another, the old one leaves as the new one comes. */
function Swap(props: { readonly children?: JSX.Element }) {
  // Resolved once: reading it is what makes the element.
  const current = children(() => props.children)
  const rows = createSwap(current)
  // Each element as it is, with nothing around it. In a fragment, so its item is read where it's followed.
  return <For each={rows()}>{(row) => <>{row.item}</>}</For>
}

export default function DeliveryEstimate() {
  const [chosen, setChosen] = createSignal<Method>(METHODS[0])

  return (
    <div class="delivery">
      <div class="segmented" role="group" aria-label="Delivery method">
        <For each={METHODS}>
          {(method) => (
            <button aria-pressed={String(chosen() === method) as "true" | "false"} onClick={() => setChosen(method)}>
              {method.label}
            </button>
          )}
        </For>
      </div>
      <div class="estimate-slot" aria-live="polite">
        {/* The estimate is this page's to write, a new element for each method. The slot only moves it. */}
        <Swap>
          <Show when={chosen()} keyed>
            {(method) => (
              <p class="estimate">
                <strong>{method.line}</strong> <span class="muted">{method.cost}</span>
              </p>
            )}
          </Show>
        </Swap>
      </div>
    </div>
  )
}
