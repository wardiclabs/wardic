// `createReorder(list, ...runes)` (probe: hooks-first), with real Playwright mouse input and keys:
// the list's group and a row for each item, with no `Reorder.Group`, no `Reorder.Item` and no provider.
//
// - HR1: a slow drag of b past c calls `onReorder` once with the swapped order; the rows and the DOM
//   follow; b stays under the pointer.
// - HR2: a rune is every row's: `whileDrag` scales the row held. A row is a tab stop, described by the
//   group's instructions.
// - HR3: `list.move(item, toIndex)` reorders through `onReorder`, and the rows follow.
// - HR4: the keyboard: Space lifts a row, ArrowDown moves it, Space drops it.
// - HR5: the group's events of one drag, heard through `when`: its hold's start, its reorder's end, its
//   hold's end.
// - HR6: an item taken out of the list leaves by its row's exit, kept until then, and the rest still
//   reorder by a drag.
// - HR7: a row made of runes: one names its state while it's held, two say what that state is, joined
//   by its name; and a ward that follows the row takes the name, by a drag and by a keyboard lift.
// - RF1 (the Reorder round): a row's function rune applies: reading its ward's `dragging()`, it dims the
//   row while it's held, and the other runes' keys still do theirs (`whileDrag`'s scale).
// - RF2: a row that follows a leader takes its names: the rows go to the leader's `"shown"`, and back with
//   its `"hidden"`, each by its own variant.
// - RF3: a row tells `"ready"` once its Features are in: `next("ready")` resolves.
// - RF4: a row's `focusing()` is its focus: true once Tab reaches it, false once Tab moves on.
// - RF5 (moved from the scopes round's Q46): rows reordered from the keyboard as soon as they're on the
//   page, before a frame, slide to their new places and land in their slots: a row brings `layout`
//   with `drag`.
// - RK1 (the Reorder round's `key`): items made again (new objects, the same ids) keep their rows, the
//   same elements, and a drag after it reorders, `onReorder` handed the objects the list holds now.
// - RK2: a hold survives the list made again: mid-drag, b goes on past d; lifted, an arrow still moves
//   a; each hold's events tell its places by key, and its item as the list holds it now.
// - RL1 (the list as a rune; LW1 in the round's grill, renamed apart from listening-ward's LW tests): a
//   list given to a ward beside its own runes, `createWard(fade, list)`:
//   its element fades in by the ward, keeps the group's style, still reorders by a drag and by the
//   keys, and its rows are described by the group's instructions.
// - RT1 (where nothing tested it; a grip since behaviour-runes, Q30): a drag handle: rows given a grip of
//   their own are dragged by it, not by their body, and take no touch-action of the group's.
// - RT2: `axis: "x"`: a row reorders a past b and c, a staying under the pointer.
// - RT3: `axis: "xy"`: in a wrapped grid, a dragged down and right lands past e.
// - RT4: a store's values reorder by a drag and by the keys, the store set from `onReorder`.
//   RT5 (a server's markup) and RT6 (hydration) are in their own files.
// - LI1 (RW1 of the Reorder round, moved to `list.item`, probe: behaviour-runes, Q10): rows made by hand,
//   `createWard(list.item(item), ...runes)` in an app's own `<For>`: each row takes the app's shared runes
//   and its own, b tilting while held where the rest only lift; a drag and the keys reorder them.
// - LI2 (RW2): a list as a ward's only rune, its rows made by hand of the item's behaviour alone: the
//   element is still the group's, and each row a Reorder item, a tab stop that reorders.
// - LI3 (RW3): with the list's `initial: false`, the rows made by hand as it mounts have no entrance, and
//   one made later has its own.
// Since behaviour-runes, every list here makes its own rows: `createWards` of `list.item` (`rowsFor`).
// - RG1 (the utilities): `<Reorder.Group key>` in an app's `<For keyed>`: its values made again, its
//   items keep their elements, with no exit and no entrance, and it still reorders.
import type { JSX } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Predicate from "effect/Predicate"
import { domAnimation, layout, Reorder, reorderGroup, WardicProvider } from "@wardic/solid"
import { type Accessor, createEffect, createSignal, createStore, flush, For, untrack } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import { createGrip, createReorder, createRune, createWard as rowWard, createWards, type DraggingWard, makeWard, type ReorderList, type Row, type RowRune, type RowWard, type RuneConfig, type WardsSource } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { raf, until, waitAtMost } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, grabOffsetOf, mouse, offPointer, resetScene, settle, wait } from "./reorder-scene.tsx"

// The page: the DOM's Environment, as the other hooks' tests give it. `createReorder` is the hooks'
// own export, and its rows bring what a Reorder item needs.
const { createWard } = makeWard({ env: DomLive, features: [domAnimation, layout] })

afterEach(resetScene)

// Rows 200 px wide and 50 px high, 10 px apart, at left 40 and top 40: inside the test iframe's 414 px.
const CSS =
  ".hr-list{position:absolute;left:40px;top:40px;display:flex;flex-direction:column;gap:10px;margin:0;padding:0;width:200px}" +
  ".hr-row{width:200px;height:50px;box-sizing:border-box;border:1px solid #333;background:#9cf;list-style:none}" +
  // The RT tests': a row of 80 px cells (four fit), a grid of them three to a row, and a row's handle.
  ".rt-cells,.rt-grid{position:absolute;left:40px;top:40px;display:flex;flex-direction:row;gap:10px;margin:0;padding:0}" +
  ".rt-grid{flex-wrap:wrap;width:280px}" +
  ".rt-cell{width:80px;height:50px;box-sizing:border-box;border:1px solid #333;background:#9cf;list-style:none}" +
  ".rt-handled{display:flex}.rt-handle{width:40px;height:50px;background:gray;touch-action:none}"

