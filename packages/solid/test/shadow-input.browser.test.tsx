// Input across shadow roots on Solid 2 (#1172), with the browser's own mouse and keyboard: a ward in a web component's
// shadow root hears its presses and its focus as one in the light DOM does. Each is put in its shadow root by a
// `<Portal>` under the page's one `WardicProvider`, as #1167's layout tests are.
//
// - SI1: a `whileTap` ward in a shadow root, pressed and released over its centre, is told `tap`, not `tapCancel`.
// - SI2: the same ward, pressed and released on light-DOM content slotted into it, is told `tap`.
// - SI4: a ward in a shadow root whose press watch begins, at its first `next("tap")`, while focus is on a `whileTap`
//   button slotted into it: Enter on the button presses it too, its keys heard from the start, as the focus is already
//   inside it.
// - SI5: a Batch member in a shadow root that holds a `<slot>`: the pointer moving from the member's own content onto
//   content slotted into it keeps it hovered, with no `hoverEnd` between; moving off it ends the hover.
//
// A move between two elements in one shadow root never reaches the window: the DOM ends its path at the root, where its
// `relatedTarget` becomes the host, as its target does. Each test below moves between two elements in one open root.
//
// - SI6: a `whileFocus` ward: a Tab to it from a button beside it takes it to its `whileFocus` look; a Tab on to the
//   next button takes it back.
// - SI7: a `whileTap` ward tabbed to the same way: Enter tells `tap`, its keys heard from the focus.
// - SI8: a Reorder list: from the first row, a Tab to the second, Space lifts it, ArrowDown moves it a place down.
// - SI9: a Batch with `whileHover`: the pointer, come in from outside the component, moves from one member to the next;
//   the first's hover ends and the second's starts.
// - SI10: a Batch with `whileTap`, its members buttons: from the first, a Tab to the second, and Enter taps it.
//
// - SI11: a `whileTap` ward on a host, a custom element's, whose open shadow root holds the button that has the focus:
//   Enter taps it, as the host's own key, as it did before #1172. Its root's inside is its own.
//
// solid-next's SI3, a `whileFocusWithin` ward's focus kept across slotted buttons, has no case here: `main` has neither
// `whileFocusWithin` nor a blur that says where focus stays (#1110).
import { type JSX, Portal } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { createBatch, Reorder, type Ward, ward, type WardConfig, wardic, WardicProvider } from "@wardic/solid"
import { createEffect, createSignal, For } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import "./browser-commands.ts"
import { paintedReads, raf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { centreOf, glide, mouse } from "./real-mouse.ts"
import { settle } from "./reorder-scene.tsx"

const hosts: Array<HTMLElement> = []
afterEach(() => {
  ;(document.activeElement as HTMLElement | null)?.blur()
  for (const host of hosts.splice(0)) host.remove()
})

/** A host on the page, 120 px in from its corner, and its open shadow root: removed after the test. */
const shadowHost = (): { readonly host: HTMLElement; readonly root: ShadowRoot } => {
  const host = document.createElement("div")
  host.style.cssText = "margin: 120px 0 0 120px"
  document.body.append(host)
  hosts.push(host)
  return { host, root: host.attachShadow({ mode: "open" }) }
}

/** `ui` drawn in `root` by a `<Portal>` under the page's one provider. */
const mountIn = (root: ShadowRoot | HTMLElement, ui: () => JSX.Element): void => {
  mount(() => (
    <WardicProvider env={DomLive}>
      <Portal mount={root}>{ui()}</Portal>
    </WardicProvider>
  ))
}

/** A component that makes a ward from `config` and draws it with `ui`, and that ward, once it's made. */
const cardOf = (config: WardConfig, ui: (card: Ward) => JSX.Element): { readonly Card: () => JSX.Element; readonly card: () => Ward } => {
  let made: Ward | undefined
  return {
    Card: () => {
      made = ward(config)
      return ui(made)
    },
    card: () => made!,
  }
}

/** Which of `names` `card` is told first. */
const firstTold = (card: Ward, names: ReadonlyArray<"tap" | "tapCancel">): Promise<string> =>
  Promise.race(names.map((name) => card.next(name).then(() => name)))

const BOX = { width: "80px", height: "40px", background: "teal" } as const

const FAST = { type: "tween", duration: 0.15, ease: "linear" } as const

/** Tabs until `el` has the focus, the document's or its shadow root's: the first Tab may land on the test's own frame. */
const tabTo = async (el: Element): Promise<void> => {
  const focused = (): Element | null => (el.getRootNode() as unknown as DocumentOrShadowRoot).activeElement
  for (let i = 0; i < 8; i++) {
    if (focused() === el) return
    await commands.realKey("press", "Tab")
  }
  expect(focused(), "tabbed to it").toBe(el)
}

/** Whether `promise` has settled after `frames` frames. */
const settledWithin = async (promise: Promise<unknown>, frames: number): Promise<boolean> => {
  let done = false
  void promise.then(
    () => (done = true),
    () => (done = true),
  )
  for (let i = 0; i < frames; i++) await raf()
  return done
}

describe("input across shadow roots on Solid 2 (#1172)", () => {
  it("SI1: a whileTap ward in a shadow root, pressed and released over its centre, is told tap", async () => {
    const { root } = shadowHost()
    const { Card, card } = cardOf({ whileTap: { opacity: 0.5 }, style: BOX }, (made) => <div data-card {...made} />)
    mountIn(root, () => <Card />)
    await raf()
    const el = root.querySelector<HTMLElement>("[data-card]")!
    const told = firstTold(card(), ["tap", "tapCancel"])
    await mouse.down(centreOf(el))
    await mouse.up(centreOf(el))
    expect(await told).toBe("tap")
    await mouse.move({ x: 5, y: 5 })
  })

  it("SI2: a whileTap ward in a shadow root, pressed and released on content slotted into it, is told tap", async () => {
    const { host, root } = shadowHost()
    const slotted = document.createElement("span")
    slotted.style.cssText = "display: block; width: 60px; height: 30px; background: orange"
    host.append(slotted)
    const { Card, card } = cardOf({ whileTap: { opacity: 0.5 }, style: { padding: "10px", background: "teal", width: "fit-content" } }, (made) => (
      <div data-card {...made}>
        <slot />
      </div>
    ))
    mountIn(root, () => <Card />)
    await raf()
    const told = firstTold(card(), ["tap", "tapCancel"])
    await mouse.down(centreOf(slotted))
    await mouse.up(centreOf(slotted))
    expect(await told).toBe("tap")
    await mouse.move({ x: 5, y: 5 })
  })

  it("SI4: a ward whose press watch begins while focus is on a whileTap button slotted into it is pressed by that button's Enter", async () => {
    const { host, root } = shadowHost()
    const inner = cardOf({ whileTap: { opacity: 0.5 } }, (made) => <button data-inner {...made}>inside</button>)
    const outer = cardOf({ style: { padding: "10px", background: "teal", width: "fit-content" } }, (made) => (
      <div data-card {...made}>
        <slot />
      </div>
    ))
    mount(() => (
      <WardicProvider env={DomLive}>
        <Portal mount={host}>
          <inner.Card />
        </Portal>
        <Portal mount={root}>
          <outer.Card />
        </Portal>
      </WardicProvider>
    ))
    await raf()
    await tabTo(host.querySelector<HTMLElement>("[data-inner]")!)
    // Its press watch begins at its first ask, now, with the focus already inside it.
    const outerTapped = outer.card().next("tap")
    for (let i = 0; i < 4; i++) await raf()
    const innerTapped = inner.card().next("tap")
    await commands.realKey("press", "Enter")
    expect(await settledWithin(innerTapped, 20), "the button tapped").toBe(true)
    expect(await settledWithin(outerTapped, 20), "the ward it's slotted into tapped too").toBe(true)
  })

  it("SI5: a Batch member in a shadow root stays hovered as the pointer moves from its own content onto content slotted into it", async () => {
    await mouse.move({ x: 5, y: 5 })
    const { host, root } = shadowHost()
    const slotted = document.createElement("span")
    slotted.style.cssText = "display: block; width: 60px; height: 30px; background: orange"
    host.append(slotted)
    const told: Array<string> = []
    const Members = (): JSX.Element => {
      const members = createBatch({ count: 1, initial: false, animate: () => ({ opacity: 1 }), whileHover: { opacity: 0.8 } })
      createEffect(members.when("hoverStart"), () => {
        told.push("start")
      })
      createEffect(members.when("hoverEnd"), () => {
        told.push("end")
      })
      return (
        <div {...members.at(0, { style: { width: "fit-content", padding: "10px", background: "teal" } })}>
          <span data-own style={{ display: "block", width: "60px", height: "30px", background: "navy" }} />
          <slot />
        </div>
      )
    }
    mountIn(root, () => <Members />)
    await raf()
    const own = root.querySelector<HTMLElement>("[data-own]")!
    await glide({ x: 5, y: 5 }, centreOf(own), 6)
    await until(() => told.length === 1, 2000, "hovered")
    await glide(centreOf(own), centreOf(slotted), 6)
    await paintedReads(() => undefined, 4)
    expect(told, "still hovered over the slotted content").toEqual(["start"])
    await glide(centreOf(slotted), { x: 5, y: 5 }, 6)
    await until(() => told.length === 2, 2000, "left")
    expect(told).toEqual(["start", "end"])
  })

  it("SI6: a whileFocus ward in a shadow root, tabbed to from a button beside it, takes its whileFocus look, and leaves it as focus moves on", async () => {
    const { root } = shadowHost()
    mountIn(root, () => (
      <>
        <button data-before>before</button>
        <wardic.div data-card tabindex="0" initial={{ opacity: 0.4 }} animate={{ opacity: 0.4 }} whileFocus={{ opacity: 1 }} transition={FAST} style={BOX} />
        <button data-next>next</button>
      </>
    ))
    await raf()
    const el = root.querySelector<HTMLElement>("[data-card]")!
    await tabTo(root.querySelector("[data-before]")!)
    await commands.realKey("press", "Tab")
    expect(root.activeElement, "on the ward").toBe(el)
    await until(() => Number(el.style.opacity) === 1, 2000, "its whileFocus look")
    await commands.realKey("press", "Tab")
    expect(root.activeElement, "on the next button").toBe(root.querySelector("[data-next]"))
    await until(() => Number(el.style.opacity) === 0.4, 2000, "back at rest")
  })

  it("SI7: a whileTap ward in a shadow root, tabbed to from a button beside it, is told tap at Enter", async () => {
    const { root } = shadowHost()
    const { Card, card } = cardOf({ whileTap: { opacity: 0.5 }, style: BOX }, (made) => (
      <button data-card {...made}>
        card
      </button>
    ))
    mountIn(root, () => (
      <>
        <button data-before>before</button>
        <Card />
      </>
    ))
    await raf()
    let tapped = false
    void card().next("tap").then(() => {
      tapped = true
    })
    await tabTo(root.querySelector("[data-before]")!)
    await commands.realKey("press", "Tab")
    expect(root.activeElement, "on the ward").toBe(root.querySelector("[data-card]"))
    await commands.realKey("press", "Enter")
    await until(() => tapped, 2000, "tapped by Enter")
  })

  it("SI8: a Reorder list in a shadow root: a Tab from the first row to the second, Space and ArrowDown move it", async () => {
    const { root } = shadowHost()
    const reorders: Array<string> = []
    const List = (): JSX.Element => {
      const [values, setValues] = createSignal<ReadonlyArray<string>>(["a", "b", "c", "d"])
      return (
        <Reorder.Group
          values={values()}
          onReorder={(next: ReadonlyArray<string>) => {
            reorders.push(next.join(""))
            setValues(next)
          }}
          style={{ margin: "0", padding: "0", width: "200px" }}
        >
          <For each={values()}>
            {(value) => (
              <Reorder.Item value={value} data-value={value} style={{ height: "40px", "list-style": "none", background: "#9cf" }}>
                {value}
              </Reorder.Item>
            )}
          </For>
        </Reorder.Group>
      )
    }
    mountIn(root, () => <List />)
    await settle()
    const row = (value: string): HTMLElement => root.querySelector<HTMLElement>(`[data-value="${value}"]`)!
    await tabTo(row("a"))
    await commands.realKey("press", "Tab")
    expect(root.activeElement, "on the second row").toBe(row("b"))
    await commands.realKey("press", "Space")
    await commands.realKey("press", "ArrowDown")
    await settle()
    expect(reorders, "moved a place down").toEqual(["acbd"])
    await commands.realKey("press", "Space")
    await settle()
  })

  it("SI9: a Batch in a shadow root: the pointer moving from one member to the next ends the first's hover and starts the second's", async () => {
    await mouse.move({ x: 5, y: 5 })
    const { root } = shadowHost()
    const told: Array<string> = []
    const Members = (): JSX.Element => {
      const members = createBatch({ count: 2, initial: false, animate: () => ({ opacity: 1 }), whileHover: { opacity: 0.8 } })
      createEffect(members.when("hoverStart"), ({ i }) => {
        told.push(`start ${i}`)
      })
      createEffect(members.when("hoverEnd"), ({ i }) => {
        told.push(`end ${i}`)
      })
      return (
        <div style={{ display: "flex" }}>
          <div data-member="0" {...members.at(0, { style: BOX })} />
          <div data-member="1" {...members.at(1, { style: BOX })} />
        </div>
      )
    }
    mountIn(root, () => <Members />)
    await raf()
    const member = (i: number): HTMLElement => root.querySelector<HTMLElement>(`[data-member="${i}"]`)!
    await glide({ x: 5, y: 5 }, centreOf(member(0)), 6)
    await until(() => told.length === 1, 2000, "the first hovered")
    await glide(centreOf(member(0)), centreOf(member(1)), 6)
    await until(() => told.length === 3, 2000, "the second hovered")
    expect(told).toEqual(["start 0", "end 0", "start 1"])
    await glide(centreOf(member(1)), { x: 5, y: 5 }, 6)
    await until(() => told.length === 4, 2000, "left")
  })

  it("SI10: a Batch in a shadow root: from one member, a Tab to the next, and Enter taps it", async () => {
    const { root } = shadowHost()
    const tapped: Array<number> = []
    const Members = (): JSX.Element => {
      const members = createBatch({ count: 2, initial: false, animate: () => ({ opacity: 1 }), whileTap: { opacity: 0.8 } })
      createEffect(members.when("tap"), ({ i }) => {
        tapped.push(i)
      })
      return (
        <div style={{ display: "flex" }}>
          <button data-member="0" {...members.at(0, { style: BOX })}>
            0
          </button>
          <button data-member="1" {...members.at(1, { style: BOX })}>
            1
          </button>
        </div>
      )
    }
    mountIn(root, () => <Members />)
    await raf()
    const member = (i: number): HTMLElement => root.querySelector<HTMLElement>(`[data-member="${i}"]`)!
    await tabTo(member(0))
    await commands.realKey("press", "Tab")
    expect(root.activeElement, "on the second member").toBe(member(1))
    await commands.realKey("press", "Enter")
    await until(() => tapped.length === 1, 2000, "tapped by Enter")
    expect(tapped).toEqual([1])
  })

  it("SI11: a whileTap ward on a host whose shadow root holds the focused button is told tap at Enter", async () => {
    const { Card, card } = cardOf({ whileTap: { opacity: 0.5 }, style: { "margin-top": "120px", "margin-left": "120px" } }, (made) => <div data-card {...made} />)
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <Card />
      </WardicProvider>
    ))
    await raf()
    const el = host.querySelector<HTMLElement>("[data-card]")!
    el.attachShadow({ mode: "open" }).innerHTML = "<button>inside</button>"
    const inside = el.shadowRoot!.querySelector("button")!
    let tapped = false
    void card().next("tap").then(() => {
      tapped = true
    })
    await tabTo(inside)
    await commands.realKey("press", "Enter")
    await until(() => tapped, 2000, "tapped by Enter, as the host's own key")
  })
})
