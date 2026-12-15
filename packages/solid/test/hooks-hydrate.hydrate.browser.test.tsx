// The hooks' wards rendered on a server and hydrated (#1124's PR 4, Q4's step 5): a ward core's ward runs in a
// browser renders its look on a server from `DomWard.starting`, as `wardWith`'s server ward wrote it, and
// hydrates over the server's element and its look with no flash. Each passes on `wardWith` and on core.
//
// - HH1: a ward's entrance plays from the server's CSS, from first paint; hydrated mid-flight, the same element
//   goes on along the same tween with no step, and rests at its target, its CSS animation gone.
// - HH2: `enter: false` is at its `animate` in the server's markup, with no entrance, and stays there through
//   the hydration; `appear: false` is at its `initial`, with no entrance played before the page hydrates, and
//   enters from there once it has, with no frame at its target first.
// - HH3: a `show` ward hidden as the page opens is hidden in the server's markup at its `initial`, with no
//   entrance; hydrated, it stays hidden on the server's element, and shown, it's on the page and enters from
//   its `initial`.
// - HH4: under a page's `noscript: "css"` (#1111), its starting look is behind the page's switch in the server's
//   markup; hydrated, it rises from there with no jump back, and once landed keeps nothing of the switch.
// - HH5: a leader's followers, each coming in after a delay and a stagger, hydrated mid-flight with nothing else
//   moving, go on from where their entrances had got, and rest at their targets: none plays its entrance again.
//   (The storefront's /server/before-hydration: on core's ward each follower's start, written at its attach, had
//   the gate's first commit take its Appear animation off before its first frame read how far it had got.)
// - HH6: hydrated, a ward's start is the server's markup (Q35: whoever renders the Subject writes its start): one
//   that enters once hydrated goes from the server's look straight to its first frame. (On core's ward before Q35,
//   its start, written at its attach, was committed over the server's look a frame before it moved.) HH2's `late`.
import * as Easing from "@wardic/core/Easing"
import { flush } from "solid-js"
import { commands } from "vitest/browser"
import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { cleanups, drawnOf, followsMachine, machineAt, runServerRendered, tween } from "./appear-hydrate-harness.ts"
import { drawnByStyle, raf, styleWrites, until } from "./browser-helpers.ts"
import * as F from "./hooks-hydrate-fixtures.tsx"
import { hydrateFixture2 } from "./hydrate.ts"
import { tagsOf } from "./markup.ts"

const FILE = "./test/hooks-hydrate-fixtures.tsx"

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
  F.opening.set = () => undefined
})

// The first server render compiles the fixtures for the server: done once here, on the hook's own time.
beforeAll(async () => {
  await commands.serverRender2(FILE, "HH1", "warm")
}, 60_000)

/** `name`'s server markup, its `data-k` tags by key. */
const served = async (name: string): Promise<ReadonlyMap<string, ReturnType<typeof tagsOf>[number]>> => {
  const { html, error } = await commands.serverRender2(FILE, name, `${name}-markup`)
  expect(error).toBe("")
  return new Map(tagsOf(html).flatMap((tag) => Object.entries({ [tag.attrs["data-k"] ?? ""]: tag }).filter(([k]) => k !== "")))
}

