// The first leg that meets a colour only the `colors` Feature reads, on a ward that listens to nothing
// (#1106), in a real browser: it holds the colour while `colors` arrives, then eases from the leg's progress.
//
// - HC4: an `initial: false` ward easing its border from a `var()` holding `oklch()` to a hex eases its first
//   change, `colors`' module already fetched, so it arrives well inside the hold.
//
// The module is imported first, not built: a Feature module registers nothing as it loads, so the page
// still reads no wide colour until the ward's ask builds it. Without that, how long the first fetch takes
// in the test server, past the hold's 100 ms or not, would decide the test. A file of its own: Features
// are the page's.
import * as Color from "@wardic/dom/Color"
import { afterEach, beforeAll, describe, expect, it } from "vitest"
import "./browser-commands.ts"
import { mountEdge } from "./colour-edge.tsx"
import { resetScene } from "./reorder-scene.tsx"

afterEach(resetScene)

beforeAll(async () => {
  await import("@wardic/dom/unstable/features/Colors")
})

describe("the first leg that meets a colour only `colors` reads (#1106)", () => {
  it("HC4: an `initial: false` ward's first change from a var() holding oklch() to a hex eases, held while `colors` arrives", async () => {
    // Fetched, not built: nothing on the page reads a wide colour yet.
    expect(Color.spacesRegistered()).toBe(false)
    const edge = await mountEdge()
    const first = await edge.toggle()
    expect(first.size, `first: ${[...first].join(" | ")}`).toBeGreaterThan(3)
  })
})
