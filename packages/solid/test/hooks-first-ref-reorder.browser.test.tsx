// A SPIKE, not a feature (probe: hooks-first): drag-to-reorder's row written as a rune any ward
// takes, over the binding's existing group, to find out what a rune's `ref` is enough for and what
// it isn't. The rows are plain `createWards` rows, not `createReorder`'s, and `reorderable(group)` is
// the one rune that makes them reorder. With real Playwright mouse input and keys.
//
// - HS-R1: a slow drag of b past c calls `onReorder` once with the swapped order, the page follows,
//   and b stays under the pointer.
// - HS-R2: the keyboard: Space lifts a row, ArrowDown moves it, Space drops it.
//
// The page's Features are given up front (`makeWard`, `domMax`). With the hooks' own, fetched as a
// config first asks for them, the same drag reordered and then left the row a slot away from the
// pointer: a drag set up before `layout` has arrived moves the row by its own transform, not through
// the layout projection, which is what holds a dragged row where it was grabbed as its slot changes.
// The binding's own item brings its Features with it.
//
// What the rune reaches for, each marked REACH below, is the spike's result:
//
// 1. The group's controller (`group.controller`, marked internal): the only way an item joins a group.
// 2. Its ward's lifecycle (`sensedOf`, not exported), or core's ward's (`coreSensedOf`, #1124's Q12), for each drag sample inside the pointer's own
//    dispatch. The public way was tried first and reorders too: a drag sensor on its ward
//    (`createDrag(ward)`), read in an effect. But the group applies a reorder with a `flush()`, which
//    Solid refuses from inside an effect's callback and reports (FLUSH_IN_EFFECT_CALLBACK).
//
// A third went once a rune had `props`: its `tabindex`, which it wrote by hand in its `ref`, missing
// from a server's markup. It's the rune's `props` now, set through its ward's spread.
//
// And what it rebuilds from public pieces, where the binding's own item is handed the real thing:
//
// - Its layout handle. The binding's item registers its ward's projection node, which only the
//   ward's maker can hand out. Here: its slot and how far it's drawn from it, read off the element;
//   and a count of its measures, from the `onLayoutMeasure` key.
// - Its keys, by a listener in `ref` and an adapter of its own to the controller's key event: heard
//   before the page's own handlers, where the binding's item hears them after.
//
// Not attempted: the group's instructions for a screen reader (`aria-describedby` and the element
// they're read from), a keyboard lift turning the row's `whileDrag` on, keeping Enter and Space from
// a row's own press gesture, and its drag's axis read at each gesture's start (here, once at setup).
import type { JSX } from "@solidjs/web"
import type * as Box from "@wardic/core/Box"
import type * as InputSource from "@wardic/core/InputSource"
import type * as Point from "@wardic/core/Point"
import { DomLive } from "@wardic/dom"
import { domMax, type ReorderGroup, reorderGroup } from "@wardic/solid"
import * as Bool from "effect/Boolean"
import * as Option from "effect/Option"
import { createSignal, flush, For, onCleanup, untrack } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import { createRune, makeWard, type Row } from "../src/hooks/index.ts"
import { sensedOf } from "../src/ward.tsx"
import { coreSensedOf } from "../src/hooks/core-sensed.ts"

// The page's Features given up front, `drag` and `layout` among them: both there as each row mounts
// (see above for what happens when they aren't).
const { createWards } = makeWard({ env: DomLive, features: domMax })
import "./browser-commands.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, grabOffsetOf, mouse, offPointer, resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

// Rows 200 px wide and 50 px high, 10 px apart, at left 40 and top 40: inside the test iframe's 414 px.
const CSS =
  ".sr-list{position:absolute;left:40px;top:40px;display:flex;flex-direction:column;gap:10px;margin:0;padding:0;width:200px}" +
  ".sr-row{width:200px;height:50px;box-sizing:border-box;border:1px solid #333;background:#fc9;list-style:none}"

/** A DOM key's name as the controller names it. */
const KEYS: Readonly<Record<string, InputSource.Key>> = {
  " ": "space",
  Enter: "enter",
  Escape: "escape",
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  Home: "home",
  End: "end",
}

/** A ward's `drag` for a group's axis: both ways for a grid's. */
const dragAlong = (axis: "x" | "y" | "xy"): true | "x" | "y" => {
  if (axis === "xy") return true
  return axis
}

/** How far `subject` is drawn from its slot: its transform's own translation, a drag's or a layout animation's. */
const drawnFromSlot = (subject: HTMLElement): Point.Point => {
  const drawn = new DOMMatrix(getComputedStyle(subject).transform)
  return { x: drawn.e, y: drawn.f }
}

/** `subject`'s slot on screen: where it's drawn, less how far that is from its slot. */
const slotOf = (subject: HTMLElement): Box.Box => {
  const drawn = subject.getBoundingClientRect()
  const from = drawnFromSlot(subject)
  return { x: { min: drawn.left - from.x, max: drawn.right - from.x }, y: { min: drawn.top - from.y, max: drawn.bottom - from.y } }
}

/**
 * A row of `group`, as a rune: given to a plain ward, it drags along the group's axis, and the
 * group reorders by it, with the pointer and with the keys. A function of the row, for its item.
 */
