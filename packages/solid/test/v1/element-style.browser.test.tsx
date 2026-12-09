// An element's `style` as the flush gate switches it (ADR-0034; `src/element-style.ts`), on
// `Style.over` and `Style.without` (#132's PR 3): a Reorder item's layering, where a base style
// (its `touch-action`) sits between the drag defaults and the user's style.
//
// - ES1: before the first commit, the Starting style over the user's, over the base, over the drag
//   defaults: the user's `touch-action` wins over the base's, and the base's over the defaults'.
// - ES2: from the first commit, the user's over the base and the defaults, without the keys the
//   gate holds, and without the Starting style.
// - ES3: a change of the keys the gate holds re-runs `style` only when it takes or lets go of a
//   key the element's style sets: the base's or the defaults' as much as the user's.
//
// A fresh entry (#414), and its element's read of the style as it's made, before the restart:
//
// - ES4: a restart nothing saw coming re-runs `style`, onto its Starting style until the first commit.
// - ES5: an element seen coming reads the entry's Starting style whatever the gate has committed,
//   and a restart with that style doesn't re-run it. What read `style` as the gate had it is
//   re-run, as it ever was.
// - ES6: a restart with another Starting style than the one it read re-runs it.
// - ES7: `style` read as the gate has it after the entry was seen: the restart re-runs that read,
//   and not the element's own.
// - ES8: an element taken for an entry that mounts as it was reads its style again; with none taken
//   for one, nothing runs.
// - ES9: two elements seen coming, given different Starting styles: the restart re-runs both.
import * as Style from "@wardic/dom/Style"
import * as DomValues from "@wardic/dom/unstable/DomValues"
import { createMemo, createRoot, createSignal } from "solid-js"
import { describe, expect, it } from "vitest"
import { AtomRegistry } from "effect/reactivity"
import { createElementStyle } from "@wardic/dom/unstable/ElementStyle"
import * as LiveStyle from "@wardic/dom/unstable/LiveStyle"
import { reactivity } from "../../src/v1/solid-reactivity.ts"

/** An element's style over `user`, a base and x-axis drag defaults, and how often `style` has run. */
const elementStyle = (user: object) =>
  createRoot((dispose) => {
    const [userStyle] = createSignal<object | undefined>(user)
    const es = createElementStyle({
      userStyle,
      starting: { opacity: 0 },
      startingWith: (routed) => ({ opacity: 0, ...routed }),
      live: LiveStyle.createLiveStyle({ registry: AtomRegistry.make, reactivity, ownValues: DomValues.ownValues }),
      defaults: Style.dragDefaults("x"),
      base: () => ({ "touch-action": "pan-x", position: "relative", "-webkit-touch-callout": "default" }),
      reactivity,
    })
    let runs = 0
    const style = createMemo(() => {
      runs++
      return es.style(userStyle()) as Record<string, unknown>
    })
    const commit = (): void => es.hooks.beforeFirstCommit?.()
    const held = (keys: ReadonlyArray<string>): void => es.hooks.onHeld?.(keys)
    /**
     * An element's read of the style, seen coming with `starting`: `entering` as it's made, and
     * `style` at every run after, as its ward reads it.
     */
    const coming = (starting: Record<string, unknown>) => {
      let read = 0
      const mine = createMemo(() => {
        read++
        if (read === 1) return es.entering(userStyle(), starting) as Record<string, unknown>
        return es.style(userStyle()) as Record<string, unknown>
      })
      return { style: mine, runs: () => read }
    }
    /** The style as the gate has it, read anew: what a computation made now reads. */
    const read = (): Record<string, unknown> => es.style(userStyle()) as Record<string, unknown>
    return { style, commit, held, runs: () => runs, coming, read, restart: es.restart, notFresh: es.notFresh, dispose }
  })