interface Scene {
  readonly list: ReorderList<string>
  /** The rows' wards, in the list's order. */
  readonly wards: () => ReadonlyArray<RowWard<string>>
  readonly reorders: ReadonlyArray<ReadonlyArray<string>>
  readonly heard: ReadonlyArray<string>
  readonly setOrder: (next: ReadonlyArray<string>) => void
  readonly row: (value: string) => HTMLElement
  /** The values of the rows on the page, in the document's order. */
  readonly dom: () => string
  /** The rows the hook gives, in its order. */
  readonly rows: () => string
}

/** The rows an app makes of a list (probe: behaviour-runes, Q10): `createWards` of each item's behaviour and `runes`. */
const rowsFor = <T,>(list: ReorderList<T>, each: Accessor<ReadonlyArray<T>> | WardsSource<T>, ...runes: ReadonlyArray<RowRune<T, RuneConfig>>): (() => ReadonlyArray<RowWard<T> & DraggingWard>) =>
  createWards(each, (row: Row<T>) => list.item(row.item), ...runes) as () => ReadonlyArray<RowWard<T> & DraggingWard>

/** A list of four on `createReorder`, its reorders and its group's events recorded. */
const mountList = async (...runes: ReadonlyArray<RowRune<string>>): Promise<Scene> => {
  const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c", "d"])
  const reorders: Array<ReadonlyArray<string>> = []
  const heard: Array<string> = []
  let list!: ReorderList<string>
  let rows!: () => ReadonlyArray<RowWard<string>>
  const List = (): JSX.Element => {
    list = createReorder({
      each: order,
      onReorder: (next) => {
        reorders.push(next)
        setOrder(next)
      },
    })
    rows = rowsFor(list, order, ...(runes as ReadonlyArray<RowRune<string, RuneConfig>>))
    createEffect(list.when("holdStart"), (start) => {
      heard.push(`holdStart ${start.value}`)
    })
    createEffect(list.when("reorderEnd"), (end) => {
      heard.push(`reorderEnd ${end.value} ${end.values.join("")}`)
    })
    createEffect(list.when("holdEnd"), () => {
      heard.push("holdEnd")
    })
    return (
      <div>
        <style>{CSS}</style>
        <ul class="hr-list" {...list}>
          <For each={rows()}>
            {(row) => (
              <li class="hr-row" data-value={row.item} {...row}>
                {row.item}
              </li>
            )}
          </For>
        </ul>
      </div>
    )
  }
  const { host } = mount(() => <List />)
  await settle()
  const values = (): Array<string> => [...host.querySelectorAll<HTMLElement>("[data-value]")].map((el) => el.dataset.value as string)
  return {
    list,
    wards: () => rows(),
    reorders,
    heard,
    setOrder: (next) => {
      setOrder(next)
      flush()
    },
    row: (value) => host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement,
    dom: () => values().join(""),
    rows: () => rows().map((row) => row.item).join(""),
  }
}

const joined = (orders: ReadonlyArray<ReadonlyArray<string>>): ReadonlyArray<string> => orders.map((order) => order.join(""))

