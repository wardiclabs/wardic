import { createWard } from "~/lib/wardic.ts"
import { createEffect, createSignal } from "solid-js"

/** A button that answers hover, press and keyboard focus, and counts its taps. */
export default function Gestures() {
  const [taps, setTaps] = createSignal(0)
  // The button's ward: its motion under each gesture, and its taps, heard.
  const button = createWard({ whileHover: { scale: 1.06 }, whileTap: { scale: 0.94 }, whileFocus: { y: -2 } })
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
