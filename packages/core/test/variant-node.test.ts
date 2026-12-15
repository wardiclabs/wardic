import * as Reactivity from "@wardic/core/unstable/Reactivity"
import * as VariantNode from "@wardic/core/unstable/VariantNode"
import type * as VariantTree from "@wardic/core/unstable/VariantTree"
import { describe, expect, it } from "@effect/vitest"
import { testReactivity } from "./ward-cases.ts"

/**
 * A ward's place in variant orchestration, core's (#1124's 3b, Q8): what a leader hands its followers, their
 * stagger, `when`, and a leave together, over a binding's Reactivity, here one with no memo of its own.
 */

/** A node over `config`, read where it's read, under `parent`. */
const nodeOf = (reactivity: ReturnType<typeof testReactivity>["reactivity"], config: () => VariantTree.VariantConfig, parent?: VariantTree.WardicVariantContextValue, leaving?: () => boolean) =>
  VariantNode.make(reactivity, { config, at: config(), parent, leaving })

const VARIANTS = { open: { x: 1 }, closed: { x: 0 } }

describe("V1: names handed down", () => {
  it("a follower takes its leader's names, and follows them as they change", () => {
    const { reactivity } = testReactivity()
    let name = "open"
    const leader = nodeOf(reactivity, () => ({ variants: VARIANTS, animate: name }))
    const follower = nodeOf(reactivity, () => ({ variants: VARIANTS }), leader.provided)
    expect(follower.inherited?.variant()).toBe("open")
    name = "closed"
    expect(follower.inherited?.variant()).toBe("closed")
  })

  it("a node with no names of its own passes its parent's on, and makes nothing", () => {
    const { reactivity } = testReactivity()
    const leader = nodeOf(reactivity, () => ({ variants: VARIANTS, animate: "open" }))
    const plain = nodeOf(reactivity, () => ({}), leader.provided)
    expect(plain.provided).toBe(leader.provided)
    expect(plain.inherited).toBeUndefined()
    expect(plain.extraDelay).toBeUndefined()
  })
})

describe("V2: a stagger", () => {
  it("followers start each after the last, by the leader's `delayChildren` and `staggerChildren`", () => {
    const { reactivity } = testReactivity()
    const leader = nodeOf(reactivity, () => ({ variants: VARIANTS, animate: "open", transition: { delayChildren: 0.1, staggerChildren: 0.05 } }))
    const followers = [0, 1, 2].map(() => nodeOf(reactivity, () => ({ variants: VARIANTS }), leader.provided))
    expect(followers.map((follower) => follower.extraDelay?.(undefined))).toEqual([0.1, 0.15000000000000002, 0.2])
  })
})

describe("V3: `when`", () => {
  it("`beforeChildren` holds a follower until its leader settles at its name", () => {
    const { reactivity } = testReactivity()
    const leader = nodeOf(reactivity, () => ({ variants: VARIANTS, animate: "open", transition: { when: "beforeChildren" } }))
    const follower = nodeOf(reactivity, () => ({ variants: VARIANTS }), leader.provided)
    expect(follower.canStart()).toBe(false)
    leader.onFrame(true)
    expect(follower.canStart()).toBe(true)
  })

  it("`afterChildren` holds the leader until every follower has settled", () => {
    const { reactivity } = testReactivity()
    const leader = nodeOf(reactivity, () => ({ variants: VARIANTS, animate: "open", transition: { when: "afterChildren" } }))
    const first = nodeOf(reactivity, () => ({ variants: VARIANTS }), leader.provided)
    const second = nodeOf(reactivity, () => ({ variants: VARIANTS }), leader.provided)
    expect(leader.canStart()).toBe(false)
    first.onFrame(true)
    expect(leader.canStart()).toBe(false)
    second.onFrame(true)
    expect(leader.canStart()).toBe(true)
  })

  it("a follower ended no longer holds its leader", () => {
    const { reactivity } = testReactivity()
    const leader = nodeOf(reactivity, () => ({ variants: VARIANTS, animate: "open", transition: { when: "afterChildren" } }))
    const follower = nodeOf(reactivity, () => ({ variants: VARIANTS }), leader.provided)
    expect(leader.canStart()).toBe(false)
    follower.dispose()
    expect(leader.canStart()).toBe(true)
  })
})

describe("V4: a leave together", () => {
  it("a follower leaves while the leader whose names it takes leaves", () => {
    const { reactivity } = testReactivity()
    let leaving = false
    const leader = nodeOf(reactivity, () => ({ variants: VARIANTS, animate: "open" }), undefined, () => leaving)
    const follower = nodeOf(reactivity, () => ({ variants: VARIANTS }), leader.provided)
    expect(follower.inherited?.leaving?.()).toBe(false)
    leaving = true
    expect(follower.inherited?.leaving?.()).toBe(true)
  })
})

describe("V5: a settle its spine reports every frame", () => {
  it("a leader's settle is written only as it changes, however often its spine reports it", () => {
    const { reactivity: base } = testReactivity()
    // A binding's signal that hears every write, the same value's too.
    let writes = 0
    const reactivity: Reactivity.Reactivity = {
      ...base,
      signal: <A>(initial: A) => {
        const [read, write] = Reactivity.signalOf(base)(initial)
        const counted = (value: A): void => {
          writes += 1
          write(value)
        }
        return [read, counted] as const
      },
    }
    const leader = nodeOf(reactivity, () => ({ variants: VARIANTS, animate: "open", transition: { when: "beforeChildren" } }))
    const follower = nodeOf(reactivity, () => ({ variants: VARIANTS }), leader.provided)
    const before = writes
    leader.onFrame(false)
    leader.onFrame(false)
    expect(writes).toBe(before)
    leader.onFrame(true)
    expect(writes).toBe(before + 1)
    leader.onFrame(true)
    leader.onFrame(true)
    expect(writes).toBe(before + 1)
    expect(follower.canStart()).toBe(true)
  })

  it("a signal made of a trigger, for a binding with none of its own, hears no write of the value it holds", () => {
    const { reactivity, notices } = testReactivity()
    const [read, write] = Reactivity.signalOf(reactivity)(1)
    write(1)
    expect(notices()).toBe(0)
    write(2)
    expect([read(), notices()]).toEqual([2, 1])
  })
})