describe("createReorder (probe: hooks-first)", () => {
  it("HR1: a slow drag of b past c calls onReorder once with the swapped order; the rows and the DOM follow; b stays under the pointer", async () => {
    const s = await mountList()
    expect(s.dom(), "the list's order as it's made").toBe("abcd")
    const b = s.row("b")
    const g = centreOf(b)
    const grabOffset = grabOffsetOf(b, g)
    const to = add(g, 0, 46)
    await mouse.down(g)
    await glide(g, to, 23, 20)
    await wait(400)
    expect(joined(s.reorders)).toEqual(["acbd"])
    expect(s.dom(), "the DOM follows").toBe("acbd")
    expect(s.rows(), "and the rows the hook gives").toBe("acbd")
    expect(offPointer(s.row("b"), to, grabOffset), "b under the pointer").toBeLessThan(1)
    await mouse.up(to)
    await settle()
  })

  it("HR2: a rune is every row's: whileDrag scales the row held; a row is a tab stop, described by the group's instructions", async () => {
    const s = await mountList({ whileDrag: { scale: 1.1 } })
    const b = s.row("b")
    expect(b.getAttribute("tabindex"), "a tab stop for the keyboard reorder").toBe("0")
    const describedBy = b.getAttribute("aria-describedby")
    expect(describedBy, "described by the group's instructions").not.toBe(null)
    expect(document.getElementById(describedBy as string)?.textContent ?? "", "which are on the page").not.toBe("")
    const g = centreOf(b)
    await mouse.down(g)
    await glide(g, add(g, 0, 10), 5, 20)
    let previous = 0
    await until(() => {
      const width = b.getBoundingClientRect().width
      const settled = width > 215 && Math.abs(width - previous) < 0.01
      previous = width
      return settled
    })
    expect(b.getBoundingClientRect().width).toBeCloseTo(220, 0)
    await mouse.up(add(g, 0, 10))
    await settle()
  })

  it("HR3: list.move reorders through onReorder, and the rows follow", async () => {
    const s = await mountList()
    s.list.move("a", 2)
    flush()
    await settle()
    expect(joined(s.reorders)).toEqual(["bcad"])
    expect(s.dom()).toBe("bcad")
    expect(s.rows()).toBe("bcad")
  })

  it("HR4: the keyboard: Space lifts a row, ArrowDown moves it, Space drops it", async () => {
    const s = await mountList()
    s.row("b").focus()
    await commands.realKey("press", "Space")
    await commands.realKey("press", "ArrowDown")
    await settle()
    expect(joined(s.reorders), "moved a place down").toEqual(["acbd"])
    await commands.realKey("press", "ArrowDown")
    await settle()
    await commands.realKey("press", "Space")
    await settle()
    expect(joined(s.reorders)).toEqual(["acbd", "acdb"])
    expect(s.dom()).toBe("acdb")
    expect(document.activeElement, "the focus still on the row moved").toBe(s.row("b"))
  })

  it("HR5: the group's events of one drag: its hold's start, its reorder's end, its hold's end", async () => {
    const s = await mountList()
    const g = centreOf(s.row("b"))
    const to = add(g, 0, 46)
    await mouse.down(g)
    await glide(g, to, 23, 20)
    await wait(300)
    await mouse.up(to)
    await until(() => s.heard.includes("holdEnd"), 3000, "the hold's end heard")
    expect(s.heard).toEqual(["holdStart b", "reorderEnd b acbd", "holdEnd"])
  })

  it("HR6: an item taken out of the list leaves by its row's exit, kept until then, and the rest still reorder by a drag", async () => {
    const s = await mountList({ exit: { opacity: 0 }, transition: { opacity: { type: "tween", duration: 0.3 } } })
    const b = s.row("b")
    s.setOrder(["a", "c", "d"])
    expect(b.isConnected, "kept on the page as it leaves").toBe(true)
    let faded = false
    await until(
      () => {
        const opacity = Number(getComputedStyle(b).opacity)
        if (b.isConnected && opacity > 0.05 && opacity < 0.95) faded = true
        return !b.isConnected
      },
      3000,
      "b gone",
    )
    expect(faded, "by its exit").toBe(true)
    expect(s.dom()).toBe("acd")
    await settle()
    // The three left: a slow drag of a past c.
    const g = centreOf(s.row("a"))
    const to = add(g, 0, 46)
    await mouse.down(g)
    await glide(g, to, 23, 20)
    await wait(400)
    expect(joined(s.reorders)).toEqual(["cad"])
    expect(s.dom()).toBe("cad")
    await mouse.up(to)
    await settle()
  })

  it("HR7: a row made of runes joined by a state's name, and a ward that follows the row takes the name, by a drag and by a keyboard lift", async () => {
    const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c"])
    const List = (): JSX.Element => {
      const list = createReorder({ each: order, onReorder: setOrder })
      const rows = rowsFor(
        list,
        order,
        // What a row calls being held; what that is, in two runes; and how it gets there.
        { whileDrag: "held" },
        { variants: { held: { scale: 1.1 } } },
        { variants: { held: { opacity: 0.8 } } },
        { transition: { type: "tween", duration: 0.1 } },
      )
      return (
        <div>
          <style>{CSS}</style>
          <ul class="hr-list" {...list}>
            <For each={rows()}>
              {(row) => {
                // The row's grip: it names nothing itself, and says what the row's "held" means for it.
                const grip = createWard({ follow: row, initial: false, animate: { opacity: 0.4 }, variants: { held: { opacity: 1 } }, transition: { type: "tween", duration: 0.1 } })
                return (
                  <li class="hr-row" data-value={row.item} {...row}>
                    <span data-grip={row.item} {...grip}>
                      {row.item}
                    </span>
                  </li>
                )
              }}
            </For>
          </ul>
        </div>
      )
    }
    const { host } = mount(() => <List />)
    await settle()
    const row = (value: string): HTMLElement => host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement
    const grip = (value: string): HTMLElement => host.querySelector<HTMLElement>(`[data-grip="${value}"]`) as HTMLElement
    const opacityOf = (el: Element): number => Number(getComputedStyle(el).opacity)
    expect(opacityOf(grip("b")), "the grip at rest, with no entrance").toBeCloseTo(0.4, 2)
    expect(row("b").getBoundingClientRect().width).toBeCloseTo(200, 0)

    // Held by a drag: both runes' "held", and the grip's.
    const g = centreOf(row("b"))
    await mouse.down(g)
    await glide(g, add(g, 0, 8), 4, 20)
    await until(() => row("b").getBoundingClientRect().width > 219 && opacityOf(row("b")) < 0.81 && opacityOf(grip("b")) > 0.99, 3000, "b held")
    expect(row("b").getBoundingClientRect().width, "one rune's scale").toBeCloseTo(220, 0)
    expect(opacityOf(row("b")), "the other's opacity").toBeCloseTo(0.8, 2)
    expect(opacityOf(grip("a")), "a row not held, and its grip").toBeCloseTo(0.4, 2)
    await mouse.up(add(g, 0, 8))
    await until(() => row("b").getBoundingClientRect().width < 201 && opacityOf(grip("b")) < 0.41, 3000, "b at rest again")
    expect(opacityOf(row("b")), "and its own opacity back").toBeCloseTo(1, 2)

    // Lifted by the keys: the same name.
    row("c").focus()
    await commands.realKey("press", "Space")
    await until(() => row("c").getBoundingClientRect().width > 219 && opacityOf(grip("c")) > 0.99, 3000, "c lifted")
    await commands.realKey("press", "Space")
    await until(() => row("c").getBoundingClientRect().width < 201 && opacityOf(grip("c")) < 0.41, 3000, "c dropped")
  })

  it("HR8: a list spread as a member of what a hook returns puts nothing of the group's own on its element, the hook's or the binding's", async () => {
    const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b"])
    let moved!: ReorderList<string>
    const Lists = (): JSX.Element => {
      // As a custom hook hands them back: `{...made.list}`, which Solid reads as an object's keys,
      // where `{...list}` calls the group for its spread's props alone.
      const made = { list: createReorder({ each: order, onReorder: setOrder }), plain: reorderGroup({ values: order, onReorder: setOrder }) }
      moved = made.list
      const rows = rowsFor(made.list, order)
      return (
        <div>
          <style>{CSS}</style>
          <ul class="hr-list" data-list="hook" {...made.list}>
            <For each={rows()}>
              {(row) => (
                <li class="hr-row" data-value={row.item} {...row}>
                  {row.item}
                </li>
              )}
            </For>
          </ul>
          <ul data-list="binding" {...made.plain} />
        </div>
      )
    }
    const { host } = mount(() => <Lists />)
    await settle()
    const hook = host.querySelector<HTMLElement>('[data-list="hook"]') as HTMLElement
    const binding = host.querySelector<HTMLElement>('[data-list="binding"]') as HTMLElement
    expect(hook.getAttributeNames().sort(), "the hook's list: its own attributes and the group's style").toEqual(["class", "data-list", "style"])
    expect(binding.getAttributeNames().sort(), "the binding's own group, spread the same way").toEqual(["data-list", "style"])
    expect(hook.style.getPropertyValue("overflow-anchor"), "the group's style, still").toBe("none")
    // And it's still the group: a move reorders.
    moved.move("a", 1)
    flush()
    await settle()
    expect([...hook.querySelectorAll<HTMLElement>("[data-value]")].map((el) => el.dataset.value).join("")).toBe("ba")
  })

  it("RF1: a row's function rune applies: it dims the row while it's held, and the other runes' keys still do theirs", async () => {
    const dims = createRune((ward) => ({ animate: () => ({ opacity: Bool.match(ward.dragging(), { onTrue: () => 0.6, onFalse: () => 1 }) }), transition: { opacity: { type: "tween", duration: 0.1 } } }))
    const s = await mountList(dims, { whileDrag: { scale: 1.1 } })
    const b = s.row("b")
    expect(Number(getComputedStyle(b).opacity), "at rest").toBeCloseTo(1, 2)
    const g = centreOf(b)
    await mouse.down(g)
    await glide(g, add(g, 0, 10), 5, 20)
    await until(() => Math.abs(Number(getComputedStyle(b).opacity) - 0.6) < 0.01, 3000, "dimmed while it's held")
    await until(() => b.getBoundingClientRect().width > 219, 3000, "scaled by whileDrag while it's held")
    await mouse.up(add(g, 0, 10))
    await until(() => Math.abs(Number(getComputedStyle(b).opacity) - 1) < 0.01, 3000, "back once it's let go")
  })

  it("RF2: a row that follows a leader takes its names: the rows go to the leader's \"shown\", and back with its \"hidden\", each by its own variant", async () => {
    const [state, setState] = createSignal<"hidden" | "shown">("shown")
    const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b"])
    let host!: HTMLElement
    const Page = (): JSX.Element => {
      const leader = createWard({ initial: "hidden", animate: () => state() })
      const list = createReorder({ each: order, onReorder: setOrder })
      const rows = rowsFor(list, order, { follow: leader, variants: { hidden: { opacity: 0.2 }, shown: { opacity: 0.7 } }, transition: { type: "tween", duration: 0.1 } })
      return (
        <div {...leader}>
          <style>{CSS}</style>
          <ul class="hr-list" {...list}>
            <For each={rows()}>{(row) => <li class="hr-row" data-value={row.item} {...row} />}</For>
          </ul>
        </div>
      )
    }
    host = mount(() => <Page />).host
    const opacityOf = (value: string): number => Number(getComputedStyle(host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement).opacity)
    await until(() => Math.abs(opacityOf("a") - 0.7) < 0.01 && Math.abs(opacityOf("b") - 0.7) < 0.01, 3000, "both rows at the leader's \"shown\"")
    setState("hidden")
    flush()
    await until(() => Math.abs(opacityOf("a") - 0.2) < 0.01 && Math.abs(opacityOf("b") - 0.2) < 0.01, 3000, "both rows back at its \"hidden\"")
  })

  it("RF3: a row tells \"ready\" once its Features are in", async () => {
    const s = await mountList()
    const row = s.wards()[1] as RowWard<string>
    const told = await Promise.race([row.next("ready").then(() => "ready"), wait(2000).then(() => "nothing told")])
    expect(told).toBe("ready")
  })

  it("RF4: a row's focusing() is its focus: true once Tab reaches it, false once Tab moves on", async () => {
    const s = await mountList()
    const focusing = (s.wards()[1] as RowWard<string>).focusing
    expect(focusing(), "not focused as it's made").toBe(false)
    s.row("a").focus()
    await commands.realKey("press", "Tab")
    expect(document.activeElement, "Tab reached b").toBe(s.row("b"))
    await until(() => focusing(), 2000, "focusing once it has the focus")
    await commands.realKey("press", "Tab")
    await until(() => !focusing(), 2000, "not focusing once Tab moved on")
  })

  it("RF5: rows reordered from the keyboard as soon as they're on the page slide to their new places and land in their slots", async () => {
    const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c", "d"])
    const Page = (): JSX.Element => {
      const list = createReorder({ each: order, onReorder: setOrder })
      const rows = rowsFor(list, order)
      return (
        <div>
          <style>{CSS}</style>
          <ul class="hr-list" {...list}>
            <For each={rows()}>{(row) => <li class="hr-row" data-value={row.item} {...row}>{row.item}</li>}</For>
          </ul>
        </div>
      )
    }
    const { host } = mount(() => <Page />)
    flush()
    const rowEl = (value: string): HTMLElement => host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement
    const topOf = (value: string): number => rowEl(value).getBoundingClientRect().top
    const bFrom = topOf("b")
    const cFrom = topOf("c")
    // On the page, no frame yet: b lifted and moved a place down at once.
    rowEl("b").focus()
    await commands.realKey("press", "Space")
    await commands.realKey("press", "ArrowDown")
    const cTops: Array<number> = []
    for (let i = 0; i < 30; i++) {
      cTops.push(topOf("c"))
      await raf()
    }
    await commands.realKey("press", "Space")
    await settle()
    expect(cTops.some((top) => top < cFrom - 5 && top > bFrom + 5), `c slides up to b's place: ${cTops.map(Math.round).join(" ")}`).toBe(true)
    expect(topOf("c"), "c in b's slot").toBeCloseTo(bFrom, 0)
    expect(topOf("b"), "b in c's slot").toBeCloseTo(cFrom, 0)
  })
})

