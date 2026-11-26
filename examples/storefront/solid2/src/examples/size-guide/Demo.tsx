import { Dialog } from "@kobalte/core/dialog"
import { createRune, createPresence, createWard } from "@wardic/solid/hooks"
import { createMemo, createSignal, For, Loading, Show } from "solid-js"
import { products } from "~/lib/store.ts"

// The guide says "closed" and "open". It rises a little as it fades in, and sinks back, quicker, as
// it goes.
const rise = createRune({
  variants: {
    open: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 380, damping: 32 } },
    closed: { opacity: 0, y: 12, scale: 0.98, transition: { type: "tween", duration: 0.15 } },
  },
  initial: { opacity: 0, y: 24, scale: 0.98 },
  animate: "open",
  exit: "closed",
})

// The shade behind it fades by the same two names.
const dim = createRune({
  variants: { open: { opacity: 1 }, closed: { opacity: 0 } },
  initial: { opacity: 0 },
  transition: { type: "tween", duration: 0.2 },
})

/**
 * A size guide in a dialog, as motion and state with no markup.
 *
 * - `open()` is whether the dialog is open, and `setOpen` is the dialog's own to call.
 * - `showing()` is whether its parts are on the page: while it's open, and until they've left
 *   (`createPresence`). A component library's dialog would take them off the moment it closes.
 * - `guide` is the guide's ward, and its presence's. Its `shade` follows it out and in, and the guide
 *   stays until the shade has gone too.
 *
 * The parts are the library's to render. Each ward is spread on one, as on an element: a ward is a
 * `ref` and a `style`, and the library hands both on to the element its part renders.
 */
export function createSizeGuide() {
  const [open, setOpen] = createSignal(false)
  const guide = createWard(rise)
  const shade = createWard({ follow: guide }, dim)
  const showing = createPresence(guide, open)
  return { open, setOpen, showing, guide, shade }
}

export default function SizeGuide() {
  const pieces = createMemo(() => products())
  const sizes = createSizeGuide()
  return (
    // forceMount: Kobalte keeps its parts mounted, and `showing()` decides when they go, so they're
    // still on the page while Wardic plays their exits. Kobalte's own presence waits only for CSS
    // animations. It still moves focus in, keeps Tab inside, and hands focus back on close.
    <Dialog open={sizes.open()} onOpenChange={sizes.setOpen} forceMount>
      <Dialog.Trigger class="button size-guide-button">Size guide</Dialog.Trigger>
      <Dialog.Portal>
        <Show when={sizes.showing()}>
          <Dialog.Overlay class="backdrop" {...sizes.shade} />
          <Dialog.Content class="size-guide" {...sizes.guide}>
            <header>
              <Dialog.Title>Size guide</Dialog.Title>
              <Dialog.CloseButton class="icon-button" aria-label="Close">
                ✕
              </Dialog.CloseButton>
            </header>
            <Dialog.Description class="muted">Height × width, or across for plates and bowls.</Dialog.Description>
            <Loading fallback={<p class="muted">Loading the sizes…</p>}>
              <table class="size-table">
                <tbody>
                  <For each={pieces()}>
                    {(piece) => (
                      <tr>
                        <th scope="row">{piece.name}</th>
                        <td>{piece.details[0]}</td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </Loading>
          </Dialog.Content>
        </Show>
      </Dialog.Portal>
    </Dialog>
  )
}
