// A scene, wards first, across a server render (S10): rendered on a server, where nothing is attached and
// nothing runs, then hydrated in a real browser. What a scene's hooks make in the browser takes the
// hydration ids a server's took (`hydration.three.test.tsx`, `hydration.ssr.test.tsx`); here, the page
// that depends on it. Solid reports nothing: a hydration key it missed fails the test (the browser tier's gate).
//
// - SH1: the smallest scene, a Stage whose renderer is a factory and one ward: the server's markup is
//   claimed, its canvas mounts in the server's viewport once the page has settled, the ward runs, and a
//   button after the scene's hooks counts its clicks.
// - SH2: a scene with a `show` ward, a function rune, Frame effects, a list's rows and a presence: the
//   same, each rune's `ref` handed its Subject once, and its rows made and joined.
import { flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { until } from "../browser-helpers.ts"
import { type Hydrated2, hydrateFixture2 } from "../hydrate.ts"
import * as F from "./scene-hydrate-fixtures.tsx"

const FIXTURES = "./test/three/scene-hydrate-fixtures.tsx"

afterEach(() => {
  F.seen.x = 0
  F.seen.refs.length = 0
  F.seen.rows = 0
  F.seen.joined = 0
})

/** The page as a visitor has it: the server's own elements, the scene's canvas in its viewport, and a button that answers. */
const live = async (page: Hydrated2): Promise<void> => {
  expect(
    [page.claimed("viewport"), page.claimed("after"), page.claimed("tail")],
    "the viewport and what's after the scene's hooks are the server's own elements",
  ).toEqual([true, true, true])
  await until(() => page.host.querySelector('[data-k="viewport"] canvas') !== null, 4000, "its canvas mounted in the server's viewport once the page settled")
  const button = page.host.querySelector<HTMLElement>('[data-k="after"]')!
  button.click()
  flush()
  expect(button.textContent, "a button after the scene's hooks counts its click").toBe("clicked 1")
}

describe("a scene, wards first, hydrated (S10)", () => {
  it("SH1: a Stage whose renderer is a factory, and one ward", async () => {
    const page = await hydrateFixture2("HPlain", F.HPlain, { file: FIXTURES })
    expect(page.html, "the server rendered its viewport and what's after it").toContain('data-k="after"')
    await live(page)
    await until(() => F.seen.x > 0.99, 4000, "its ward ran to its target, read in its Stage's frame")
  })

  it("SH2: a `show` ward, a function rune, Frame effects, a list's rows and a presence", async () => {
    const page = await hydrateFixture2("HScene", F.HScene, { file: FIXTURES })
    await live(page)
    await until(() => F.seen.x > 0.99, 4000, "the crate's ward ran to its target")
    expect([...F.seen.refs].sort(), "each rune's `ref`, once").toEqual(["a constant's", "a function rune's"])
    await until(() => F.seen.rows === 2 && F.seen.joined === 2, 4000, "its rows were made and joined the scene")
  })
})
