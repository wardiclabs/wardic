// Grips (probe: behaviour-runes): `createGrip(row)`, a rune whose Subject's presses start `row`'s drag,
// with real Playwright mouse input and keys.
//
// - GP1: a press on a grip drags its row; a press elsewhere on the row doesn't (Q15).
// - GP2: the grip takes the touch-action of its row's axis, and the row none while a grip is in use (Q22).
//   Its server half is in `hooks-grip.ssr.test.tsx`.
// - GP3: keys from the grip alone: the grip is the tab stop, described by the group's instructions, and
//   the row isn't; a keyboard move leaves focus on the grip (Q27, Q28).
// - GP4: a grip shown later takes over, and the row drags from itself again once its last grip goes.
// - GP9: a grip whose ward is made with its row, its element alone shown by the app: a row has a grip while
//   one is on the page, so it drags by its body and is the tab stop while it's hidden (the glossary's Grip).
// - LI4: `<Reorder.Grip>` is its item's grip (Q29, Q33): a `<button type="button">` by default, another
//   tag by `as`, the tab stop where its item isn't, and what drags its item.
// - GP6: a grip of a ward that doesn't drag, typed loosely, is told so in development.
//   GP5 (the types) is in `hooks-first-types.ts`, GP7 (hydration) in `hooks-grip.hydrate.browser.test.tsx`.
import type { JSX } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { Reorder, WardicProvider } from "@wardic/solid"
import { createSignal, flush, For, Show, untrack } from "solid-js"
import { afterEach, describe, expect, it, vi } from "vitest"
import { commands } from "vitest/browser"
import { createGrip, createReorder, createWard, type HookWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { raf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const CSS =
  ".gp-list{position:absolute;left:40px;top:40px;display:flex;flex-direction:column;gap:10px;margin:0;padding:0;width:200px}" +
  ".gp-row{display:flex;width:200px;height:50px;box-sizing:border-box;border:1px solid #333;background:#9cf;list-style:none}" +
  ".gp-grip{width:40px;height:50px;background:gray;border:0;padding:0}"

const frames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) await raf()
}

interface GripScene {
  readonly reorders: ReadonlyArray<string>
  readonly row: (value: string) => HTMLElement
  readonly grip: (value: string) => HTMLElement | null
  readonly setShown: (shown: boolean) => void
}

/** A row's grip: a ward of `createGrip(row)`, made where it's shown, so it ends as it's hidden. */
const Grip = (props: { readonly row: Parameters<typeof createGrip>[0]; readonly item: string }): JSX.Element => {
  const grip = createWard(createGrip(untrack(() => props.row)))
  return <button class="gp-grip" data-grip={props.item} {...grip} />
}

/**
 * Three rows on `createReorder`, each made by hand with a grip, shown while `shown` is. The grip's ward is
 * made where it's shown (`<Grip>`), or, `madeInRow`, in its row's own function, its element alone shown.
 */
