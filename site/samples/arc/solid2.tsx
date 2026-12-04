import { arc } from "@wardic/solid"
import { createRune, createWard } from "@wardic/solid/hooks"
import { createSignal } from "solid-js"

// One arc, made once with its rune: with no `direction`, each trip keeps to the same side of the screen.
const tossed = createRune({ transition: { path: arc({ strength: 0.6 }), duration: 0.7, ease: "easeInOut" } })

/** A ball tossed across along a curve, and back. */
export default function Arc() {
  const [across, setAcross] = createSignal(false)
  const ball = createWard({ animate: () => ({ x: across() ? 240 : 0 }) }, tossed)
  return (
    <div class="sample-stack">
      <button class="sample-button" onClick={() => setAcross(!across())}>
        Toss
      </button>
      <div class="sample-track">
        <div class="sample-ball" {...ball} />
      </div>
    </div>
  )
}