describe("the hooks' wards on a server and hydrated (#1124's PR 4, step 5)", () => {
  it("HH1: an entrance plays from the server's CSS, and goes on along the same tween once hydrated mid-flight", async () => {
    const markup = await served("HH1")
    expect(markup.get("slow")?.style.opacity, "its Starting style").toBe("0")
    expect(markup.get("slow")?.style.animation ?? "", "with its Appear slot").toMatch(/--wardic-a\d+/)
    const machine = tween({ opacity: 0, x: 0 }, { opacity: 1, x: 200 }, { ease: Easing.easeOut, duration: 1.2 })
    const r = await runServerRendered(FILE, "HH1", F.HH1, { hydrateAfter: 400, forMs: 1600 })
    expect(r.claimed.slow, "the server's element").toBe(true)
    expect(
      followsMachine(r, "slow", (s) => {
        const v = machineAt(machine, s)
        return { opacity: v.opacity as number, x: v.x as number }
      }),
      "hydrated frames along the tween",
    ).toBeGreaterThan(30)
    const last = r.frames.at(-1)!.drawn.slow!
    expect(last.css, "its CSS animation is gone").toBe(false)
    expect(last.x).toBeCloseTo(200, 1)
    expect(last.opacity).toBeCloseTo(1, 2)
  })

  it("HH2: `enter: false` stays at its `animate` through the hydration; `appear: false` enters once hydrated, from its `initial`", async () => {
    const markup = await served("HH2")
    expect(markup.get("still")?.style.opacity, "no entrance: at its `animate`").toBe("1")
    expect(markup.get("still")?.style.animation ?? "", "with no Appear slot").toBe("")
    expect(markup.get("late")?.style.opacity, "no entrance from the server: at its `initial`").toBe("0")
    expect(markup.get("late")?.style.animation ?? "", "with no Appear slot").toBe("")
    const r = await runServerRendered(FILE, "HH2", F.HH2, { hydrateAfter: 200, forMs: 1200, played: false })
    expect([r.claimed.still, r.claimed.late], "the server's elements").toEqual([true, true])
    for (const frame of r.frames) {
      const still = frame.drawn.still!
      expect([still.opacity, Math.round(still.x)], `still at ${frame.at.toFixed(0)} (${frame.hydrated})`).toEqual([1, 100])
    }
    const before = r.frames.filter((frame) => !frame.hydrated)
    expect(before.length, "frames before the hydration").toBeGreaterThan(3)
    for (const frame of before) expect([frame.drawn.late!.opacity, frame.drawn.late!.x, frame.drawn.late!.css], "late, before").toEqual([0, 0, false])
    const after = r.frames.filter((frame) => frame.hydrated).map((frame) => frame.drawn.late!)
    const moving = after.filter((late) => late.opacity > 0 && late.opacity < 1)
    expect(moving.length, "it enters over frames of its own").toBeGreaterThan(5)
    const first = after.findIndex((late) => late.opacity > 0)
    expect(after[first]!.opacity, "from its `initial`, with no frame at its target first").toBeLessThan(0.5)
    expect(after.at(-1)!.opacity).toBeCloseTo(1, 2)
    expect(after.at(-1)!.x).toBeCloseTo(100, 1)
  })

  it("HH3: a `show` ward hidden as the page opens stays hidden on the server's element, and shown, enters from its `initial`", async () => {
    const markup = await served("HH3")
    expect(markup.get("drawer")?.style.display, "hidden in the server's markup").toBe("none")
    expect(markup.get("drawer")?.style.opacity, "at its `initial`").toBe("0")
    expect(markup.get("drawer")?.style.animation ?? "", "with no entrance").toBe("")
    const page = await hydrateFixture2("HH3", F.HH3, { file: FILE })
    expect([page.claimed("drawer"), page.claimed("plain")], "the server's elements").toEqual([true, true])
    const drawer = page.host.querySelector<HTMLElement>('[data-k="drawer"]')!
    await raf()
    await raf()
    await raf()
    expect(getComputedStyle(drawer).display, "still hidden, hydrated").toBe("none")
    F.opening.set(true)
    flush()
    await until(() => getComputedStyle(drawer).display !== "none", 2000, "on the page once shown")
    const seen: Array<number> = []
    await until(
      () => {
        seen.push(drawnOf(drawer).opacity)
        return drawnOf(drawer).opacity >= 0.999
      },
      3000,
      "its entrance landed",
    )
    expect(seen[0], "from its `initial`").toBeLessThan(0.5)
    expect(seen.filter((opacity) => opacity > 0 && opacity < 1).length, "over frames of its own").toBeGreaterThan(5)
    expect(drawnOf(drawer).x).toBeCloseTo(0, 1)
  })

  it("HH4: under a page's `noscript` switch, its starting look is behind it in the server's markup; hydrated, it rises from there and keeps nothing of it", async () => {
    const markup = await served("HH4")
    expect(markup.get("card")?.attrs.style ?? "", "behind the page's switch").toMatch(/--wardic-js/)
    const page = await hydrateFixture2("HH4", F.HH4, { file: FILE })
    expect(page.claimed("card"), "the server's element").toBe(true)
    const card = page.host.querySelector<HTMLElement>('[data-k="card"]')!
    expect(getComputedStyle(card).opacity, "its starting look as it hydrates").toBe("0")
    let last = 0
    let rose = true
    await until(
      () => {
        const now = Number(getComputedStyle(card).opacity)
        if (now < last) rose = false
        last = now
        return now === 1
      },
      4000,
      "landing at full opacity",
    )
    expect(rose, "rising from its starting look, with no jump back").toBe(true)
    expect(card.getAttribute("style") ?? "", "nothing of the switch once landed").not.toMatch(/--wardic-(js|s-)/)
  })

  it("HH5: a leader's followers, coming in after a delay, go on from where their entrances had got once hydrated mid-flight: none plays again", async () => {
    const markup = await served("HH5")
    expect(markup.get("photo")?.style.animation ?? "", "a follower's Appear slot").toMatch(/--wardic-a\d+/)
    const r = await runServerRendered(FILE, "HH5", F.HH5, { hydrateAfter: 800, forMs: 2400 })
    expect([r.claimed.photo, r.claimed.line], "the server's elements").toEqual([true, true])
    for (const k of ["photo", "line"]) {
      const before = r.frames.filter((f) => !f.hydrated).map((f) => f.drawn[k]!)
      const after = r.frames.filter((f) => f.hydrated).map((f) => f.drawn[k]!)
      const reached = Math.max(...before.map((d) => d.opacity))
      expect(reached, `${k} on its way as it hydrates`).toBeGreaterThan(0.2)
      expect(Math.min(...after.map((d) => d.opacity)), `${k} never back toward its start`).toBeGreaterThan(reached - 0.05)
      expect(after.at(-1)!.css, `${k}'s CSS animation is gone`).toBe(false)
      expect(after.at(-1)!.opacity).toBeCloseTo(1, 2)
      expect(after.at(-1)!.x).toBeCloseTo(200, 1)
    }
  })

  it("HH6: hydrated, a ward's start is the server's: one that enters once hydrated goes from the server's look straight to its first frame", async () => {
    const page = await hydrateFixture2("HH2", F.HH2, { file: FILE })
    expect(page.claimed("late"), "the server's element").toBe(true)
    const late = page.host.querySelector<HTMLElement>('[data-k="late"]')!
    expect(drawnByStyle(late.getAttribute("style") ?? ""), "the server drew its start").toEqual({ opacity: 0, x: 0 })
    const writes = styleWrites(late)
    await until(() => writes.batches.length > 0, 2000, "its first write")
    writes.stop()
    const first = drawnByStyle(writes.batches[0]!.style)
    expect(first.opacity, "its first write, its first frame's").toBeGreaterThan(0)
    expect(first.x, "its first write, its first frame's").toBeGreaterThan(0)
  })
})