const mountGripped = async (initiallyShown = true, madeInRow = false): Promise<GripScene> => {
  const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c"])
  const [shown, setShown] = createSignal(initiallyShown)
  const reorders: Array<string> = []
  const Page = (): JSX.Element => {
    const list = createReorder({
      each: order,
      onReorder: (next) => {
        reorders.push(next.join(""))
        setOrder(next)
      },
    })
    return (
      <div>
        <style>{CSS}</style>
        <ul class="gp-list" {...list}>
          <For each={order()}>
            {(item) => {
              const row = createWard(list.item(item))
              if (madeInRow) {
                const grip = createWard(createGrip(row))
                return (
                  <li class="gp-row" data-value={item} {...row}>
                    <Show when={shown()}>
                      <button class="gp-grip" data-grip={item} {...grip} />
                    </Show>
                    {item}
                  </li>
                )
              }
              return (
                <li class="gp-row" data-value={item} {...row}>
                  <Show when={shown()}>
                    <Grip row={row} item={item} />
                  </Show>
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
  return {
    reorders,
    row: (value) => host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement,
    grip: (value) => host.querySelector<HTMLElement>(`[data-grip="${value}"]`),
    setShown: (next) => {
      setShown(next)
      flush()
    },
  }
}

/** Press at `from`, glide 70 px down, and let go. */
const pressAndDrag = async (from: { readonly x: number; readonly y: number }): Promise<void> => {
  await mouse.down(from)
  await glide(from, add(from, 0, 70), 7)
  await wait(100)
  await mouse.up(add(from, 0, 70))
  await settle()
  window.getSelection()?.removeAllRanges()
}

describe("createGrip (probe: behaviour-runes)", () => {
  it("GP1: a press on a grip drags its row; a press elsewhere on the row doesn't", async () => {
    const s = await mountGripped()
    await pressAndDrag(add(centreOf(s.row("a")), 60, 0))
    expect(s.reorders, "not by its body").toEqual([])
    await pressAndDrag(centreOf(s.grip("a") as HTMLElement))
    expect(s.reorders, "by its grip").toEqual(["bac"])
  })

  it("GP2: the grip takes its row's axis's touch-action, and the row none while a grip is in use", async () => {
    const s = await mountGripped()
    expect(getComputedStyle(s.grip("a") as HTMLElement).touchAction, "a column's grip keeps sideways panning").toBe("pan-x")
    expect(getComputedStyle(s.row("a")).touchAction, "the row scrolls by touch").toBe("auto")
  })

  it("GP3: keys from the grip alone: the grip is the tab stop with the instructions, the row isn't; a keyboard move leaves focus on the grip", async () => {
    const s = await mountGripped()
    await until(() => (s.grip("b")?.getAttribute("aria-describedby") ?? "") !== "", 3000, "the grip described by the group's instructions")
    expect(document.getElementById(s.grip("b")?.getAttribute("aria-describedby") ?? ""), "which are on the page").not.toBeNull()
    expect(s.grip("b")?.getAttribute("tabindex"), "the grip a tab stop").toBe("0")
    expect(s.row("b").getAttribute("tabindex"), "the row none").toBeNull()
    expect(s.row("b").getAttribute("aria-describedby"), "nor described").toBeNull()
    const grip = s.grip("b") as HTMLElement
    grip.focus()
    await commands.realKey("press", "Space")
    await frames(2)
    expect(getComputedStyle(s.row("b")).zIndex, "its row lifted").toBe("2")
    await commands.realKey("press", "ArrowDown")
    await frames(3)
    expect(s.reorders, "moved a place down").toEqual(["acb"])
    expect(document.activeElement, "focus stays on the grip").toBe(grip)
    await commands.realKey("press", "Space")
    await settle()
    expect(document.activeElement, "and after the drop").toBe(grip)
  })

  it("GP4: a grip shown later takes over, and the row drags from itself again once its last grip goes", async () => {
    const s = await mountGripped(false)
    await pressAndDrag(centreOf(s.row("a")))
    expect(s.reorders, "with no grip, by its body").toEqual(["bac"])
    s.setShown(true)
    await settle()
    await pressAndDrag(add(centreOf(s.row("a")), 60, 0))
    expect(s.reorders, "a grip shown: not by its body").toEqual(["bac"])
    await pressAndDrag(centreOf(s.grip("b") as HTMLElement))
    expect(s.reorders, "by its grip").toEqual(["bac", "abc"])
    s.setShown(false)
    await settle()
    await pressAndDrag(centreOf(s.row("a")))
    expect(s.reorders, "its grip gone: by its body again").toEqual(["bac", "abc", "bac"])
  })

  it("GP9: a grip whose ward lives on with its row but whose element the app hides: the row drags by its body and is the tab stop while the grip is off the page", async () => {
    const s = await mountGripped(false, true)
    await pressAndDrag(centreOf(s.row("a")))
    expect(s.reorders, "its grip made but not on the page: by its body").toEqual(["bac"])
    expect(s.row("a").getAttribute("tabindex"), "and the row the tab stop").toBe("0")
    s.setShown(true)
    await settle()
    await pressAndDrag(add(centreOf(s.row("a")), 60, 0))
    expect(s.reorders, "its grip on the page: not by its body").toEqual(["bac"])
    expect(s.row("a").getAttribute("tabindex"), "nor the row the tab stop").toBeNull()
    await pressAndDrag(centreOf(s.grip("b") as HTMLElement))
    expect(s.reorders, "by its grip").toEqual(["bac", "abc"])
    s.setShown(false)
    await settle()
    await pressAndDrag(centreOf(s.row("a")))
    expect(s.reorders, "its grip off the page again: by its body").toEqual(["bac", "abc", "bac"])
    expect(s.row("b").getAttribute("tabindex"), "and the row the tab stop again").toBe("0")
  })

  it("LI4: <Reorder.Grip> is its item's grip: a button that submits nothing by default, another tag by as, the tab stop, and what drags its item", async () => {
    const [order, setOrder] = createSignal<Array<string>>(["a", "b", "c"])
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <style>{CSS}</style>
        <Reorder.Group class="gp-list" values={order()} onReorder={setOrder}>
          <For each={order()}>
            {(value) => (
              <Reorder.Item class="gp-row" value={value} data-value={value}>
                <Reorder.Grip class="gp-grip" data-grip={value} />
                <Reorder.Grip as="span" data-span={value} />
                {value}
              </Reorder.Item>
            )}
          </For>
        </Reorder.Group>
      </WardicProvider>
    ))
    await settle()
    const grip = host.querySelector<HTMLElement>('[data-grip="a"]') as HTMLElement
    expect([grip.tagName, grip.getAttribute("type")], "a button that submits nothing").toEqual(["BUTTON", "button"])
    expect(host.querySelector('[data-span="a"]')?.tagName, "another tag by as").toBe("SPAN")
    expect(grip.getAttribute("tabindex"), "the tab stop").toBe("0")
    expect(host.querySelector('[data-value="a"]')?.getAttribute("tabindex"), "its item none").toBeNull()
    await pressAndDrag(centreOf(grip))
    // eslint-disable-next-line solid/reactivity -- the test reads the order once, as it is now
    expect(order(), "it drags its item").toEqual(["b", "a", "c"])
  })

  it("GP6: a grip of a ward that doesn't drag, typed loosely, is told so in development", async () => {
    allowDiagnostic("WARDIC_GRIP_ROW_DOESNT_DRAG", "GP6 makes it on purpose")
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      mount(() => {
        const still: HookWard = createWard({ initial: { opacity: 0 } })
        const grip = createWard(createGrip(still as Parameters<typeof createGrip>[0]))
        return <div {...grip} />
      })
      await settle()
      const told = warn.mock.calls.filter((call) => String(call[0]).includes("createGrip"))
      expect(told, "told once").toHaveLength(1)
      expect(String(told[0]?.[0])).toContain("doesn't drag")
    } finally {
      warn.mockRestore()
    }
  })
})