interface Item {
  readonly id: string
}

interface KeyedScene {
  readonly reorders: ReadonlyArray<ReadonlyArray<Item>>
  readonly heard: ReadonlyArray<string>
  /** The list made again, as a refetch gives it: new objects, the same ids, in its order now. */
  readonly remake: () => ReadonlyArray<Item>
  readonly row: (id: string) => HTMLElement
  /** The ids of the rows on the page, in the document's order. */
  readonly dom: () => string
}

/**
 * A list of four objects on `createReorder` with `key`, its reorders and its group's events recorded:
 * each event's item by its id, its places, and whether it's the object the list holds now.
 */
const mountKeyed = async (): Promise<KeyedScene> => {
  const [order, setOrder] = createSignal<ReadonlyArray<Item>>(Arr.map(["a", "b", "c", "d"], (id) => ({ id })))
  const reorders: Array<ReadonlyArray<Item>> = []
  const heard: Array<string> = []
  const now = (item: Item): string => Bool.match(untrack(order).includes(item), { onTrue: () => "latest", onFalse: () => "stale" })
  const List = (): JSX.Element => {
    const list = createReorder({
      each: order,
      key: (item) => item.id,
      onReorder: (next) => {
        reorders.push(next)
        setOrder(next)
      },
    })
    createEffect(list.when("holdStart"), (start) => {
      heard.push(`holdStart ${start.value.id} ${start.from} ${now(start.value)}`)
    })
    createEffect(list.when("reorderEnd"), (end) => {
      heard.push(`reorderEnd ${end.value.id} ${end.from}-${end.to} ${now(end.value)}`)
    })
    createEffect(list.when("holdEnd"), (end) => {
      heard.push(`holdEnd ${end.value.id} ${end.from}-${end.to} ${now(end.value)}`)
    })
    // The rows matched by the same key (probe: behaviour-runes: `createWards`' own).
    const rows = rowsFor(list, { each: order, key: (item) => item.id })
    return (
      <div>
        <style>{CSS}</style>
        <ul class="hr-list" {...list}>
          <For each={rows()}>
            {(row) => (
              <li class="hr-row" data-value={row.item.id} {...row}>
                {row.item.id}
              </li>
            )}
          </For>
        </ul>
      </div>
    )
  }
  const { host } = mount(() => <List />)
  await settle()
  return {
    reorders,
    heard,
    remake: () => {
      const next = Arr.map(untrack(order), (item) => ({ id: item.id }))
      setOrder(next)
      flush()
      return next
    },
    row: (id) => host.querySelector<HTMLElement>(`[data-value="${id}"]`) as HTMLElement,
    dom: () => Arr.map([...host.querySelectorAll<HTMLElement>("[data-value]")], (el) => el.dataset.value).join(""),
  }
}