describe("an element's style, switched by its flush sink (ADR-0034, #132's PR 3)", () => {
  it("ES1: before the first commit, the Starting style over the user's, over the base, over the defaults", () => {
    const e = elementStyle({ "touch-action": "auto", color: "red" })
    expect(e.style()).toMatchObject({
      opacity: 0,
      color: "red",
      "touch-action": "auto",
      position: "relative",
      "-webkit-touch-callout": "default",
      "user-select": "none",
    })
    e.dispose()
  })

  it("ES2: from the first commit, the user's over the base and the defaults, without the held keys or the Starting style", () => {
    const e = elementStyle({ "touch-action": "auto", color: "red" })
    e.commit()
    e.held(["opacity", "color"])
    const style = e.style()
    expect(style).toMatchObject({ "touch-action": "auto", position: "relative", "user-select": "none" })
    expect("opacity" in style, "the Starting style's key goes").toBe(false)
    expect("color" in style, "a held key goes").toBe(false)
    e.dispose()
  })

  it("ES3: a held-keys change re-runs style only when it touches a key the style sets, the base's too", () => {
    const e = elementStyle({ color: "red" })
    e.commit()
    e.style()
    const runs = e.runs()
    e.held(["opacity", "transform"])
    e.style()
    expect(e.runs(), "keys no layer sets: style isn't re-run").toBe(runs)
    e.held(["opacity", "transform", "position"])
    expect("position" in e.style(), "the base's key, now held, goes").toBe(false)
    expect(e.runs(), "a key the base sets re-runs it").toBe(runs + 1)
    e.held(["opacity", "transform", "position", "userSelect"])
    expect("user-select" in e.style(), "the defaults' key, now held, goes").toBe(false)
    expect(e.runs(), "a key the defaults set re-runs it").toBe(runs + 2)
    e.dispose()
  })

  it("ES4: a restart nothing saw coming re-runs style, which reads its Starting style until the next first commit", () => {
    const e = elementStyle({ color: "red" })
    e.commit()
    expect("opacity" in e.style(), "committed: no Starting style").toBe(false)
    const runs = e.runs()
    e.restart({ opacity: 0.25 })
    expect(e.style(), "the new Starting style over the user's").toMatchObject({ opacity: 0.25, color: "red" })
    expect(e.runs(), "told by one re-run").toBe(runs + 1)
    e.commit()
    expect("opacity" in e.style(), "and gone again from its first commit").toBe(false)
    e.dispose()
  })

  it("ES5: an element seen coming reads its Starting style whatever the gate committed, and its restart re-runs every read but its own", () => {
    const e = elementStyle({ color: "red" })
    e.commit()
    e.held(["opacity"])
    // What read the style before the entry was seen: the last element's, in a ward's use.
    e.style()
    const before = e.runs()
    const next = e.coming({ opacity: 0.25 })
    expect(next.style(), "the entry's Starting style, though the last element's commit stands").toMatchObject({ opacity: 0.25, color: "red" })
    e.restart({ opacity: 0.25 })
    expect(next.runs(), "it read this already: not run again").toBe(1)
    expect(next.style()).toMatchObject({ opacity: 0.25 })
    expect(e.runs(), "what read the style as the gate had it is told, as it ever was").toBe(before + 1)
    expect(e.style(), "and reads the entry's too").toMatchObject({ opacity: 0.25, color: "red" })
    e.commit()
    expect(next.runs(), "its first commit re-runs it").toBe(2)
    expect("opacity" in next.style(), "to the user's style").toBe(false)
    expect(e.runs(), "and the other").toBe(before + 2)
    e.dispose()
  })

  it("ES6: a restart with another Starting style than the one it read re-runs it", () => {
    const e = elementStyle({ color: "red" })
    e.commit()
    const next = e.coming({ opacity: 0.25 })
    e.restart({ opacity: 0.5 })
    expect(next.runs(), "run again").toBe(2)
    expect(next.style(), "with the restart's").toMatchObject({ opacity: 0.5 })
    e.dispose()
  })

  it("ES7: style read as the gate has it after the entry was seen: the restart re-runs that read, and not the element's own", () => {
    const e = elementStyle({ color: "red" })
    e.commit()
    const next = e.coming({ opacity: 0.25 })
    // Another reader, made after the entry was seen coming: it reads the last element's commit.
    const late = createRoot(() => createMemo(() => "opacity" in e.read()))
    expect(late(), "as the gate has it").toBe(false)
    e.restart({ opacity: 0.25 })
    expect(late(), "told of the entry").toBe(true)
    expect(next.runs(), "the element's own read has it").toBe(1)
    expect(next.style()).toMatchObject({ opacity: 0.25 })
    e.dispose()
  })

  it("ES8: an element taken for an entry that mounts as it was reads its style again, and nothing runs when none was", () => {
    const e = elementStyle({ color: "red" })
    e.commit()
    e.style()
    const runs = e.runs()
    e.notFresh()
    expect(e.runs(), "no entry seen: nothing to put right").toBe(runs)
    const next = e.coming({ opacity: 0.25 })
    expect(next.style()).toMatchObject({ opacity: 0.25 })
    e.notFresh()
    expect(next.runs(), "run again").toBe(2)
    expect("opacity" in next.style(), "as the gate has it: no Starting style").toBe(false)
    e.notFresh()
    expect(next.runs(), "once").toBe(2)
    e.dispose()
  })

  it("ES9: two elements seen coming, given different Starting styles: the restart re-runs both", () => {
    const e = elementStyle({ color: "red" })
    e.commit()
    const first = e.coming({ opacity: 0.25 })
    const second = e.coming({ opacity: 0.5 })
    e.restart({ opacity: 0.5 })
    expect(first.runs(), "the one given another").toBe(2)
    expect(first.style()).toMatchObject({ opacity: 0.5 })
    expect(second.style(), "and the one given this, told with it").toMatchObject({ opacity: 0.5 })
    e.dispose()
  })
})
