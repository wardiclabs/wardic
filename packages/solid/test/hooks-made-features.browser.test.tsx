// A `makeWard`'s wards read only the Features they're given (#1124's PR 4, Q16 (b)), in a real browser with a
// real mouse: as `wardWith`'s elements did, and Solid 2's `w.*` still do.
//
// - MF1: a ward of a `makeWard` given `domAnimation` that drags loads no `drag`: a drag moves nothing, and
//   development says so once for two such wards (`WARDIC_FEATURE_MISSING`), naming the Feature and `makeWard`.
// - MF2: one that lays out loads no `layout`, and one whose target shows an `oklch()` no `colors`: each said once.
// - MF3: one whose colour a `var()` gives, resolved to an `oklch()` as its leg starts, loads no `colors`: said once,
//   naming the variable and its value (a Wardic scope of its own, whose word is its own).
// - MF4: a `makeWard` given `drag` drags, and says nothing.
// - MF5: the hooks' `createWard`, with nothing set up, still loads `drag` the first time a ward uses it, and drags.
//
// A file of its own: Features are the page's, and development's word is said once a page. MF5 comes last, as it
// loads `drag` for the page; nothing here loads `colors`, which every page reads once any loads it.
import type { JSX } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import * as GestureFeatures from "@wardic/dom/unstable/GestureFeatures"
import * as Keys from "@wardic/dom/unstable/features/Keys"
import type * as Feature from "@wardic/dom/unstable/Feature"
import { domAnimation, drag } from "@wardic/solid"
import { afterEach, describe, expect, it } from "vitest"
import { createWard as createWardWithNothingSetUp, createWardicScope, type HookWard, makeWard } from "../src/hooks/index.ts"
import { useFeatureRegistry } from "../src/provider.tsx"
import "./browser-commands.ts"
import { leftOf, until } from "./browser-helpers.ts"
import { allowDiagnostic, seenDiagnostics } from "./diagnostics.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const { createWard } = makeWard({ env: DomLive, features: domAnimation })

// Squares side by side from left 60 and top 60: inside the test iframe.
const CSS = ".mf-at{position:absolute;top:60px}.mf-piece{width:80px;height:80px;background:#9cf}"

const QUICK = { type: "tween", duration: 0.1, ease: "linear" } as const

/** The page's Feature registry, read where `made` mounts: what was built on it, a load's Feature among them. */
interface Mounted {
  readonly pieces: () => ReadonlyArray<HTMLElement>
  readonly registry: () => Feature.FeatureRegistry
}

/** A piece for each of `made`'s wards, side by side, under `around`. */
const mountPieces = (made: ReadonlyArray<() => HookWard>, around: (inner: () => JSX.Element) => JSX.Element = (inner) => inner()): Mounted => {
  let registry!: Feature.FeatureRegistry
  const Pieces = (): JSX.Element => {
    registry = useFeatureRegistry()
    return made.map((make, at) => {
      const ward = make()
      return (
        <div class="mf-at" style={{ left: `${60 + at * 100}px` }}>
          <div class="mf-piece" data-piece {...ward} />
        </div>
      )
    })
  }
  const { host } = mount(() => (
    <section>
      <style>{CSS}</style>
      {around(() => <Pieces />)}
    </section>
  ))
  return { pieces: () => [...host.querySelectorAll<HTMLElement>("[data-piece]")], registry: () => registry }
}

/** A drag of `el` 60 px to the right, held and let go: how far it was drawn from where it began, at the hold's end. */
const draggedBy = async (el: HTMLElement): Promise<number> => {
  const from = leftOf(el)
  const at = centreOf(el)
  await mouse.move(at)
  await mouse.down(at)
  await glide(at, add(at, 60, 0), 6)
  await settle()
  const moved = leftOf(el) - from
  await mouse.up(add(at, 60, 0))
  await settle()
  return moved
}

/** Whether `key`'s Feature was built on `registry`, given or loaded. */
const built = (registry: Feature.FeatureRegistry, key: Parameters<typeof GestureFeatures.hasService>[1]): boolean => GestureFeatures.hasService(registry.built(), key)

/** The lines of development's word on a missing Feature seen so far in this test: `feature`'s. */
const missingWords = (feature: string): ReadonlyArray<string> =>
  seenDiagnostics()
    .filter((seen) => seen.code === "WARDIC_FEATURE_MISSING")
    .map((seen) => seen.line)
    .filter((line) => line.includes(`needs the \`${feature}\` Feature`))