const ids = (orders: ReadonlyArray<ReadonlyArray<Item>>): ReadonlyArray<string> => Arr.map(orders, (order) => Arr.map(order, (item) => item.id).join(""))

describe("createReorder's key (probe: hooks-first, the Reorder round)", () => {
  it("RK1: items made again keep their rows: the same elements, and a drag after it reorders, onReorder handed the objects the list holds now", async () => {
    const s = await mountKeyed()
    const before = Arr.map(["a", "b", "c", "d"], (id) => s.row(id))
    const remade = s.remake()
    await settle()
    expect(Arr.every(["a", "b", "c", "d"], (id, i) => s.row(id) === Arr.getUnsafe(before, i)), "each row the element it was").toBe(true)
    expect(s.dom()).toBe("abcd")
    const g = centreOf(s.row("b"))
    const to = add(g, 0, 46)
    await mouse.down(g)
    await glide(g, to, 23, 20)
    await wait(400)
    expect(ids(s.reorders)).toEqual(["acbd"])
    expect(Arr.every(Arr.getUnsafe(s.reorders, 0), (item) => remade.includes(item)), "the objects made again").toBe(true)
    expect(s.dom(), "the DOM follows").toBe("acbd")
    await mouse.up(to)
    await settle()
  })

  it("RK2: a hold survives the list made again: mid-drag, b goes on past d; lifted, an arrow still moves a; each hold's events tell its places, and its item as the list holds it now", async () => {
    const s = await mountKeyed()
    const g = centreOf(s.row("b"))
    const pastC = add(g, 0, 46)
    // b, a place down, passes d's centre once its bottom does: 25 px below the pointer.
    const pastD = add(g, 0, 106)
    await mouse.down(g)
    await glide(g, pastC, 23, 20)
    await wait(300)
    s.remake()
    await wait(100)
    await glide(pastC, pastD, 30, 20)
    await wait(300)
    expect(ids(s.reorders), "b past c, then past d once the list was made again").toEqual(["acbd", "acdb"])
    await mouse.up(pastD)
    await until(() => s.heard.length === 3, 3000, "the drag's hold heard to its end")
    expect(s.heard).toEqual(["holdStart b 1 latest", "reorderEnd b 1-3 latest", "holdEnd b 1-3 latest"])
    // a lifted, then the list made again: the lift goes on.
    s.row("a").focus()
    await commands.realKey("press", "Space")
    s.remake()
    await settle()
    await commands.realKey("press", "ArrowDown")
    await settle()
    await commands.realKey("press", "Space")
    await settle()
    expect(ids(s.reorders).slice(2), "a moved a place down").toEqual(["cadb"])
    expect(s.heard.slice(3)).toEqual(["holdStart a 0 latest", "reorderEnd a 0-1 latest", "holdEnd a 0-1 latest"])
  })
})

