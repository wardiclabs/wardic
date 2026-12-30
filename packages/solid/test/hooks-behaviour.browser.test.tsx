// A behaviour is a rune (probe: behaviour-runes): what a function rune's ward hears of its drag,
// `ward.drag`, and `lifted`, with real Playwright mouse input and keys.
//
// - BV1: a reorder written by hand, a few lines over `ward.drag.onSample`, `measured()` and `lifted` on
//   `createWards` rows, with no Wardic Reorder and no Effect, reorders three rows by a drag: the contract
//   is enough for a user to write their own (Q1).
// - BV2: `ward.drag.onSample` hears a drag's samples in order, a start, its moves and an end, each with
//   where the pointer is, how far it's come, its step and its velocity. Core has no cancel phase: a
//   cancelled drag ends with an `"end"`, its `endedBy` saying how (#1042, BV7).
// - BV3: `ward.drag.onKey(fn, { describedBy })` makes the ward a tab stop described by what it's given,
//   an app's own `tabindex` winning; it hears the keys, `onBlur` focus leaving it, `onPress` a press.
// - BV4: `lifted` raises a layout ward until it lands, not only until it's let down.
// - BV5: listeners end with their owner: one made under an owner that ends hears nothing more, while the
//   ward still drags.
// - BV6: a rune that listens to `ward.drag` on a ward with no `drag` is told so in development, once;
//   a ward with one isn't.
// - BV7 (#1042): `onSample`'s end says how the drag ended: one the page took away (a `pointercancel`)
//   `"cancel"`, with no velocity; one let go on the move `"release"`, with its velocity.
// - BV8 (#1124's PR 4, Q50): a function rune's `ward.drag` is one object, read in its body and after its ward is made.
import type * as Drag from "@wardic/core/Drag"
import { createRoot, createSignal, flush, For, onCleanup } from "solid-js"
import { afterEach, describe, expect, it, vi } from "vitest"
import { commands } from "vitest/browser"
import { createRune, createWard, createWards, type Measured, useAnimateLayout } from "../src/hooks/index.ts"
import type { AnimateLayout } from "../src/provider.tsx"
import "./browser-commands.ts"
import { raf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, type Pt, resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const CSS =
  ".bv-box{position:absolute;left:40px;top:40px;width:120px;height:50px;box-sizing:border-box;border:1px solid #333;background:#9cf}" +
  ".bv-box.bv-second{top:100px}" +
  ".bv-col{position:absolute;left:40px;top:40px;display:flex;flex-direction:column;gap:10px;width:120px}" +
  ".bv-col>div{width:120px;height:50px;box-sizing:border-box;border:1px solid #333;background:#9cf}"

const frames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) await raf()
}

/** Press on `el`'s centre, glide by `dy` down in `steps`, and let go. */
const dragDown = async (el: HTMLElement, dy: number, steps: number): Promise<void> => {
  const g = centreOf(el)
  await mouse.down(g)
  await glide(g, add(g, 0, dy), steps)
  await mouse.up(add(g, 0, dy))
  await settle()
}

/** The real mouse's `pointerId`, read from its next down. */
const nextDownId = (): Promise<number> =>
  new Promise((resolve) => window.addEventListener("pointerdown", (event) => resolve(event.pointerId), { once: true, capture: true }))

/** The page taking the pointer away at `at`, as it does a touch it scrolls by: a `pointercancel`, not a release. */
const cancelPointer = (on: Element, pointerId: number, at: Pt): void => {
  on.dispatchEvent(new PointerEvent("pointercancel", { pointerId, pointerType: "mouse", isPrimary: true, clientX: at.x, clientY: at.y, bubbles: true }))
}

