import { createHover, createPress } from "@wardic/solid"
import { createRune, createWard } from "@wardic/solid/hooks"

const growsOnHover = createRune({ whileHover: { scale: 1.05 } })
const pressesIn = createRune({ whileTap: { scale: 0.95 } })

/** One button with a ward spread on it and two sensors given to it at once, through a list of refs. */
export default function RefArrays() {
  const card = createWard(growsOnHover, pressesIn)
  const hovered = createHover()
  const pressed = createPress()
  return (
    <div class="sample-stack">
      <button class="sample-button" type="button" {...card} ref={[hovered, pressed]}>
        Press me
      </button>
      <p class="sample-flags">
        <span class={{ on: hovered() }}>Hovered</span>
        <span class={{ on: pressed() }}>Pressed</span>
      </p>
    </div>
  )
}
