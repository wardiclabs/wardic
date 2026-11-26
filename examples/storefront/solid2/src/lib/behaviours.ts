/**
 * Behaviours a ward takes as a rune, beside its motion: what's done for as long as its Subject is on
 * show. Each is a rune's `ref`, so it's listed where the ward is made, among the runes that move it.
 */
import { createRune } from "@wardic/solid/hooks"

/**
 * Escape calls `close`, wherever the focus is, while the ward that takes this is on show.
 *
 * A rune's `ref` runs once its Subject is on the page and is undone once it has gone, so the page
 * listens for the key only while there's something to close. It listens on the window, and so has no
 * use for the Subject it's handed: a key reaches the window after the page's own handlers have had it.
 */
export const closesOnEscape = (close: () => void) =>
  createRune({
    ref: () => {
      const onKey = (event: KeyboardEvent) => {
        if (event.key === "Escape") close()
      }
      window.addEventListener("keydown", onKey)
      return () => window.removeEventListener("keydown", onKey)
    },
  })
