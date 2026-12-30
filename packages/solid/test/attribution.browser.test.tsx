// What #320's attribution probe found, pinned (ADR-0045, *#320*). Solid 2's attribution engine, which
// the diagnostics setup turns on, reports where reactive work goes; the binding's computations are
// named by their source line in test runs (`vite.source-names.ts`).
//
// - DG1: the gate sees a relay across two effects. Solid prints only one effect's own write (a
//   `warn`); a relay across more is an `info` on its diagnostics channel alone, which the gate now
//   reads. Read from the console only, 73 tests made one unseen.
// - DG2: a ward resolves its target once at mount. Its mount effect read the target before the ref
//   gave it its element, and the element's arrival re-ran the target memo to the same value: a
//   wasted run per ward, and an async config's reveal tore (EFFECT_RELAY_TEAR, AC1–AC3, AC8, AC9).
// - DG3: a Reorder item is rendered with its `aria-describedby`. An effect wrote it after the mount,
//   relaying through four effects (element, document, the id, the spread, which ran again for it),
//   each flush showing the item without it (EFFECT_WRITES_OWN_SOURCE in every test that mounts one).
// - DG4, DG5: a keyboard lift re-runs a Reorder item's target only when the item has a `whileDrag`
//   of its own (#666). Read through no boundary, a lift and a drop re-ran it to the same value: CI's
//   runner reached WASTED_RECOMPUTE's 2 ms budget on RE3.
// - DG6, DG7: a reorder of a `createWards` list re-runs none of its rows (#1186), keyed or not: as many
//   re-runs with 12 rows as with 6. Each row's `show`, and a keyed row's item, read the list by key, which a
//   reorder leaves as it was. Read by the list in order, a reorder re-ran every one of them to the same answer.
import { DomLive } from "@wardic/dom"
import { Reorder, wardic, WardicProvider } from "@wardic/solid"
import * as Bool from "effect/Boolean"
import { createEffect, createSignal, flush, For } from "solid-js"
import { attribution, costs } from "solid-js/attribution"
import { describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import { createWards, type Row } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { allowDiagnostic, seenDiagnostics } from "./diagnostics.ts"
import { mount } from "./mount.tsx"

/** The re-runs since the window opened of every computation named like `name`. */
const reruns = (name: RegExp): number => costs().scopes.filter((scope) => name.test(scope.name)).reduce((runs, scope) => runs + scope.runs, 0)

/** The re-runs since the window opened that writes of the signal named `name` caused. */
const rerunsBy = (name: string): number => costs().writes.filter((write) => write.name === name).reduce((runs, write) => runs + write.runs, 0)

/** An item of `reorderRuns`' list. */
type Item = { readonly id: string }

/**
 * A `createWards` list of `rows` items, keyed by their `id` or matched by themselves, reordered five times, each
 * time its first item moved to the end: the re-runs those reorders caused.
 */
const reorderRuns = (rows: number, keyed: boolean): number => {
  allowDiagnostic("WASTED_RECOMPUTE", "five reorders on purpose: the list checks its rows at each, and finds the same rows")
  const items: ReadonlyArray<Item> = Array.from({ length: rows }, (_, i) => ({ id: `r${i}` }))
  const [order, setOrder] = createSignal<ReadonlyArray<Item>>(items, { name: "order" })
  const key = (item: Item): string => item.id
  const fade = (_row: Row<Item>) => ({ animate: { opacity: 1 } })
  const { unmount } = mount(() => {
    const list = Bool.match(keyed, { onTrue: () => createWards({ each: order, key }, fade), onFalse: () => createWards(order, fade) })
    return <For each={list()}>{(row) => <li {...row} />}</For>
  })
  flush()
  const release = attribution.enable({ log: false })
  try {
    for (let i = 0; i < 5; i++) {
      setOrder((now) => [...now.slice(1), now[0]!])
      flush()
    }
    return rerunsBy("order")
  } finally {
    release()
    unmount()
  }
}

describe("the Solid 2 binding under Solid's attribution engine (#320)", () => {
  it("DG1: the gate sees a relay across two effects, which Solid doesn't print", () => {
    allowDiagnostic("EFFECT_WRITES_OWN_SOURCE", "DG1 makes one")
    const printed: Array<string> = []
    const warn = console.warn
    console.warn = (...args: Array<unknown>): void => {
      printed.push(String(args[0]))
      warn(...args)
    }
    try {
      const [a, setA] = createSignal(0)
      const [b, setB] = createSignal(0)
      mount(() => {
        createEffect(a, (value) => {
          if (value < 3) setB(value + 1)
        })
        createEffect(b, (value) => {
          if (value < 3) setA(value + 1)
        })
        return <div />
      })
      flush()
    } finally {
      console.warn = warn
    }
    expect(seenDiagnostics().filter((s) => s.code === "EFFECT_WRITES_OWN_SOURCE")).toHaveLength(1)
    expect(printed.filter((line) => line.includes("EFFECT_WRITES_OWN_SOURCE"))).toEqual([])
  })

  it("DG2: a ward resolves its target once at mount: its element's arrival doesn't re-run it", () => {
    const release = attribution.enable({ log: false })
    try {
      const [opacity, setOpacity] = createSignal(1)
      mount(() => (
        <WardicProvider env={DomLive}>
          <For each={[0, 1, 2]}>{() => <wardic.div initial={{ opacity: 0 }} animate={{ opacity: opacity() }} />}</For>
        </WardicProvider>
      ))
      flush()
      expect(reruns(/^ward\.tsx:\d+ target$/)).toBe(0)
      // The names are there to find: a Retarget re-runs each ward's target once.
      setOpacity(0.5)
      flush()
      expect(reruns(/^ward\.tsx:\d+ target$/)).toBe(3)
    } finally {
      release()
    }
  })

  it("DG3: a Reorder item is rendered with its aria-describedby: its element's effect doesn't run again for it", () => {
    const release = attribution.enable({ log: false })
    try {
      const [values, setValues] = createSignal(["a", "b", "c"])
      const [tone, setTone] = createSignal("plain")
      const { host } = mount(() => (
        <WardicProvider env={DomLive}>
          <Reorder.Group values={values()} onReorder={setValues}>
            <For each={values()}>
              {(value) => (
                <Reorder.Item value={value} class={tone()}>
                  {value}
                </Reorder.Item>
              )}
            </For>
          </Reorder.Group>
        </WardicProvider>
      ))
      flush()
      const items = [...host.querySelectorAll("li")]
      expect(items).toHaveLength(3)
      for (const item of items) expect(document.getElementById(item.getAttribute("aria-describedby") ?? "")?.textContent).toContain("Space")
      // The item's element is spread by the binding: Solid's compile names its effect by the tag and
      // `.spread` from 2.0.6, where it was `effect` before (#1163, Q5).
      expect(reruns(/^li\.spread$/)).toBe(0)
      // There's one to find: a class change re-runs each item's spread once.
      setTone("loud")
      flush()
      expect(reruns(/^li\.spread$/)).toBe(3)
    } finally {
      release()
    }
  })

  /** Item `b` of a three-item group, focused, lifted with Space and dropped where it was: its target's re-runs for the lift and drop alone. */
  const liftAndDrop = async (extra: { readonly whileDrag?: { readonly scale: number } }): Promise<number> => {
    const [values, setValues] = createSignal(["a", "b", "c"])
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <Reorder.Group values={values()} onReorder={setValues}>
          <For each={values()}>
            {(value) => (
              <Reorder.Item value={value} {...extra}>
                {value}
              </Reorder.Item>
            )}
          </For>
        </Reorder.Group>
      </WardicProvider>
    ))
    flush()
    const b = host.querySelectorAll("li")[1] as HTMLElement
    b.focus()
    flush()
    const before = reruns(/^ward\.tsx:\d+ target$/)
    await commands.realKey("press", "Space")
    flush()
    await commands.realKey("press", "Space")
    flush()
    return reruns(/^ward\.tsx:\d+ target$/) - before
  }

  it("DG4: a keyboard lift and drop don't re-run the target of a Reorder item with no whileDrag (#666)", async () => {
    const release = attribution.enable({ log: false })
    try {
      expect(await liftAndDrop({})).toBe(0)
    } finally {
      release()
    }
  })

  it("DG5: with a whileDrag of its own, its target re-runs at the lift and at the drop (#666)", async () => {
    const release = attribution.enable({ log: false })
    try {
      expect(await liftAndDrop({ whileDrag: { scale: 1.1 } })).toBe(2)
    } finally {
      release()
    }
  })

  it("DG6: a reorder of a createWards list re-runs none of its rows: as many re-runs with 12 rows as with 6 (#1186)", () => {
    const six = reorderRuns(6, false)
    expect(six, "the reorders re-ran something").toBeGreaterThan(0)
    expect(reorderRuns(12, false), `12 rows, against 6 rows' ${six}`).toBe(six)
  })

  it("DG7: keyed, a reorder re-runs none of its rows, nor their items: as many re-runs with 12 rows as with 6 (#1186)", () => {
    const six = reorderRuns(6, true)
    expect(six, "the reorders re-ran something").toBeGreaterThan(0)
    expect(reorderRuns(12, true), `12 rows, against 6 rows' ${six}`).toBe(six)
  })
})
