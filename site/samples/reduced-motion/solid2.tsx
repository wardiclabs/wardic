import { createReducedMotion } from "@wardic/solid"
import { createConfigScope, createRune, createWard } from "@wardic/solid/hooks"
import { createSignal, For } from "solid-js"

const SETTINGS = ["user", "always", "never"] as const

const slow = createRune({ transition: { duration: 0.8, ease: "easeInOut" } })

/** One move under each setting: under reduced motion the box jumps across, and still fades. */
export default function ReducedMotion() {
  const [setting, setSetting] = createSignal<(typeof SETTINGS)[number]>("always")
  const [moved, setMoved] = createSignal(false)
  // The visitor's own setting, as their system gives it.
  const prefers = createReducedMotion()
  // The setting for the wards it's given to: followed as it changes, from the next animation on.
  const motion = createConfigScope({ reducedMotion: setting })
  // Across and faded, or back.
  const movesAndFades = createRune({ animate: () => ({ x: moved() ? 160 : 0, opacity: moved() ? 0.4 : 1 }) })
  const box = createWard(motion, movesAndFades, slow)
  return (
    <div class="sample-stack">
      <div class="sample-tabs" role="group" aria-label="reducedMotion">
        <For each={SETTINGS}>
          {(value) => (
            <button class="sample-tab" aria-pressed={setting() === value ? "true" : "false"} onClick={() => setSetting(value)}>
              {value}
            </button>
          )}
        </For>
      </div>
      <button class="sample-button" onClick={() => setMoved(!moved())}>
        Move
      </button>
      <div class="sample-box" {...box}>
        box
      </div>
      <p class="sample-note">Your system {prefers() ? "asks" : "doesn't ask"} for reduced motion.</p>
    </div>
  )
}
