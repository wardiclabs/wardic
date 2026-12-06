/**
 * Behaviours a ward takes as a rune, beside its motion: what its Subject is, in a rune's `props`, and
 * what's done for as long as it's on show, in a rune's `ref`. Each is listed where the ward is made,
 * among the runes that move it.
 */
import { createRune } from "@wardic/solid/hooks"

/**
 * What says its Subject is a dialog that takes the page over, to a screen reader: its role, and that
 * what's behind it is out of reach. Set through its ward's spread, so they're its element's own
 * attributes as it's rendered; what names it (`aria-label`) stays in the markup, with its content.
 */
export const dialog = createRune({ props: { role: "dialog", "aria-modal": "true" } })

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

/**
 * Its Subject's size, for as long as it's on show: `onSize` is handed the Subject as it's first drawn
 * and each time its box changes, and reads what it needs of it (`clientWidth`, `offsetWidth`).
 *
 * A rune's `ref` starts the watch once its Subject is on the page and ends it once it has gone, so a
 * hook that sizes something to an element gives this rune, made of its own setter, where it would
 * otherwise take the element and watch it from the component.
 */
export const measured = (onSize: (subject: HTMLElement) => void) =>
  createRune({
    ref: (subject: HTMLElement) => {
      const observer = new ResizeObserver(() => onSize(subject))
      observer.observe(subject)
      return () => observer.disconnect()
    },
  })

/**
 * Out of reach while it leaves: its Subject is `inert` from the moment its ward starts to go until it
 * has gone, so what's sliding away takes no click and no focus. A function rune, since it reads the
 * ward it's part of: `ward.exiting()` is true for just that long.
 */
export const inertAsItLeaves = createRune((ward) => ({ props: { inert: ward.exiting } }))

/**
 * The focus, for as long as its Subject is on show: it's moved there as it comes, and handed back to
 * what had it once it has gone, so a dialog opened by a key or a click leaves the visitor where they
 * were. Its Subject takes the focus without being a tab stop (`tabindex="-1"`), and neither move
 * scrolls the page.
 */
export const holdsFocus = createRune({
  props: { tabindex: "-1" },
  ref: (subject) => {
    const before = document.activeElement
    subject.focus({ preventScroll: true })
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true })
    }
  },
})

/**
 * A dialog that Escape closes: what it's said to be ({@link dialog}) and what it does
 * ({@link closesOnEscape}), in one rune, for a ward that's the dialog's own and ends as the dialog
 * goes. Where the dialog's ward is a follower of what comes and goes, with no end of its own, each
 * half goes on its own ward: `closesOnEscape` on the one that's shown and taken away, `dialog` on the
 * one the dialog's element is spread from.
 *
 * The two share no key, so one config holds both. Two runes that shared one would join on a ward
 * that's given each; written into one config this way, the later would replace the other's.
 */
export const modal = (close: () => void) => createRune({ ...dialog, ...closesOnEscape(close) })