describe("createReorder's list as a rune (probe: hooks-first, the Reorder round)", () => {
  it("RL1: a list given to a ward as a rune: its element fades in by the ward, keeps the group's style, still reorders by a drag and by the keys, and its rows are described by the group's instructions", async () => {
    const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c", "d"])
    const reorders: Array<string> = []
    const Page = (): JSX.Element => {
      const list = createReorder({
        each: order,
        onReorder: (next) => {
          reorders.push(next.join(""))
          setOrder(next)
        },
      })
      const shelf = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { opacity: { type: "tween", duration: 0.3 } } }, list)
      const rows = rowsFor(list, order)
      return (
        <div>
          <style>{CSS}</style>
          <ul class="hr-list" data-shelf {...shelf}>
            <For each={rows()}>{(row) => <li class="hr-row" data-value={row.item} {...row}>{row.item}</li>}</For>
          </ul>
        </div>
      )
    }
    const { host } = mount(() => <Page />)
    const shelfEl = host.querySelector<HTMLElement>("[data-shelf]") as HTMLElement
    const rowEl = (value: string): HTMLElement => host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement
    const opacities: Array<number> = []
    await waitAtMost(400, () => {
      opacities.push(Number(getComputedStyle(shelfEl).opacity))
      return false
    })
    await settle()
    expect(Arr.some(opacities, (opacity) => opacity < 0.9), `the list fades in: ${Arr.map(opacities, (o) => o.toFixed(2)).join(" ")}`).toBe(true)
    expect(getComputedStyle(shelfEl).opacity, "and lands").toBe("1")
    expect(shelfEl.style.getPropertyValue("overflow-anchor"), "the group's style").toBe("none")
    const g = centreOf(rowEl("b"))
    const to = add(g, 0, 46)
    await mouse.down(g)
    await glide(g, to, 23, 20)
    await wait(400)
    await mouse.up(to)
    await settle()
    expect(reorders, "b dragged past c").toEqual(["acbd"])
    rowEl("b").focus()
    await commands.realKey("press", "Space")
    await commands.realKey("press", "ArrowDown")
    await settle()
    await commands.realKey("press", "Space")
    await settle()
    expect(reorders, "then a place down by the keys").toEqual(["acbd", "acdb"])
    const describedBy = rowEl("b").getAttribute("aria-describedby")
    expect(Predicate.isNotNull(describedBy), "a row described").toBe(true)
    expect(document.getElementById(describedBy as string)?.textContent ?? "", "by the group's instructions, on the page").not.toBe("")
  })
})

/** What a test of `createReorder` lays its rows out as: a column, a row, or a grid three to a row. */
type Shape = "hr-list" | "rt-cells" | "rt-grid"

interface Shaped {
  /** Each `onReorder`'s order, joined. */
  readonly reorders: ReadonlyArray<string>
  readonly row: (value: string) => HTMLElement
}

/** `values` on `createReorder`, laid out as `shape`, with `axis` given, its reorders recorded. */
const mountShaped = async (shape: Shape, values: ReadonlyArray<string>, axis: "x" | "y" | "xy"): Promise<Shaped> => {
  const [order, setOrder] = createSignal(values)
  const reorders: Array<string> = []
  const Page = (): JSX.Element => {
    const list = createReorder({
      each: order,
      axis,
      onReorder: (next) => {
        reorders.push(next.join(""))
        setOrder(next)
      },
    })
    const rows = rowsFor(list, order)
    return (
      <div>
        <style>{CSS}</style>
        <ul class={shape} {...list}>
          <For each={rows()}>{(row) => <li class="rt-cell" data-value={row.item} {...row}>{row.item}</li>}</For>
        </ul>
      </div>
    )
  }
  const { host } = mount(() => <Page />)
  await settle()
  return { reorders, row: (value) => host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement }
}

/** Press on `el`'s centre and glide by (dx, dy) in `steps`, 20 ms apart, then hold: the grab, where it went, and where on the element it was held. */
const dragBy = async (el: HTMLElement, dx: number, dy: number, steps: number) => {
  const g = centreOf(el)
  const grabOffset = grabOffsetOf(el, g)
  const to = add(g, dx, dy)
  await mouse.down(g)
  await glide(g, to, steps, 20)
  await wait(300)
  return { to, grabOffset }
}

