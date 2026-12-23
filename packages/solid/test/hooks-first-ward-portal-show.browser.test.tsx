// A page's first ward made in a `<Show>` inside a `<Presence>` inside a `<Portal>` that renders at once (#1166): the
// `<Show>` open from the first render. A file of its own: a ward made earlier on the page hides it.
//
// - PF2: `<Portal><Presence><Show when={true}><Panel /></Show></Presence></Portal>` as the page's first ward renders and
//   enters, and nothing throws or halts. PF1, with no `<Show>`, is `hooks-first-ward-portal.browser.test.tsx`.
import { Portal } from "@solidjs/web"
import { flush, Show } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createWard, Presence } from "../src/hooks/index.ts"
import { until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { resetScene } from "./reorder-scene.tsx"

afterEach(resetScene)

/** A panel that fades in as it's shown and out as it leaves. */
const Panel = () => {
  const panel = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.1 } })
  return <div data-panel {...panel} />
}

describe("a page's first ward in a portal that renders at once (#1166)", () => {
  it("PF2: Portal > Presence > Show > a ward, the page's first, renders and enters, and nothing throws", async () => {
    const errors: Array<string> = []
    const heard = (event: ErrorEvent): void => void errors.push(String(event.message))
    window.addEventListener("error", heard)
    try {
      mount(() => (
        <Portal>
          <Presence>
            <Show when={true}>
              <Panel />
            </Show>
          </Presence>
        </Portal>
      ))
      flush()
      expect(errors, "nothing thrown").toEqual([])
      const panel = document.querySelector<HTMLElement>("[data-panel]")
      expect(panel, "rendered").not.toBeNull()
      await until(() => Number(getComputedStyle(panel as HTMLElement).opacity) > 0.99, 2000, "entered")
    } finally {
      window.removeEventListener("error", heard)
    }
  })
})