describe("a makeWard's wards read only the Features they're given (#1124's PR 4, Q16 (b))", () => {
  it("MF1: one that drags loads no `drag`: a drag moves nothing, and development says so once for two", async () => {
    allowDiagnostic("WARDIC_FEATURE_MISSING", "MF1's wards drag with no `drag` given, on purpose")
    const scene = mountPieces([() => createWard({ drag: "x", dragMomentum: false }), () => createWard({ drag: "x", dragMomentum: false })])
    await settle()
    // Past where a load it started would have landed.
    await wait(300)
    const moved = await draggedBy(scene.pieces()[0]!)
    expect(built(scene.registry(), Keys.DragGesture), "no `drag` loaded").toBe(false)
    expect(Math.abs(moved), "a drag moves nothing").toBeLessThan(2)
    const words = missingWords("drag")
    expect(words, "one word for two wards").toHaveLength(1)
    expect(words[0]).toContain("Its drag (`drag`)")
    expect(words[0]).toContain("`makeWard({ features })`")
  })

  it("MF2: one that lays out loads no `layout`, and one whose target shows an oklch() no `colors`: each said once", async () => {
    allowDiagnostic("WARDIC_FEATURE_MISSING", "MF2's wards lay out and show an oklch() with neither given, on purpose")
    const scene = mountPieces([
      () => createWard({ layout: true }),
      () => createWard({ initial: { "background-color": "rgb(0, 0, 0)" }, animate: { "background-color": "oklch(0.7 0.1 200)" }, transition: QUICK }),
    ])
    await settle()
    await wait(300)
    expect(built(scene.registry(), Keys.ProjectionNodes), "no `layout` loaded").toBe(false)
    expect(built(scene.registry(), Keys.Colors), "no `colors` loaded").toBe(false)
    const [laidOut, coloured] = [missingWords("layout"), missingWords("colors")]
    expect(laidOut).toHaveLength(1)
    expect(laidOut[0]).toContain("A layout prop")
    expect(coloured).toHaveLength(1)
    // As its target shows it, before any leg starts: `wardWith`'s word on a colour as written.
    expect(coloured[0]).toContain("The colour `oklch(0.7 0.1 200)` needs the `colors` Feature")
  })

  it("MF3: one whose var() resolves to an oklch() as its leg starts loads no `colors`, and says so naming both", async () => {
    allowDiagnostic("WARDIC_FEATURE_MISSING", "MF3's ward shows a var() holding an oklch() with no `colors` given, on purpose")
    // A Wardic scope: a page of its own, whose word on `colors` MF2's doesn't take.
    const scene = mountPieces([() => createWard({ initial: { "background-color": "rgb(0, 0, 0)" }, animate: { "background-color": "var(--mf-wide)" }, transition: QUICK })], (inner) => (
      <div style={{ "--mf-wide": "oklch(0.6 0.12 140)" }}>{createWardicScope({ env: DomLive }).within(inner)}</div>
    ))
    await settle()
    await wait(300)
    expect(built(scene.registry(), Keys.Colors), "no `colors` loaded").toBe(false)
    const words = missingWords("colors")
    expect(words).toHaveLength(1)
    expect(words[0]).toContain("`var(--mf-wide)`")
    expect(words[0]).toContain("oklch(0.6 0.12 140)")
  })

  it("MF4: a makeWard given `drag` drags, and says nothing", async () => {
    const dragging = makeWard({ env: DomLive, features: [domAnimation, drag] })
    const scene = mountPieces([() => dragging.createWard({ drag: "x", dragMomentum: false })])
    await settle()
    expect(await draggedBy(scene.pieces()[0]!), "dragged").toBeGreaterThan(40)
  })

  it("MF5: the hooks' createWard, with nothing set up, still loads `drag` as a ward first uses it, and drags", async () => {
    let ward!: HookWard
    const scene = mountPieces([
      () => {
        ward = createWardWithNothingSetUp({ drag: "x", dragMomentum: false })
        return ward
      },
    ])
    await until(() => built(scene.registry(), Keys.DragGesture), 5000, "`drag` loaded")
    await ward.next("ready")
    expect(await draggedBy(scene.pieces()[0]!), "dragged").toBeGreaterThan(40)
  })
})
