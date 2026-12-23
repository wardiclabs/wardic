// A page's first ward made in a `<Presence>` inside a `<Portal>` that renders at once (#1166): a dialog that starts
// open. Solid's `Portal` inserts its children from an effect's callback, where Solid 2.0.6 refuses a root with no owner,
// and the first ward of a runtime makes the runtime's own owner. A file of its own: a ward made earlier on the page
// makes that owner first and hides it. What it shares with PF2 is `first-ward-portal.tsx`.
//
// - PF1: `<Portal><Presence><Panel /></Presence></Portal>` as the page's first ward renders and enters, and nothing
//   throws or halts. PF2, the same with a `<Show>` around the panel, is `hooks-first-ward-portal-show.browser.test.tsx`.
import { Portal } from "@solidjs/web"
import { afterEach, describe, it } from "vitest"
import { Presence } from "../src/hooks/index.ts"
import { entersFirst, Panel } from "./first-ward-portal.tsx"
import { resetScene } from "./reorder-scene.tsx"

afterEach(resetScene)

describe("a page's first ward in a portal that renders at once (#1166)", () => {
  it("PF1: Portal > Presence > a ward, the page's first, renders and enters, and nothing throws", () =>
    entersFirst(() => (
      <Portal>
        <Presence>
          <Panel />
        </Presence>
      </Portal>
    )))
})
