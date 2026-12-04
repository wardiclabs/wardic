import { createRune, createWard } from "@wardic/solid/hooks"
import { createEffect, createSignal } from "solid-js"

// What the button does under each gesture, one rune each.
const growsOnHover = createRune({ whileHover: { scale: 1.06 } })
const pressesIn = createRune({ whileTap: { scale: 0.94 } })
const risesOnFocus = createRune({ whileFocus: { y: -2 } })

/** A button that answers hover, press and keyboard focus, and counts its taps. */
export default function Gestures() {
  const [taps, setTaps] = createSignal(0)
  const button = createWard(growsOnHover, pressesIn, risesOnFocus)
  // Its taps, heard on its ward.
  createEffect(button.when("tap"), () => {
    setTaps((count) => count + 1)
  })
  return (
    <div class="sample-stack">
      <button class="sample-button" {...button}>
        Tap me
      </button>
      <p class="sample-note">Tapped {taps()} times</p>
    </div>
  )
}
