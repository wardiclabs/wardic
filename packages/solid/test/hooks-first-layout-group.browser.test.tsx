// A layout group on the hooks (probe: behaviour-runes, the scopes round's LG1–LG4, the gap grill's
// Q44): `createLayoutGroup(id, { inherit })`, a rune that carries `within`, a namespace for the
// `layoutId`s of the wards it's given and of those made inside its `within`. Read from a swap, as
// `layout-group.browser.test.tsx` reads today's `<LayoutGroup>`: the leaver at left 20, its twin entering
// at left 300 in the same task; two frames on, a twin that paired is still near 20.
//
// - LG1: the group, given to a ward made in the same body, puts its id before that ward's `layoutId`.
// - LG2: the wards made in a child component inside `within` are in it.
// - LG3: two tab bars, each a group, keep their own underline.
// - LG4: nested groups join their ids, and `inherit: false` starts its own.
import type { JSX } from "@solidjs/web"
import { domMax } from "@wardic/solid"
import * as UndefinedOr from "effect/UndefinedOr"
import { createSignal, For, Show, untrack } from "solid-js"
import { describe, expect, it } from "vitest"
import { createLayoutGroup, type HookLayoutGroup, makeWard } from "../src/hooks/index.ts"
import { raf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

// Every Feature at once: a layout Feature's first load would keep twins apart for the wrong reason.
const { createWard } = makeWard({ features: domMax })

const PAIRED = 150
const leftOf = (el: Element): number => el.getBoundingClientRect().left
const opacityOf = (el: Element): number => Number(getComputedStyle(el).opacity)
const at = (left: number): JSX.CSSProperties => ({ position: "absolute", top: "0", left: `${left}px` })
const BOX: JSX.CSSProperties = { width: "100px", height: "40px", background: "teal" }

/** A ward in `group`, where it's given one, of the `layoutId` `id`, at `left`; the one swapped in says so in `data-to`. */
function Twin(props: { readonly id: string; readonly left: number; readonly to?: boolean; readonly group?: HookLayoutGroup }): JSX.Element {
  const own = { layoutId: untrack(() => props.id), style: BOX }
  const card = UndefinedOr.match(
    untrack(() => props.group),
    { onUndefined: () => createWard(own), onDefined: (group) => createWard(group, own) },
  )
  return (
    <div style={at(props.left)}>
      <div data-to={String(props.to === true)} {...card} />
    </div>
  )
}

/** Mount `from` at left 20, swap it for `to` at 300 in one task: where `to` is drawn two frames on, from its container's left. */
const swapped = async (from: () => JSX.Element, to: () => JSX.Element): Promise<number> => {
  const [swap, setSwap] = createSignal(false)
  let root!: HTMLElement
  const { unmount } = mount(() => (
    <div ref={(n: HTMLElement) => (root = n)} style={{ position: "relative", "margin-top": "40px", height: "40px" }}>
      <Show when={swap()} fallback={from()}>
        {to()}
      </Show>
    </div>
  ))
  await raf()
  await raf()
  setSwap(true)
  await raf()
  await raf()
  const left = leftOf(root.querySelector('[data-to="true"]')!) - leftOf(root)
  unmount()
  return left
}

describe("createLayoutGroup: a namespace for `layoutId`s, as a rune and with `within` (probe: behaviour-runes)", () => {
  it("LG1: the group, given to a ward made in the same body, puts its id before that ward's `layoutId`", async () => {
    const Grouped = (): JSX.Element => {
      const g = createLayoutGroup("g")
      return <Twin id="u" left={20} group={g} />
    }
    expect(await swapped(() => <Grouped />, () => <Twin id="g-u" left={300} to />), "paired with g-u").toBeLessThan(PAIRED)
    expect(await swapped(() => <Grouped />, () => <Twin id="u" left={300} to />), "not the plain u").toBeCloseTo(300, 0)
  })

  it("LG2: the wards made in a child component inside `within` are in the group", async () => {
    const g = createLayoutGroup("g")
    expect(await swapped(() => g.within(() => <Twin id="u" left={20} />), () => <Twin id="g-u" left={300} to />), "paired with g-u").toBeLessThan(PAIRED)
    expect(await swapped(() => g.within(() => <Twin id="u" left={20} />), () => <Twin id="u" left={300} to />), "not the plain u").toBeCloseTo(300, 0)
  })

  it("LG3: two tab bars, each a group, keep their own underline: a switch in one leaves the other", async () => {
    const [a, setA] = createSignal(0)
    const Underline = (props: { readonly name: string }): JSX.Element => {
      const line = createWard({ layoutId: "underline", style: { position: "absolute", bottom: "0", left: "0", width: "100px", height: "4px", background: "teal" } })
      return <div data-underline={props.name} {...line} />
    }
    const TabBar = (props: { readonly name: string; readonly active: () => number; readonly top: number }): JSX.Element =>
      createLayoutGroup(untrack(() => props.name)).within(() => (
        <div style={{ position: "absolute", top: `${props.top}px`, left: "20px", width: "300px", height: "40px" }}>
          <For each={[0, 1]}>
            {(i) => (
              <div data-tab={`${props.name}-${i}`} style={{ position: "absolute", left: `${i * 150}px`, width: "100px", height: "40px" }}>
                <Show when={props.active() === i}>
                  <Underline name={`${props.name}-${i}`} />
                </Show>
              </div>
            )}
          </For>
        </div>
      ))
    const { unmount } = mount(() => (
      <>
        <TabBar name="a" active={a} top={60} />
        <TabBar name="b" active={() => 0} top={140} />
      </>
    ))
    await raf()
    await raf()
    await raf()
    const under = (name: string): Element => document.querySelector(`[data-underline="${name}"]`)!
    const tab = (name: string): Element => document.querySelector(`[data-tab="${name}"]`)!
    expect(opacityOf(under("a-0"))).toBeGreaterThan(0.99)
    expect(opacityOf(under("b-0")), "no Follower of a's").toBeGreaterThan(0.99)
    setA(1)
    await raf()
    await raf()
    expect(leftOf(under("a-1")), "a's underline flies from its old tab").toBeLessThan(leftOf(tab("a-1")) - 50)
    expect(leftOf(under("b-0")), "b's stays").toBeCloseTo(leftOf(tab("b-0")), 0)
    await until(() => Math.abs(leftOf(under("a-1")) - leftOf(tab("a-1"))) < 0.5)
    unmount()
  })

  it("LG4: nested groups join their ids, and `inherit: false` starts its own", async () => {
    const outer = createLayoutGroup("outer")
    const nested = (inherit: boolean) => (): JSX.Element => outer.within(() => createLayoutGroup("inner", { inherit }).within(() => <Twin id="x" left={20} />))
    expect(await swapped(nested(true), () => <Twin id="outer-inner-x" left={300} to />), "joined: outer-inner-x").toBeLessThan(PAIRED)
    expect(await swapped(nested(false), () => <Twin id="inner-x" left={300} to />), "its own: inner-x").toBeLessThan(PAIRED)
    expect(await swapped(nested(true), () => <Twin id="x" left={300} to />), "not the plain x").toBeCloseTo(300, 0)
  })
})
