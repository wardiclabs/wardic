import { createWard } from "@wardic/solid/hooks"

/** A card that rises into place as it mounts, and lifts under the pointer. */
export default function Enter() {
  const card = createWard({
    initial: { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0 },
    whileHover: { y: -4, scale: 1.02 },
    transition: { type: "spring", stiffness: 260, damping: 22 },
  })
  return (
    <div class="sample-card" {...card}>
      Hello, Wardic
    </div>
  )
}
