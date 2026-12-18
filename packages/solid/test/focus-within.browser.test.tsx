// Focus within (#1110) on Solid 2, in a real browser, with the keyboard's Tab and the mouse Playwright drives:
// a chip's label whose checkbox and remove button sit inside it, as an app's form controls do.
//
// - FWS1: `whileFocusWithin` at a Tab onto the checkbox inside; a Tab to the button inside never heads back;
//   a Tab out does.
// - FWS2: a mouse click inside doesn't show (`:has(:focus-visible)` fails): `whileFocusWithin` stays at rest, while
//   `focusing({ within: true })` reads it, and `focusing({ within: true, visible: true })` doesn't.
// - FWS3: `focusing()` is the element's own focus, any, as it was; `focusing({ visible: true })` the element's own
//   shown; `focusing({ within: true, visible: true })` follows the Tab inside.
// - FWS4: a Variant child takes `whileFocusWithin`'s label: the chip's icon lights with it.
// - FWS5: `whileFocus` wins a key both set: the focusable chip itself focused draws `whileFocus`'s, a Tab inside
//   `whileFocusWithin`'s.
// - FWS6: `focusStart` and `focusEnd` follow the ward's focus look: with `whileFocusWithin`, a Tab in tells one
//   start (`within`, the checkbox focused), a Tab between tells nothing, a Tab out one end (the button had it).
//   With `whileFocus` alone, the element's own, `within: false`, `focused` the element.
// - FWS7: the hooks' own `createWard` brings the `focus` Feature for `whileFocusWithin` as it's used.
// - FWS8: with no key, a listener brings the `focus` Feature and hears its own visible focus; a click's focus
//   first tells nothing (no lone `focusEnd`); with both keys, the events follow within.
// - FWS9 (#1126): a click's focus inside that a key then shows, as the browser's `:focus-visible` does:
//   `focusing({ within: true, visible: true })` turns on, `whileFocusWithin` lights, and `focusStart` is told once.
// - FWS10 (#1126): a button's own click focus that a key then shows: `focusing({ visible: true })` turns on and
//   `whileFocus` lights.
// - FWS11 (#1126): a read first asked after the click, its watch begun with the focus already there unshown:
//   it turns on at the key too.
// - FWS12 (#1126): the page's focus feed tells a focus a key shows once, and hears no key after it: more keys
//   while it shows tell nothing more.
import * as InputSource from "@wardic/core/InputSource"
import { DomLive } from "@wardic/dom"
import * as DomInput from "@wardic/dom/DomInput"
import { domAnimation } from "@wardic/solid"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { constVoid } from "effect/Function"
import * as Layer from "effect/Layer"
import { afterEach, describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import { createWard as autoWard, makeWard, type WardFocusInfo } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { opacityOf, paintedReads, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { centreOf, mouse } from "./real-mouse.ts"

const { createWard } = makeWard({ env: DomLive, features: [domAnimation] })

const FAST = { type: "tween", duration: 0.15, ease: "linear" } as const

afterEach(() => {
  ;(document.activeElement as HTMLElement | null)?.blur()
})

/** Tabs until `el` has the focus: the first Tab may land on the test's own frame. */
const tabTo = async (el: Element): Promise<void> => {
  for (let i = 0; i < 6; i++) {
    if (document.activeElement === el) return
    await commands.realKey("press", "Tab")
  }
  expect(document.activeElement, "tabbed to it").toBe(el)
}

/** The chip: a label at rest at opacity 0.4, its checkbox and its remove button inside, after a button before it. */
const chipOf = (config: object) => {
  let ward!: ReturnType<typeof createWard>
  const Chip = () => {
    ward = createWard({ initial: { opacity: 0.4 }, animate: { opacity: 0.4 }, transition: FAST }, config)
    return (
      <div>
        <button data-before>before</button>
        <label data-chip {...ward}>
          <input type="checkbox" data-box />
          <button data-remove>×</button>
        </label>
        <button data-after>after</button>
      </div>
    )
  }
  const { host, unmount } = mount(() => <Chip />)
  const find = (name: string) => host.querySelector<HTMLElement>(`[data-${name}]`)!
  return { ward: () => ward, chip: () => find("chip"), box: () => find("box"), remove: () => find("remove"), after: () => find("after"), before: () => find("before"), unmount }
}

describe("focus within (#1110)", () => {
  it("FWS1: whileFocusWithin at a Tab inside; a Tab between inside never heads back; a Tab out does", async () => {
    const scene = chipOf({ whileFocusWithin: { opacity: 1 } })
    await until(() => opacityOf(scene.chip()) === 0.4, 2000, "at rest")
    scene.before().focus()
    await tabTo(scene.box())
    await until(() => opacityOf(scene.chip()) === 1, 2000, "lit by the Tab inside")
    await commands.realKey("press", "Tab")
    expect(document.activeElement, "on the remove button").toBe(scene.remove())
    const between = await paintedReads(() => opacityOf(scene.chip()), 10)
    expect(Math.min(...between), "never headed back").toBe(1)
    await commands.realKey("press", "Tab")
    expect(document.activeElement, "out, on the button after").toBe(scene.after())
    await until(() => opacityOf(scene.chip()) === 0.4, 2000, "back at rest")
    scene.unmount()
  })

  it("FWS2: a mouse click inside doesn't show: whileFocusWithin stays, focusing({ within }) reads it", async () => {
    const scene = chipOf({ whileFocusWithin: { opacity: 1 } })
    const ward = scene.ward()
    // Read before the click: each read's watch begins as the page settles.
    const readAll = () => `${ward.focusing({ within: true })} ${ward.focusing({ within: true, visible: true })} ${ward.focusing()}`
    expect(readAll(), "nothing focused").toBe("false false false")
    await until(() => opacityOf(scene.chip()) === 0.4, 2000, "at rest")
    await mouse.down(centreOf(scene.box()))
    await mouse.up(centreOf(scene.box()))
    await until(() => readAll() === "true false false", 2000, "within, not shown, not its own")
    await paintedReads(() => undefined, 8)
    expect(document.activeElement, "the click focused the checkbox").toBe(scene.box())
    expect(opacityOf(scene.chip()), "no visible focus: at rest").toBe(0.4)
    scene.unmount()
  })

  it("FWS3: focusing()'s own and visible readings, and within's at a Tab inside", async () => {
    const scene = chipOf({})
    const ward = scene.ward()
    // Asked as they're read: each its own watch.
    const readAll = () => `${ward.focusing()} ${ward.focusing({ visible: true })} ${ward.focusing({ within: true, visible: true })}`
    expect(readAll(), "nothing focused").toBe("false false false")
    scene.before().focus()
    await tabTo(scene.box())
    await until(() => readAll() === "false false true", 2000, "within and shown, not its own")
    await commands.realKey("press", "Tab")
    await commands.realKey("press", "Tab")
    await until(() => readAll() === "false false false", 2000, "out")
    scene.unmount()
  })

  it("FWS4: a Variant child takes whileFocusWithin's label", async () => {
    const Chip = () => {
      const chip = createWard({ variants: { rest: {}, lit: {} }, initial: "rest", animate: "rest", whileFocusWithin: "lit", transition: FAST })
      const mark = createWard({ follow: chip }, { variants: { rest: { opacity: 0.4 }, lit: { opacity: 1 } }, transition: FAST })
      return (
        <label {...chip}>
          <span data-icon {...mark} />
          <input type="checkbox" data-box />
        </label>
      )
    }
    const { host, unmount } = mount(() => <Chip />)
    const icon = () => host.querySelector<HTMLElement>("[data-icon]")
    await until(() => icon() !== null && opacityOf(icon()!) === 0.4, 2000, "the icon at rest")
    await tabTo(host.querySelector("[data-box]")!)
    await until(() => opacityOf(icon()!) === 1, 2000, "the icon lit with the chip")
    unmount()
  })

  it("FWS5: whileFocus wins a key both set", async () => {
    const Chip = () => {
      const ward = createWard({ initial: { opacity: 0.4 }, animate: { opacity: 0.4 }, whileFocusWithin: { opacity: 0.7 }, whileFocus: { opacity: 1 }, transition: FAST })
      return (
        <label data-chip tabindex={0} {...ward}>
          <input type="checkbox" data-box />
        </label>
      )
    }
    const { host, unmount } = mount(() => <Chip />)
    const chip = () => host.querySelector<HTMLElement>("[data-chip]")!
    await until(() => opacityOf(chip()) === 0.4, 2000, "at rest")
    await tabTo(chip())
    await until(() => opacityOf(chip()) === 1, 2000, "its own focus: whileFocus's")
    await tabTo(host.querySelector("[data-box]")!)
    await until(() => opacityOf(chip()) === 0.7, 2000, "inside: whileFocusWithin's")
    unmount()
  })

  it("FWS6: focusStart and focusEnd follow the ward's focus look, with within and the element focused", async () => {
    const told: Array<string> = []
    const named = (el: Element): string => ["box", "remove", "chip"].find((name) => el.hasAttribute(`data-${name}`)) ?? el.tagName
    const note = (name: string) => (info: WardFocusInfo) => told.push(`${name} ${info.within} ${named(info.focused)} ${info.element === scene.chip()}`)
    const scene = chipOf({ whileFocusWithin: { opacity: 1 } })
    scene.ward().on("focusStart", note("start"))
    scene.ward().on("focusEnd", note("end"))
    scene.before().focus()
    await tabTo(scene.box())
    await commands.realKey("press", "Tab")
    await commands.realKey("press", "Tab")
    await until(() => told.length === 2, 2000, "a start and an end")
    expect(told).toEqual(["start true box true", "end true remove true"])
    scene.unmount()

    const own: Array<string> = []
    const Own = () => {
      const ward = createWard({ whileFocus: { opacity: 1 } })
      ward.on("focusStart", (info) => own.push(`start ${info.within} ${info.focused === info.element}`))
      ward.on("focusEnd", (info) => own.push(`end ${info.within} ${info.focused === info.element}`))
      return <button data-own {...ward} />
    }
    const second = mount(() => <Own />)
    await tabTo(second.host.querySelector("[data-own]")!)
    await commands.realKey("press", "Tab")
    await until(() => own.length === 2, 2000, "its own start and end")
    expect(own).toEqual(["start false true", "end false true"])
    second.unmount()
  })

  it("FWS7: the hooks' own createWard brings the focus Feature for whileFocusWithin as it's used", async () => {
    const Chip = () => {
      const ward = autoWard({ initial: { opacity: 0.4 }, animate: { opacity: 0.4 }, whileFocusWithin: { opacity: 1 }, transition: FAST })
      return (
        <label data-chip {...ward}>
          <input type="checkbox" data-box />
        </label>
      )
    }
    const { host, unmount } = mount(() => <Chip />)
    const chip = () => host.querySelector<HTMLElement>("[data-chip]")!
    await until(() => opacityOf(chip()) === 0.4, 2000, "at rest")
    // Its Feature is fetched as the ward is made: Tab in once it's there.
    await paintedReads(() => undefined, 10)
    await tabTo(host.querySelector("[data-box]")!)
    await until(() => opacityOf(chip()) === 1, 3000, "lit")
    unmount()
  })

  it("FWS8: the events with no key load the focus Feature, a click first tells no lone end, and both keys follow within", async () => {
    // No key: the hooks' own createWard brings `focus` for the listener, and its events are its own visible focus.
    const plain: Array<string> = []
    const Plain = () => {
      const ward = autoWard({})
      ward.on("focusStart", (info) => plain.push(`start ${info.within}`))
      ward.on("focusEnd", (info) => plain.push(`end ${info.within}`))
      return <button data-plain {...ward} />
    }
    const first = mount(() => <Plain />)
    const button = () => first.host.querySelector<HTMLElement>("[data-plain]")!
    await paintedReads(() => undefined, 10)
    // A click first: a focus that doesn't show, so nothing to start, and nothing to end as it goes.
    await mouse.down(centreOf(button()))
    await mouse.up(centreOf(button()))
    await paintedReads(() => undefined, 4)
    button().blur()
    await paintedReads(() => undefined, 4)
    expect(plain, "a click's focus tells nothing").toEqual([])
    await tabTo(button())
    await commands.realKey("press", "Tab")
    await until(() => plain.length === 2, 3000, "a start and an end")
    expect(plain).toEqual(["start false", "end false"])
    first.unmount()

    // Both keys: the events follow within, once each, the element's own focus among it.
    const both: Array<string> = []
    const scene = chipOf({ whileFocus: { opacity: 0.8 }, whileFocusWithin: { opacity: 1 } })
    scene.ward().on("focusStart", (info) => both.push(`start ${info.within}`))
    scene.ward().on("focusEnd", (info) => both.push(`end ${info.within}`))
    scene.before().focus()
    await tabTo(scene.box())
    await commands.realKey("press", "Tab")
    await commands.realKey("press", "Tab")
    await until(() => both.length === 2, 2000, "a start and an end")
    expect(both).toEqual(["start true", "end true"])
    scene.unmount()
  })
})

describe("a focus a key makes visible (#1126)", () => {
  it("FWS9: a click's focus inside a key then shows: focusing({ within, visible }) and whileFocusWithin turn on, one focusStart", async () => {
    const scene = chipOf({ whileFocusWithin: { opacity: 1 } })
    const ward = scene.ward()
    const starts: Array<string> = []
    ward.on("focusStart", (info) => starts.push(`start ${info.within}`))
    // Read before the click: each read's watch begins as the page settles.
    const readAll = () => `${ward.focusing({ within: true })} ${ward.focusing({ within: true, visible: true })}`
    expect(readAll(), "nothing focused").toBe("false false")
    await until(() => opacityOf(scene.chip()) === 0.4, 2000, "at rest")
    await mouse.down(centreOf(scene.box()))
    await mouse.up(centreOf(scene.box()))
    await until(() => readAll() === "true false", 2000, "within, not shown")
    expect(scene.box().matches(":focus-visible"), "the browser doesn't show a click's focus").toBe(false)
    await commands.realKey("press", "Space")
    expect(scene.box().matches(":focus-visible"), "the browser shows it after a key").toBe(true)
    await until(() => readAll() === "true true", 2000, "shown after the key")
    await until(() => opacityOf(scene.chip()) === 1, 2000, "whileFocusWithin lit")
    expect(starts, "one start").toEqual(["start true"])
    scene.unmount()
  })

  it("FWS10: a button's own click focus a key then shows: focusing({ visible: true }) and whileFocus turn on", async () => {
    let ward!: ReturnType<typeof createWard>
    const Own = () => {
      ward = createWard({ initial: { opacity: 0.4 }, animate: { opacity: 0.4 }, whileFocus: { opacity: 1 }, transition: FAST })
      return <button data-own {...ward}>own</button>
    }
    const { host, unmount } = mount(() => <Own />)
    const button = () => host.querySelector<HTMLElement>("[data-own]")!
    const readAll = () => `${ward.focusing()} ${ward.focusing({ visible: true })}`
    expect(readAll(), "nothing focused").toBe("false false")
    await until(() => opacityOf(button()) === 0.4, 2000, "at rest")
    await mouse.down(centreOf(button()))
    await mouse.up(centreOf(button()))
    await until(() => readAll() === "true false", 2000, "its own, not shown")
    expect(button().matches(":focus-visible"), "the browser doesn't show a click's focus").toBe(false)
    await commands.realKey("press", "a")
    expect(button().matches(":focus-visible"), "the browser shows it after a key").toBe(true)
    await until(() => readAll() === "true true", 2000, "shown after the key")
    await until(() => opacityOf(button()) === 1, 2000, "whileFocus lit")
    unmount()
  })

  it("FWS11: a read first asked after the click's focus turns on at the key", async () => {
    const scene = chipOf({})
    await paintedReads(() => undefined, 4)
    await mouse.down(centreOf(scene.box()))
    await mouse.up(centreOf(scene.box()))
    expect(document.activeElement, "the click focused the checkbox").toBe(scene.box())
    const ward = scene.ward()
    // Its watch begins now, with the click's focus already inside.
    const read = () => ward.focusing({ within: true, visible: true })
    expect(read(), "not shown").toBe(false)
    await paintedReads(() => undefined, 4)
    await commands.realKey("press", "Space")
    expect(scene.box().matches(":focus-visible"), "the browser shows it after a key").toBe(true)
    await until(() => read(), 2000, "shown after the key")
    scene.unmount()
  })

  it("FWS12: the page's focus feed tells a focus a key shows once, and more keys nothing", async () => {
    const scene = chipOf({})
    const input = Effect.runSync(Effect.scoped(Layer.build(DomInput.layer))).pipe(Context.get(InputSource.InputSource))
    const told: Array<string> = []
    const off = input.focus(scene.chip())((e) => told.push(`${e.type} ${e.visible}`), constVoid)
    await mouse.down(centreOf(scene.box()))
    await mouse.up(centreOf(scene.box()))
    await commands.realKey("press", "Space")
    await commands.realKey("press", "Space")
    await commands.realKey("press", "a")
    off()
    expect(told, "the click's, then the key's once").toEqual(["focus false", "focus true"])
    scene.unmount()
  })
})