const reorderable =
  <T,>(group: ReorderGroup<T>) =>
  (row: Row<T>) =>
    createRune((ward) => {
      // Its setup, once for its ward: what joins it to the group, and what tells the group of its drag.
      const value = untrack(() => row.item)
      // The Subject it's on now, for the group to read: its `ref` keeps it.
      let onShow: HTMLElement | undefined
      let measures = 0
      // REACH 1: the group's controller.
      const driver = group.controller.item(value, () => Option.fromUndefinedOr(onShow))
      onCleanup(driver.dispose)
      // REACH 2: its ward's lifecycle, for each sample as the drag makes it: core's ward's samples where it runs on it.
      const sensed = sensedOf(ward)
      if (sensed !== undefined) onCleanup(sensed.lifecycle.listenSamples(driver.onSample))
      const onCore = coreSensedOf(ward)
      if (onCore !== undefined) onCleanup(onCore.listenSamples(driver.onSample))
      const axis = untrack(group.axis)
      return {
        layout: true,
        drag: dragAlong(axis),
        dragSnapToOrigin: true,
        onLayoutMeasure: () => {
          measures += 1
        },
        // What it sets on its Subject: focusable, for its keys. In a server's markup too.
        props: { tabindex: 0 },
        // Its half for each Subject: its handle with the group, and its keys.
        ref: (subject) => {
          onShow = subject
          const leave = driver.register({
            layoutBox: () => Option.some(slotOf(subject)),
            dragOffset: () => drawnFromSlot(subject),
            layoutVersion: () => measures,
            setLifted: (lifted) => {
              subject.style.zIndex = Bool.match(lifted, { onTrue: () => "1", onFalse: () => "" })
            },
          })
          const onKey = (event: KeyboardEvent): void =>
            driver.onKey({
              type: "down",
              key: KEYS[event.key] ?? "other",
              repeat: event.repeat,
              timeStamp: event.timeStamp,
              fromTarget: event.target === subject,
              handled: event.defaultPrevented,
              handle: () => event.preventDefault(),
              // A list item does nothing of its own with a key.
              action: "none",
              raw: event,
            })
          const onBlur = (): void => driver.onBlur()
          const onDown = (): void => driver.onPress()
          subject.addEventListener("keydown", onKey)
          subject.addEventListener("focusout", onBlur)
          subject.addEventListener("pointerdown", onDown)
          return () => {
            leave()
            subject.removeEventListener("keydown", onKey)
            subject.removeEventListener("focusout", onBlur)
            subject.removeEventListener("pointerdown", onDown)
            onShow = undefined
          }
        },
      }
    })

interface Scene {
  readonly reorders: ReadonlyArray<ReadonlyArray<string>>
  readonly row: (value: string) => HTMLElement
  /** The values of the rows on the page, in the document's order. */
  readonly dom: () => string
}

/** A list of four: the binding's own group on the list, and plain rows that take `reorderable(group)`. */
const mountList = async (): Promise<Scene> => {
  const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c", "d"])
  const reorders: Array<ReadonlyArray<string>> = []
  let ready: Promise<unknown> = Promise.resolve()
  const List = (): JSX.Element => {
    const group = reorderGroup<string>({
      values: order,
      axis: "y",
      onReorder: (next) => {
        reorders.push(next)
        setOrder(next)
      },
    })
    const rows = createWards(order, reorderable(group))
    ready = Promise.all(untrack(rows).map((row) => row.next("ready")))
    return (
      <div>
        <style>{CSS}</style>
        <ul class="sr-list" {...group}>
          <For each={rows()}>
            {(row) => (
              <li class="sr-row" data-value={row.item} {...row}>
                {row.item}
              </li>
            )}
          </For>
        </ul>
      </div>
    )
  }
  const { host } = mount(() => <List />)
  await ready
  await settle()
  return {
    reorders,
    row: (value) => host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement,
    dom: () => [...host.querySelectorAll<HTMLElement>("[data-value]")].map((el) => el.dataset.value as string).join(""),
  }
}

const joined = (orders: ReadonlyArray<ReadonlyArray<string>>): ReadonlyArray<string> => orders.map((order) => order.join(""))

describe("a reorder row as a rune (probe: hooks-first, a spike)", () => {
  it("HS-R1: a slow drag of b past c calls onReorder once with the swapped order, and the page follows", async () => {
    const s = await mountList()
    expect(s.dom(), "the list's order as it's made").toBe("abcd")
    const g = centreOf(s.row("b"))
    const grabOffset = grabOffsetOf(s.row("b"), g)
    const to = add(g, 0, 46)
    await mouse.down(g)
    await glide(g, to, 23, 20)
    await wait(400)
    expect(joined(s.reorders)).toEqual(["acbd"])
    expect(s.dom(), "the page follows").toBe("acbd")
    expect(offPointer(s.row("b"), to, grabOffset), "b under the pointer").toBeLessThan(1)
    await mouse.up(to)
    await settle()
    flush()
    expect(s.dom(), "and stays so once it's let go").toBe("acbd")
  })

  it("HS-R2: the keyboard: Space lifts a row, ArrowDown moves it, Space drops it", async () => {
    const s = await mountList()
    s.row("b").focus()
    await commands.realKey("press", "Space")
    await commands.realKey("press", "ArrowDown")
    await settle()
    expect(joined(s.reorders), "moved a place down").toEqual(["acbd"])
    await commands.realKey("press", "Space")
    await settle()
    expect(s.dom()).toBe("acbd")
  })
})