describe("a behaviour's ward.drag (probe: behaviour-runes)", () => {
  it("BV1: a reorder written by hand on the contract, with no Wardic Reorder and no Effect, reorders three rows by a drag", async () => {
    const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c"])
    const orders: Array<string> = []
    let animateLayout!: AnimateLayout
    // The app's own reorder, plain code: where each row is, and a row dragged past a neighbour's middle
    // takes its place, waiting after each move for the rows' new places to be measured.
    const boxes = new Map<string, Measured>()
    const middleOf = (value: string | undefined): number | undefined => {
      if (value === undefined) return undefined
      const box = boxes.get(value)?.box()
      if (box === undefined) return undefined
      return (box.y.min + box.y.max) / 2
    }
    const sortable = (value: string) =>
      createRune((ward) => {
        const [held, setHeld] = createSignal(false)
        const mine = ward.drag.measured()
        boxes.set(value, mine)
        onCleanup(() => boxes.delete(value))
        let measuredAt = -1
        // eslint-disable-next-line solid/reactivity -- a listener, called with each sample, not a tracked read
        ward.drag.onSample((sample) => {
          if (sample.phase === "start") setHeld(true)
          if (sample.phase === "end") setHeld(false)
          if (sample.phase !== "move") return
          if (mine.version() <= measuredAt) return
          const box = mine.box()
          if (box === undefined) return
          const centre = (box.y.min + box.y.max) / 2 + mine.offset().y
          const now = order()
          const at = now.indexOf(value)
          let to = at
          const below = middleOf(now[at + 1])
          const above = middleOf(now[at - 1])
          if (below !== undefined && centre > below) to = at + 1
          if (above !== undefined && centre < above) to = at - 1
          if (to === at) return
          const moved = [...now]
          moved.splice(at, 1)
          moved.splice(to, 0, value)
          measuredAt = mine.version()
          orders.push(moved.join(""))
          void animateLayout(() => setOrder(moved))
        })
        return { layout: true, drag: "y" as const, lifted: held }
      })
    const { host } = mount(() => {
      animateLayout = useAnimateLayout()
      const rows = createWards(order, (row) => sortable(row.item))
      return (
        <div>
          <style>{CSS}</style>
          <div class="bv-col">
            <For each={rows()}>{(row) => <div data-value={row.item} {...row}>{row.item}</div>}</For>
          </div>
        </div>
      )
    })
    await settle()
    const a = host.querySelector<HTMLElement>('[data-value="a"]') as HTMLElement
    const g = centreOf(a)
    await mouse.down(g)
    await glide(g, add(g, 0, 130), 26)
    await wait(200)
    expect(getComputedStyle(a).zIndex, "raised while held").toBe("2")
    await mouse.up(add(g, 0, 130))
    await settle()
    expect(orders, "past b, then past c").toEqual(["bac", "bca"])
    const dom = [...host.querySelectorAll<HTMLElement>("[data-value]")].map((el) => el.dataset.value).join("")
    expect(dom, "the rows follow").toBe("bca")
  })

  it("BV2: onSample hears a drag's start, its moves and its end, in order, each with its point, offset, step and velocity", async () => {
    const samples: Array<Drag.Sample> = []
    const listening = createRune((ward) => {
      ward.drag.onSample((sample) => {
        samples.push(sample)
      })
      return { drag: "y" as const, dragMomentum: false }
    })
    const { host } = mount(() => {
      const box = createWard(listening)
      return (
        <div>
          <style>{CSS}</style>
          <div class="bv-box" data-id="box" {...box} />
        </div>
      )
    })
    await settle()
    await dragDown(host.querySelector<HTMLElement>('[data-id="box"]') as HTMLElement, 60, 10)
    const phases = samples.map((sample) => sample.phase)
    expect(phases[0], "a start first").toBe("start")
    expect(phases.at(-1), "an end last").toBe("end")
    expect(phases.filter((phase) => phase === "end"), "one end").toHaveLength(1)
    expect(phases.slice(1, -1).every((phase) => phase === "move"), "moves between").toBe(true)
    expect(phases.length, "some moves").toBeGreaterThan(3)
    const end = samples.at(-1) as Drag.Sample
    expect(end.offset.y, "how far it came").toBeCloseTo(60, -1)
    for (const sample of samples) {
      for (const point of [sample.point, sample.offset, sample.delta, sample.velocity]) {
        expect(Number.isFinite(point.x) && Number.isFinite(point.y), "each a point").toBe(true)
      }
    }
  })

  it("BV7 (#1042): onSample's end says how the drag ended: a pointercancel's cancel, with no velocity; a release's release", async () => {
    allowDiagnostic("WASTED_RECOMPUTE", "its two drags, one cancelled and one released, tell the ward's changes five times in under a second, and its watches re-run to the same answer (#1189)")
    const ends: Array<Drag.Sample> = []
    const listening = createRune((ward) => {
      ward.drag.onSample((sample) => {
        if (sample.phase === "end") ends.push(sample)
      })
      return { drag: "y" as const }
    })
    const { host } = mount(() => {
      const box = createWard(listening)
      return (
        <div>
          <style>{CSS}</style>
          <div class="bv-box" data-id="box" {...box} />
        </div>
      )
    })
    await settle()
    const box = host.querySelector<HTMLElement>('[data-id="box"]') as HTMLElement
    const g = centreOf(box)
    const id = nextDownId()
    await mouse.down(g)
    const pointerId = await id
    await glide(g, add(g, 0, 60), 4, 0)
    cancelPointer(box, pointerId, add(g, 0, 60))
    await mouse.up(add(g, 0, 60))
    await settle()
    expect(ends.map((end) => end.endedBy), "taken away").toEqual(["cancel"])
    expect(ends[0]!.velocity, "no velocity: it doesn't fling").toEqual({ x: 0, y: 0 })
    const h = centreOf(box)
    await mouse.down(h)
    await glide(h, add(h, 0, 60), 4, 0)
    await mouse.up(add(h, 0, 60))
    await settle()
    expect(ends.map((end) => end.endedBy), "then let go").toEqual(["cancel", "release"])
    expect(ends[1]!.velocity.y, "let go on the move, with its velocity").toBeGreaterThan(0)
  })

  it("BV3: onKey with describedBy makes the ward a tab stop described by it, an app's own tabindex winning; it hears keys, blur and press", async () => {
    const heard: Array<string> = []
    const keys = createRune((ward) => {
      ward.drag.onKey((event) => {
        heard.push(`key ${event.type}`)
      }, { describedBy: () => "bv-hint" })
      ward.drag.onBlur(() => {
        heard.push("blur")
      })
      ward.drag.onPress(() => {
        heard.push("press")
      })
      return { drag: "y" as const }
    })
    const { host } = mount(() => {
      const row = createWard(keys)
      const own = createWard(keys, { props: { tabindex: -1 } })
      return (
        <div>
          <style>{CSS}</style>
          <div class="bv-box" data-id="row" {...row} />
          <div class="bv-box bv-second" data-id="own" {...own} />
          <button style={{ position: "absolute", top: "160px", left: "40px" }} data-id="next">next</button>
        </div>
      )
    })
    await settle()
    const row = host.querySelector<HTMLElement>('[data-id="row"]') as HTMLElement
    const own = host.querySelector<HTMLElement>('[data-id="own"]') as HTMLElement
    expect(row.getAttribute("tabindex"), "a tab stop").toBe("0")
    expect(row.getAttribute("aria-describedby"), "described by what it's given").toBe("bv-hint")
    expect(own.getAttribute("tabindex"), "the app's own tabindex wins").toBe("-1")
    row.focus()
    await commands.realKey("press", "Space")
    await frames(2)
    expect(heard, "its keys").toContain("key down")
    await commands.realKey("press", "Tab")
    await until(() => heard.includes("blur"), 1000, "its blur")
    expect(document.activeElement, "focus moved on, past the app's -1").toBe(host.querySelector('[data-id="next"]'))
    await mouse.down(centreOf(row))
    await mouse.up(centreOf(row))
    await frames(2)
    expect(heard, "its press").toContain("press")
  })

  it("BV4: lifted raises a layout ward until it lands, not only until it's let down", async () => {
    const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const [up, setUp] = createSignal(false)
    let animateLayout!: AnimateLayout
    const { host } = mount(() => {
      animateLayout = useAnimateLayout()
      return (
        <div>
          <style>{CSS}</style>
          <div class="bv-col">
            <For each={order()}>
              {(value) => {
                const box = createWard({ layout: true, lifted: () => value === "a" && up(), transition: { layout: { type: "tween", duration: 0.6, ease: "linear" } } })
                return <div data-value={value} {...box}>{value}</div>
              }}
            </For>
          </div>
        </div>
      )
    })
    await settle()
    const a = host.querySelector<HTMLElement>('[data-value="a"]') as HTMLElement
    expect(getComputedStyle(a).zIndex, "not raised at rest").toBe("auto")
    setUp(true)
    flush()
    await frames(2)
    expect(getComputedStyle(a).zIndex, "raised while lifted").toBe("2")
    void animateLayout(() => setOrder(["b", "a"]))
    flush()
    await frames(3)
    expect(getComputedStyle(a).transform, "flying to its new place").not.toBe("none")
    setUp(false)
    flush()
    await frames(3)
    expect(getComputedStyle(a).zIndex, "still raised while it lands").not.toBe("auto")
    await wait(900)
    await frames(2)
    expect(getComputedStyle(a).zIndex, "the raise drops once it lands").toBe("auto")
  })

  it("BV5: a listener made under an owner that ends hears nothing more, while the ward still drags", async () => {
    allowDiagnostic("WASTED_RECOMPUTE", "its two drags tell the ward's changes five times in under a second, and its watches re-run to the same answer (#1189)")
    let count = 0
    let stop!: () => void
    const listening = createRune((ward) => {
      stop = createRoot((dispose) => {
        ward.drag.onSample(() => {
          count++
        })
        return dispose
      })
      return { drag: "y" as const, dragMomentum: false, dragSnapToOrigin: true }
    })
    let dragging!: () => boolean
    const seen: Array<boolean> = []
    const { host } = mount(() => {
      const box = createWard(listening)
      dragging = box.dragging
      return (
        <div>
          <style>{CSS}</style>
          <div class="bv-box" data-id="box" {...box} />
        </div>
      )
    })
    await settle()
    const box = host.querySelector<HTMLElement>('[data-id="box"]') as HTMLElement
    await dragDown(box, 60, 8)
    expect(count, "heard while its owner lives").toBeGreaterThan(0)
    stop()
    const before = count
    const g = centreOf(box)
    await mouse.down(g)
    await glide(g, add(g, 0, 60), 8)
    seen.push(dragging())
    await mouse.up(add(g, 0, 60))
    await settle()
    expect(seen, "the ward still drags").toEqual([true])
    expect(count, "nothing heard once its owner ended").toBe(before)
  })

  it("BV6: a rune listening to ward.drag on a ward with no drag is told so in development, once; one with a drag isn't", async () => {
    allowDiagnostic("WARDIC_DRAG_NOT_GIVEN", "BV6 makes it on purpose")
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const listening = createRune((ward) => {
        ward.drag.onSample(() => {})
        return {}
      })
      mount(() => {
        const still = createWard(listening)
        const moving = createWard(listening, { drag: true })
        const again = createWard(listening)
        return (
          <div>
            <div {...still} />
            <div {...moving} />
            <div {...again} />
          </div>
        )
      })
      await settle()
      const told = warn.mock.calls.filter((call) => String(call[0]).includes("ward.drag"))
      expect(told, "once, for the wards with no drag").toHaveLength(1)
      expect(String(told[0]?.[0])).toContain("nothing gives this ward a `drag`")
    } finally {
      warn.mockRestore()
    }
  })

  it("BV8 (#1124's PR 4, Q50): a function rune's `ward.drag` is one object, read in its body and after its ward is made", async () => {
    let first: unknown
    let second: unknown
    let later: (() => unknown) | undefined
    mount(() => {
      const row = createWard(
        { drag: "x" },
        createRune((ward) => {
          first = ward.drag
          second = ward.drag
          later = () => ward.drag
          return {}
        }),
      )
      return <div {...row} />
    })
    await settle()
    expect(first, "read in its body").toBeTruthy()
    expect(second, "the same at its second read").toBe(first)
    expect(later?.(), "and after its ward is made").toBe(first)
  })
})
