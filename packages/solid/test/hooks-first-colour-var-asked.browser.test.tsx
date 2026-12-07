// A colour only the `colors` Feature reads, given by a `var()`, on a ward that listens to nothing (#1106), in
// a real browser: the ward asks for `colors` as a leg resolves the `var()`, and its load starts there.
//
// - HC1: with nothing set up and nothing listened to, an `initial: false` ward easing its border between a
//   `var()` holding `oklch()` and one holding a hex eases from its second change on.
//
// A file of its own: Features are the page's, so a test before it that loaded `colors` would have it pass
// whatever the hooks ask for. VC1 listens to `"ready"`, whose effect reads the ward's Features again, and
// that read started the load where the ask alone didn't (#1106).
import { afterEach, describe, expect, it } from "vitest"
import "./browser-commands.ts"
import { mountEdge } from "./colour-edge.tsx"
import { resetScene } from "./reorder-scene.tsx"

afterEach(resetScene)

describe("a colour a var() gives, on a ward that listens to nothing (#1106)", () => {
  it("HC1: an `initial: false` ward's change between a var() holding oklch() and a hex starts the load of `colors`, and its later changes ease", async () => {
    const edge = await mountEdge()
    // The first change resolves `var(--wide)` to a colour the page can't read yet, and asks for `colors`.
    await edge.toggle()
    const back = await edge.toggle()
    const again = await edge.toggle()
    expect(back.size, `back: ${[...back].join(" | ")}`).toBeGreaterThan(3)
    expect(again.size, `again: ${[...again].join(" | ")}`).toBeGreaterThan(3)
  })
})
