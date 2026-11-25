import type { JSX } from "@solidjs/web"
import { createPart, createWard, createWards } from "@wardic/solid/hooks"
import { type Accessor, children, createMemo, createSignal, For, Show } from "solid-js"
import { useReducedMotion } from "~/lib/preferences.tsx"

const METHODS = [
  { id: "standard", label: "Standard", line: "Arrives in 3 to 5 days", cost: "Free" },
  { id: "express", label: "Express", line: "Arrives tomorrow before noon", cost: "$12" },
  { id: "collect", label: "Collect", line: "Ready at the studio in an hour", cost: "Free" },
] as const

type Method = (typeof METHODS)[number]

// The estimate that comes slides in from the side you moved to, and the one that goes leaves by the
// other. Both read which way from the one `custom`, each as it moves.
const slide = createPart({
  variants: {
    enter: (way: number) => ({ x: way * 28, opacity: 0 }),
    rest: { x: 0, opacity: 1 },
    exit: (way: number) => ({ x: way * -28, opacity: 0 }),
  },
  initial: "enter",
  animate: "rest",
  exit: "exit",
})

// It travels on a spring and fades on a short tween, so it's legible before it has stopped.
const soft = createPart({
  transition: {
    x: { type: "spring", stiffness: 380, damping: 32 },
    opacity: { type: "tween", duration: 0.18 },
  },
})

// The mark behind the chosen method glides to the next on a spring of its own.
const GLIDE = { layout: { type: "spring", stiffness: 420, damping: 34 } } as const

/**
 * A slot's contents, as motion with no markup. `current` is the one element someone else puts there,
 * and swaps for another: this gives a ward for the element showing, and one for the element it took
 * the place of until that has gone, out of the flow so the new one is in place at once (`pop`). Each
 * ward goes on its own element (`subject`), and both read `way`, the side the change went to. The one
 * there as the page opens has no entrance.
 */
export function createSwap(current: Accessor<JSX.Element>, way: Accessor<number>) {
  return createWards({ value: current, initial: false }, (row) => ({ subject: row.item }), slide, soft, { custom: way, pop: true })
}

/** A slot for one element at a time: swapped for another, the old one leaves as the new one comes, `way`'s way. */
function Swap(props: { readonly way: number; readonly children?: JSX.Element }) {
  // Resolved once: reading it is what makes the element.
  const current = children(() => props.children)
  const way = createMemo(() => props.way)
  const rows = createSwap(current, way)
  // Each element as it is, with nothing around it. In a fragment, so its item is read where it's followed.
  return <For each={rows()}>{(row) => <>{row.item}</>}</For>
}

/**
 * A delivery method chosen, as motion and state with no markup.
 *
 * - `chosen()` is the method, and `choose(method)` picks another.
 * - `way()` is which way the choice moved along the methods, +1 or -1: the estimate slides that way.
 *   None under reduced motion, where the estimates cross-fade in place.
 * - `mark()` is the mark behind a method, made once in each: one `layoutId` for them all, which carries
 *   it from the method left to the one chosen.
 */
export function createDelivery() {
  const [chosen, setChosen] = createSignal<Method>(METHODS[0])
  const [direction, setDirection] = createSignal(1)
  const reduced = useReducedMotion()
  const way = createMemo(() => direction() * Number(!reduced()))
  const choose = (method: Method) => {
    if (method === chosen()) return
    setDirection(Math.sign(METHODS.indexOf(method) - METHODS.indexOf(chosen())))
    setChosen(method)
  }
  // `layoutCrossfade: false`: the mark keeps its own opacity as it takes over. Left to crossfade, it
  // faded in from nothing while it travelled, the last one being off the page already, and the
  // methods flashed bare between two choices.
  const mark = () => createWard({ layoutId: "delivery-method", layoutCrossfade: false, transition: GLIDE })
  return { chosen, choose, way, mark }
}

export default function DeliveryEstimate() {
  const delivery = createDelivery()

  return (
    <div class="delivery">
      <div class="segmented" role="group" aria-label="Delivery method">
        <For each={METHODS}>
          {(method) => {
            // One mark, behind whichever method is chosen.
            const mark = delivery.mark()
            return (
              <button aria-pressed={String(delivery.chosen() === method) as "true" | "false"} onClick={() => delivery.choose(method)}>
                <Show when={delivery.chosen() === method}>
                  <span class="segmented-mark" {...mark} />
                </Show>
                <span class="segmented-label">{method.label}</span>
              </button>
            )
          }}
        </For>
      </div>
      <div class="estimate-slot" aria-live="polite">
        {/* The estimate is this page's to write, a new element for each method. The slot only moves it. */}
        <Swap way={delivery.way()}>
          <Show when={delivery.chosen()} keyed>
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
