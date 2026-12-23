// A page's first ward made in a `<Show>` inside a `<Presence>` inside a `<Portal>` that renders at once (#1166): the
// `<Show>` open from the first render. A file of its own: a ward made earlier on the page hides it. What it shares with
// PF1 is `first-ward-portal.tsx`.
//
// - PF2: `<Portal><Presence><Show when={true}><Panel /></Show></Presence></Portal>` as the page's first ward renders and
//   enters, and nothing throws or halts. PF1, with no `<Show>`, is `hooks-first-ward-portal.browser.test.tsx`.
import { Portal } from "@solidjs/web"
import { Show } from "solid-js"
import { afterEach, describe, it } from "vitest"
import { Presence } from "../src/hooks/index.ts"
import { entersFirst, Panel } from "./first-ward-portal.tsx"
import { resetScene } from "./reorder-scene.tsx"

afterEach(resetScene)

describe("a page's first ward in a portal that renders at once (#1166)", () => {
  it("PF2: Portal > Presence > Show > a ward, the page's first, renders and enters, and nothing throws", () =>
    entersFirst(() => (
      <Portal>
        <Presence>
          <Show when={true}>
            <Panel />
          </Show>
        </Presence>
      </Portal>
    )))
})