describe("createReorder where nothing tested it (probe: hooks-first, the Reorder round's RT)", () => {
  // Rewritten with a grip (probe: behaviour-runes, Q30): `dragListener` and drag controls left the hooks.
  it("RT1: a drag handle: rows given a grip of their own are dragged by it, not by their body, and take no touch-action of the group's", async () => {
    const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c"])
    const reorders: Array<string> = []
    const Page = (): JSX.Element => {
      const list = createReorder({
        each: order,
        onReorder: (next) => {
          reorders.push(next.join(""))
          setOrder(next)
        },
      })
      const rows = rowsFor(list, order)
      return (
        <div>
          <style>{CSS}</style>
          <ul class="hr-list" {...list}>
            <For each={rows()}>
              {(row) => {
                const grip = rowWard(createGrip(row))
                return (
                  <li class="hr-row rt-handled" data-value={row.item} {...row}>
                    <div class="rt-handle" data-handle={row.item} {...grip} />
                  </li>
                )
              }}
            </For>
          </ul>
        </div>
      )
    }
    const { host } = mount(() => <Page />)
    await settle()
    const a = host.querySelector<HTMLElement>('[data-value="a"]') as HTMLElement
    expect(a.style.getPropertyValue("touch-action"), "no touch-action of the group's").toBe("")
    // Its body, right of the handle: nothing moves.
    const body = add(centreOf(a), 60, 0)
    await mouse.down(body)
    await glide(body, add(body, 0, 70), 7)
    await mouse.up(add(body, 0, 70))
    await settle()
    expect(reorders, "not by its body").toEqual([])
    window.getSelection()?.removeAllRanges()
    const handle = centreOf(host.querySelector<HTMLElement>('[data-handle="a"]') as HTMLElement)
    await mouse.down(handle)
    await glide(handle, add(handle, 0, 70), 7)
    await wait(100)
    await mouse.up(add(handle, 0, 70))
    await settle()
    expect(reorders, "by its handle").toEqual(["bac"])
  })

  it("RT2: axis x: a row reorders a past b and c, a staying under the pointer", async () => {
    const s = await mountShaped("rt-cells", ["a", "b", "c", "d"], "x")
    const { to, grabOffset } = await dragBy(s.row("a"), 201, 0, 67)
    expect(s.reorders).toEqual(["bacd", "bcad"])
    expect(offPointer(s.row("a"), to, grabOffset), "a under the pointer").toBeLessThan(1)
    await mouse.up(to)
    await settle()
  })

  it("RT3: axis xy: in a wrapped grid, a dragged down and right lands past e", async () => {
    const s = await mountShaped("rt-grid", ["a", "b", "c", "d", "e", "f"], "xy")
    const { to } = await dragBy(s.row("a"), 90, 60, 40)
    await mouse.up(to)
    await settle()
    expect(s.reorders.at(-1), `the last order of ${s.reorders.join(" ")}`).toBe("bcdeaf")
  })

  it("RT4: a store's values reorder by a drag and by the keys, the store set from onReorder", async () => {
    const [state, setState] = createStore({ rows: ["a", "b", "c", "d"] })
    const Page = (): JSX.Element => {
      const list = createReorder({
        each: () => state.rows,
        onReorder: (next) =>
          setState((draft) => {
            draft.rows.splice(0, draft.rows.length, ...next)
          }),
      })
      // eslint-disable-next-line solid/reactivity -- an accessor handed to the rows, which read it where they track
      const rows = rowsFor(list, () => state.rows)
      return (
        <div>
          <style>{CSS}</style>
          <ul class="hr-list" {...list}>
            <For each={rows()}>{(row) => <li class="hr-row" data-value={row.item} {...row}>{row.item}</li>}</For>
          </ul>
        </div>
      )
    }
    const { host } = mount(() => <Page />)
    await settle()
    const row = (value: string): HTMLElement => host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement
    const { to } = await dragBy(row("b"), 0, 46, 23)
    await mouse.up(to)
    await settle()
    expect(untrack(() => state.rows.join("")), "b dragged past c").toBe("acbd")
    row("b").focus()
    await commands.realKey("press", "Space")
    await commands.realKey("press", "ArrowDown")
    await settle()
    await commands.realKey("press", "Space")
    await settle()
    expect(untrack(() => state.rows.join("")), "then a place down by the keys").toBe("acdb")
    expect(Arr.map([...host.querySelectorAll<HTMLElement>("[data-value]")], (el) => el.dataset.value).join(""), "the DOM follows").toBe("acdb")
  })
})

/** `el`'s transform now, as a matrix: the identity where it has none. */
const matrixOf = (el: HTMLElement): DOMMatrixReadOnly => {
  const transform = getComputedStyle(el).transform
  return Bool.match(transform === "none", { onTrue: () => new DOMMatrixReadOnly(), onFalse: () => new DOMMatrixReadOnly(transform) })
}
/** `el`'s rotation now, in degrees. */
const rotationOf = (el: HTMLElement): number => (Math.atan2(matrixOf(el).b, matrixOf(el).a) * 180) / Math.PI
/** `el`'s scale now. */
const scaleOf = (el: HTMLElement): number => Math.hypot(matrixOf(el).a, matrixOf(el).b)

describe("createReorder's list.item (probe: behaviour-runes; RW1-RW3 of the Reorder round, moved, Q10)", () => {
  it("LI1: rows made by hand of the item's behaviour, the app's shared runes and their own, reorder by a drag and the keys", async () => {
    const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c", "d"])
    const reorders: Array<string> = []
    // A function rune among the list's runes runs once for each row ward made.
    const made = { count: 0 }
    const counted = createRune(() => {
      made.count++
      return {}
    })
    const tilt = createRune({ whileDrag: { rotate: 4 } })
    const own: Readonly<Record<string, ReadonlyArray<RowRune<string>>>> = { a: [], b: [tilt], c: [], d: [] }
    const Page = (): JSX.Element => {
      const list = createReorder({
        each: order,
        onReorder: (next) => {
          reorders.push(next.join(""))
          setOrder(next)
        },
      })
      const lift = createRune({ whileDrag: { scale: 1.06 }, transition: { type: "tween", duration: 0.1 } })
      return (
        <div>
          <style>{CSS}</style>
          <ul class="hr-list" {...list}>
            <For each={order()}>
              {(item) => {
                // The hooks' own `createWard`, whose Features come as the row asks: `drag` among them.
                const row = rowWard(list.item(item), lift, counted, ...(own[item] as ReadonlyArray<RuneConfig>))
                return (
                  <li class="hr-row" data-value={item} {...row}>
                    {item}
                  </li>
                )
              }}
            </For>
          </ul>
        </div>
      )
    }
    const { host } = mount(() => <Page />)
    await settle()
    const rowEl = (value: string): HTMLElement => host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement
    expect(made.count, "a row ward for each row made by hand").toBe(4)
    // b held: the list's lift and its own tilt.
    const g = centreOf(rowEl("b"))
    const to = add(g, 0, 46)
    await mouse.down(g)
    await glide(g, to, 23, 20)
    await until(() => scaleOf(rowEl("b")) > 1.05, 2000, "b lifted while held")
    await wait(150)
    expect(rotationOf(rowEl("b")), "b tilted while held").toBeCloseTo(4, 0)
    await mouse.up(to)
    await settle()
    expect(reorders, "b dragged past c").toEqual(["acbd"])
    // c lifted from the keys: the list's lift, no tilt.
    rowEl("c").focus()
    await commands.realKey("press", "Space")
    await until(() => scaleOf(rowEl("c")) > 1.05, 2000, "c lifted")
    await wait(150)
    expect(Math.abs(rotationOf(rowEl("c"))), "c lifted, not tilted").toBeLessThan(0.1)
    await commands.realKey("press", "ArrowDown")
    await settle()
    await commands.realKey("press", "Space")
    await settle()
    expect(reorders, "then c a place down by the keys").toEqual(["acbd", "abcd"])
    expect(made.count, "the rows kept as they moved").toBe(4)
  })

  it("LI2: a list as a ward's only rune, its rows made by hand of the item's behaviour alone: the element is still the group's, and each row a Reorder item, a tab stop that reorders", async () => {
    const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c", "d"])
    const reorders: Array<string> = []
    const Page = (): JSX.Element => {
      const list = createReorder({
        each: order,
        onReorder: (next) => {
          reorders.push(next.join(""))
          setOrder(next)
        },
      })
      const shelf = createWard(list)
      return (
        <div>
          <style>{CSS}</style>
          <ul class="hr-list" data-shelf {...shelf}>
            <For each={order()}>
              {(item) => {
                const row = rowWard(list.item(item))
                return (
                  <li class="hr-row" data-value={item} {...row}>
                    {item}
                  </li>
                )
              }}
            </For>
          </ul>
        </div>
      )
    }
    const { host } = mount(() => <Page />)
    await settle()
    const rowEl = (value: string): HTMLElement => host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement
    expect((host.querySelector("[data-shelf]") as HTMLElement).style.getPropertyValue("overflow-anchor"), "the group's style").toBe("none")
    expect(Arr.map(["a", "b", "c", "d"], (value) => rowEl(value).getAttribute("tabindex")), "each row a tab stop").toEqual(["0", "0", "0", "0"])
    const { to } = await dragBy(rowEl("b"), 0, 46, 23)
    await mouse.up(to)
    await settle()
    expect(reorders, "b dragged past c").toEqual(["acbd"])
  })

  it("LI3: with the list's initial false, the rows made by hand as it mounts have no entrance, and one made later has its own", async () => {
    const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const fade = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { opacity: { type: "tween", duration: 0.3 } } })
    const Page = (): JSX.Element => {
      const list = createReorder({ each: order, onReorder: setOrder, initial: false })
      return (
        <div>
          <style>{CSS}</style>
          <ul class="hr-list" {...list}>
            <For each={order()}>
              {(item) => {
                const row = rowWard(list.item(item), fade)
                return (
                  <li class="hr-row" data-value={item} {...row}>
                    {item}
                  </li>
                )
              }}
            </For>
          </ul>
        </div>
      )
    }
    const { host } = mount(() => <Page />)
    const opacityOf = (value: string): number => Number(getComputedStyle(host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement).opacity)
    const first: Array<number> = []
    await waitAtMost(200, () => {
      first.push(opacityOf("a"), opacityOf("b"))
      return false
    })
    expect(Math.min(...first), "the first rows at their animate from the start").toBe(1)
    setOrder(["a", "b", "c"])
    flush()
    const later: Array<number> = []
    await waitAtMost(200, () => {
      later.push(opacityOf("c"))
      return false
    })
    expect(Math.min(...later), `one made later enters: ${Arr.map(later, (o) => o.toFixed(2)).join(" ")}`).toBeLessThan(0.9)
  })
})

describe("<Reorder.Group key> (probe: hooks-first, the Reorder round's utilities)", () => {
  it("RG1: a group given key, its values made again, keeps its items' elements with no exit or entrance, and still reorders", async () => {
    const [order, setOrder] = createSignal<ReadonlyArray<Item>>(Arr.map(["a", "b", "c", "d"], (id) => ({ id })))
    const reorders: Array<string> = []
    const onReorder = (next: Array<Item>): void => {
      reorders.push(Arr.map(next, (item) => item.id).join(""))
      setOrder(next)
    }
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <style>{CSS}</style>
        <Reorder.Group class="hr-list" values={order()} onReorder={onReorder} key={(item: Item) => item.id}>
          <For each={order()} keyed={(item) => item.id}>
            {(item) => (
              <Reorder.Item class="hr-row" value={item()} data-value={item().id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ opacity: { type: "tween", duration: 0.2 } }}>
                {item().id}
              </Reorder.Item>
            )}
          </For>
        </Reorder.Group>
      </WardicProvider>
    ))
    await settle()
    const rowEl = (id: string): HTMLElement => host.querySelector<HTMLElement>(`[data-value="${id}"]`) as HTMLElement
    const ids = ["a", "b", "c", "d"]
    await until(() => Arr.every(ids, (id) => getComputedStyle(rowEl(id)).opacity === "1"), 2000, "every item in")
    const before = Arr.map(ids, rowEl)
    // Made again, as a refetch gives it: new objects, the same ids.
    setOrder(Arr.map(untrack(order), (item) => ({ id: item.id })))
    flush()
    const opacities: Array<number> = []
    await waitAtMost(300, () => {
      Arr.forEach(ids, (id) => opacities.push(Number(getComputedStyle(rowEl(id)).opacity)))
      return false
    })
    expect(Arr.every(ids, (id, i) => rowEl(id) === Arr.getUnsafe(before, i)), "each item the element it was").toBe(true)
    expect(Math.min(...opacities), "no item entering again, nor leaving").toBe(1)
    const { to } = await dragBy(rowEl("b"), 0, 46, 23)
    await mouse.up(to)
    await settle()
    expect(reorders, "b dragged past c, after the values were made again").toEqual(["acbd"])
  })
})
