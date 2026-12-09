// The hooks' `show` wards with each key a rune may give one, in a real browser (#1124's PR 4, stage B): a ward
// with a `show` of its own, read the same whichever engine runs it.
//
// - SO1: a `show` ward that follows takes its leader's names as they change, a leader with a `show` of its own
//   and one with none; and a ward with no `show` follows a `show` leader the same.
// - SO2: a `show` ward that pops leaves out of the flow, pinned where it was by the corner it names (its top
//   left where it names none), what comes after it in its place at once; and it's gone once its exit lands.
// - SO3: a `show` ward's runes' `props` are its element's attributes, an accessor's followed, carried through
//   `ward.with()`, and on it as it's shown again.
// - SO4: a `show` ward given `tag: "circle"` starts with its attribute keys as attributes, none in its style,
//   and animates them as attributes.
// - SO5: a `show` ward given its Subject, an element another renders, moves it, hides it where it is and
//   shows it again; its `props` set on it and what it had put back as it lets go; an SVG element's attribute
//   keys as attributes, by its own tag.
// - SO6: a `show` ward's own settings and a config scope's: `skipAnimations` and `reducedMotion` land a move
//   at once over its own slow tween, and its own `skipAnimations: false` beats a scope's around it.
// - SO7: a `show` leader's followers take the name it leaves by, one with a `show` of its own and one with
//   none, and fade by it while it's on the page.
// - SO8: a `show` ward that lays out slides into the space a `show` ward above it leaves, out of its way as it
//   comes back, and down as the one above it grows by its `layoutDependency`.
// - SO9: a `show` view hands the `layoutId` twins inside it home as it starts to leave, one with a `show` of
//   its own and one with none, each flying home while the view is still on the page.
// - SO10: a `show` ward that drags is `draggable="false"` with its axis's `touch-action` from its first render, follows the pointer
//   with its `whileDrag` on while it's held, and drags again once it's hidden and shown again.
// - SO11: a `show` ward's grip (`createGrip`): a press on it drags the ward, one elsewhere on the ward doesn't,
//   and the grip takes the ward's axis's `touch-action`, the ward none while its grip's in use.
// - SO12: a `show` ward given a layout group (`createLayoutGroup`) puts the group's id before its `layoutId`.
// - SO13: a `show` ward's `onUpdate` is told each step it draws, and its `transformTemplate` writes its transform
//   from its first render.
// - SO14: a `show` ward with `inherit: false` takes none of its leader's names, where one without it does.
// - SO15: a `show` ward's `lifted` has its `whileDrag` on while it's lifted.
// - SO16: a `show` ward's layout measures call its `onBeforeLayoutMeasure`, then its `onLayoutMeasure` with its box.
// - SO17: a `show` ward with `enter: false` starts at its `animate` with no entrance, leaves to its `initial`, and
//   enters from it as it's shown again; one whose element the page takes away and draws again enters it afresh.
import type { JSX } from "@solidjs/web"
import type { WardicVariantTransition } from "@wardic/core/unstable/Config"
import * as UndefinedOr from "effect/UndefinedOr"
import { createSignal, flush, Show, untrack } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createConfigScope, createGrip, createLayoutGroup, createWard, type HookLayoutGroup, type HookWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { opacityOf, raf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const SLOW: WardicVariantTransition = { type: "tween", duration: 10, ease: "linear" }

// A square at left 60 and top 60, inside the test iframe, and a grip in its top left.
const PIECE = ".so-piece{position:absolute;left:60px;top:60px;width:80px;height:80px;background:#9cf}.so-grip{display:block;width:30px;height:30px;padding:0;border:0}"

/** The x an element is drawn at, from its transform: 0 with none. */
const xOf = (el: Element): number => new DOMMatrix(getComputedStyle(el).transform).m41

/**
 * A `show` ward moved to `100` once mounted: the ward `made` gives, built by `around` (`within`, or as it is),
 * and its x read back at `after` ms.
 */
const movedBy = async (made: (to: () => number, shown: () => boolean) => HookWard, around: (piece: () => JSX.Element) => JSX.Element = (piece) => piece(), after = 150): Promise<number> => {
  const [to, setTo] = createSignal(0)
  const shown = (): boolean => true
  const Piece = (): JSX.Element => {
    const ward = made(to, shown)
    return <div data-piece {...ward} />
  }
  const { host, unmount } = mount(() => <section>{around(() => <Piece />)}</section>)
  await settle()
  setTo(100)
  flush()
  await wait(after)
  const x = xOf(host.querySelector<HTMLElement>("[data-piece]")!)
  unmount()
  return x
}

const STATE = { true: "open", false: "closed" } as const

/** The name a leader gives for `on`. */
const nameOf = (on: boolean): "open" | "closed" => STATE[String(on) as "true" | "false"]

const at = (host: HTMLElement, name: string): HTMLElement => host.querySelector(`[data-part="${name}"]`) as HTMLElement

/** Whether `el`'s drawn opacity is `to`, near enough. */
const near = (el: HTMLElement, to: number): boolean => Math.abs(opacityOf(el) - to) < 0.01

describe("a ward with a show of its own, and the keys its runes give it", () => {
  it("SO1: a show ward that follows takes its leader's names as they change, a show leader's and a plain one's; a plain ward follows a show leader the same", async () => {
    const [open, setOpen] = createSignal(false)
    // Shown throughout.
    const shown = (): boolean => true
    const Parts = (): JSX.Element => {
      const panel = createWard({ show: shown, initial: false, animate: () => nameOf(open()) })
      const chevron = createWard({ follow: panel, show: shown }, { variants: { open: { opacity: 1 }, closed: { opacity: 0.2 } } })
      const arrow = createWard({ follow: panel }, { variants: { open: { opacity: 1 }, closed: { opacity: 0.4 } } })
      const card = createWard({ initial: false, animate: () => nameOf(open()) })
      const badge = createWard({ follow: card, show: shown }, { variants: { open: { opacity: 1 }, closed: { opacity: 0.3 } } })
      return (
        <section>
          <div data-part="panel" {...panel} />
          <div data-part="chevron" {...chevron} />
          <div data-part="arrow" {...arrow} />
          <div data-part="card" {...card} />
          <div data-part="badge" {...badge} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Parts />)
    await until(() => near(at(host, "chevron"), 0.2) && near(at(host, "arrow"), 0.4) && near(at(host, "badge"), 0.3), 1000, "each follower at its leader's first name, closed")
    setOpen(true)
    flush()
    await until(() => opacityOf(at(host, "chevron")) > 0.99 && opacityOf(at(host, "arrow")) > 0.99 && opacityOf(at(host, "badge")) > 0.99, 2000, "each following its leader open")
    setOpen(false)
    flush()
    await until(() => opacityOf(at(host, "chevron")) < 0.21 && opacityOf(at(host, "arrow")) < 0.41 && opacityOf(at(host, "badge")) < 0.31, 2000, "and closed again")
    unmount()
  })

  it("SO7: a show leader's followers take the name it leaves by: one with a show of its own and one with none fade as it does", async () => {
    const [open, setOpen] = createSignal(true)
    const shown = (): boolean => true
    const Card = (): JSX.Element => {
      const frame = createWard({ show: open, variants: { open: { opacity: 1 }, closed: { opacity: 0 } }, initial: "closed", animate: "open", exit: "closed", transition: { type: "tween", duration: 0.4, ease: "linear" } })
      const title = createWard({ follow: frame }, { variants: { open: { opacity: 1 }, closed: { opacity: 0 } }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      const text = createWard({ follow: frame, show: shown }, { variants: { open: { opacity: 1 }, closed: { opacity: 0 } }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      return (
        <Show when={frame.mounted()}>
          <section {...frame}>
            <h2 data-part="title" {...title} />
            <p data-part="text" {...text} />
          </section>
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Card />)
    await until(() => at(host, "text") !== null && opacityOf(at(host, "title")) >= 0.99 && opacityOf(at(host, "text")) >= 0.99, 2000, "both followers open")
    const title = at(host, "title")
    const text = at(host, "text")
    setOpen(false)
    flush()
    let fading = false
    await until(
      () => {
        if (text.isConnected && opacityOf(title) > 0.1 && opacityOf(title) < 0.9 && opacityOf(text) > 0.1 && opacityOf(text) < 0.9) fading = true
        return !text.isConnected
      },
      3000,
      "the card gone",
    )
    expect(fading, "both followers fading to its exit's name while it was on the page").toBe(true)
    unmount()
  })

  it("SO2: a show ward that pops leaves out of the flow, pinned by the corner it names, what's after it in its place at once, and goes once its exit lands", async () => {
    const [open, setOpen] = createSignal(true)
    const wards: Record<string, HookWard> = {}
    /** A column: a card that pops by `pop` as it leaves, and what comes after it. */
    const Column = (props: { readonly name: string; readonly pop: true | "bottom-right" }): JSX.Element => {
      const card = createWard({ show: open, pop: untrack(() => props.pop), exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      wards[untrack(() => props.name)] = card
      return (
        <section style={{ position: "relative", width: "100px" }}>
          <Show when={card.mounted()}>
            <div data-part={props.name} {...card}>
              <div style={{ height: "40px" }} />
            </div>
          </Show>
          <div data-part={`${props.name}-after`} style={{ height: "20px" }} />
        </section>
      )
    }
    const { host, unmount } = mount(() => (
      <>
        <Column name="plain" pop={true} />
        <Column name="corner" pop="bottom-right" />
      </>
    ))
    await until(() => at(host, "plain") !== null && at(host, "corner") !== null, 2000, "both cards on the page")
    const plain = at(host, "plain")
    const corner = at(host, "corner")
    expect(at(host, "plain-after").offsetTop, "what's after the card below it").toBe(40)
    setOpen(false)
    flush()
    let pinned = false
    let cornered = false
    let inItsPlace = false
    await until(
      () => {
        if (plain.isConnected && corner.isConnected && opacityOf(plain) > 0.05 && opacityOf(plain) < 0.95) {
          const plainStyle = getComputedStyle(plain)
          if (plainStyle.position === "absolute" && plain.style.top !== "" && plain.style.left !== "" && plain.style.bottom === "" && plain.style.right === "") pinned = true
          if (getComputedStyle(corner).position === "absolute" && corner.style.right !== "" && corner.style.bottom !== "" && corner.style.left === "" && corner.style.top === "") cornered = true
          if (at(host, "plain-after").offsetTop === 0 && at(host, "corner-after").offsetTop === 0) inItsPlace = true
        }
        return Boolean(!plain.isConnected && !corner.isConnected)
      },
      3000,
      "both cards off the page",
    )
    expect(pinned, "the plain one pinned by its top left as it fades").toBe(true)
    expect(cornered, "the other by its bottom right").toBe(true)
    expect(inItsPlace, "what's after each in its place while it fades").toBe(true)
    expect(wards.plain!.mounted(), "gone once its exit has landed").toBe(false)
    unmount()
  })

  it("SO3: a show ward's props are its element's attributes, an accessor's followed, carried through with, and on it as it's shown again", async () => {
    const [open, setOpen] = createSignal(true)
    const [busy, setBusy] = createSignal(false)
    let given: HTMLElement | undefined
    let ward!: HookWard
    const Drawer = (): JSX.Element => {
      ward = createWard(
        { show: open, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.1 } },
        { props: { role: "dialog", "aria-busy": () => String(busy()) as "true" | "false", "data-open": true, hidden: false } },
      )
      return <aside data-drawer {...ward.with({ ref: (element) => void (given = element), style: { color: "rgb(255, 0, 0)" } })} />
    }
    const { host, unmount } = mount(() => <Drawer />)
    const drawer = host.querySelector<HTMLElement>("[data-drawer]") as HTMLElement
    expect(given, "its own ref ran").toBe(drawer)
    expect(drawer.style.color, "its own style is there").toBe("rgb(255, 0, 0)")
    expect([drawer.getAttribute("role"), drawer.getAttribute("aria-busy"), drawer.getAttribute("data-open")], "its runes' props, through with").toEqual(["dialog", "false", ""])
    expect(drawer.hasAttribute("hidden"), "`false` leaves it off").toBe(false)
    setBusy(true)
    flush()
    expect(drawer.getAttribute("aria-busy"), "followed").toBe("true")
    setOpen(false)
    flush()
    await until(() => !ward.mounted(), 2000, "its exit landed")
    expect(drawer.style.display, "hidden where it is").toBe("none")
    setOpen(true)
    flush()
    await until(() => drawer.style.display !== "none", 2000, "shown again")
    expect([drawer.getAttribute("role"), drawer.getAttribute("aria-busy")], "its props still its element's").toEqual(["dialog", "true"])
    unmount()
  })

  it("SO4: a show ward given tag circle starts with its attribute keys as attributes, none in its style, and animates them as attributes", async () => {
    const shown = (): boolean => true
    const Dot = (): JSX.Element => {
      const dot = createWard({ show: shown, tag: "circle", initial: { cx: 10, r: 5 }, animate: { cx: 40 }, transition: { type: "tween", duration: 0.2 } })
      return (
        <svg width="100" height="100">
          <circle {...dot} />
        </svg>
      )
    }
    const { host, unmount } = mount(() => <Dot />)
    const dot = host.querySelector("circle")!
    expect([dot.getAttribute("cx"), dot.getAttribute("r")], "attributes on its first render").toEqual(["10", "5"])
    expect(dot.style.getPropertyValue("cx"), "not in its style").toBe("")
    await until(() => dot.getAttribute("cx") === "40", 2000, "animated as an attribute")
    expect(dot.style.getPropertyValue("cx"), "nor once it has").toBe("")
    unmount()
  })

  it("SO5: a show ward given its Subject moves it, hides it and shows it again, sets its props on it and puts back what it had; an SVG one by its own tag", async () => {
    const [open, setOpen] = createSignal(true)
    let page!: HTMLElement
    let dot!: SVGCircleElement
    let ward!: HookWard
    const Layout = (): JSX.Element => {
      // Made first, as a router's outlet has it, and the ward is never spread on either.
      page = (
        <article data-page role="note">
          a page
        </article>
      ) as HTMLElement
      dot = (<circle r="5" />) as SVGCircleElement
      ward = createWard(
        { subject: page, show: open },
        { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.1 } },
        { props: { role: "main" } },
      )
      createWard({ subject: dot, show: () => true, initial: { cx: 10 }, animate: { cx: 40 }, transition: { type: "tween", duration: 0.2 } })
      return (
        <section>
          {page}
          <svg width="100" height="100">
            {dot}
          </svg>
        </section>
      )
    }
    const { unmount } = mount(() => <Layout />)
    expect(page.getAttribute("role"), "its props set on the element it was given").toBe("main")
    expect(dot.getAttribute("cx"), "an SVG one's attribute on its first frame").toBe("10")
    expect(dot.style.getPropertyValue("cx"), "not in its style").toBe("")
    await until(() => opacityOf(page) >= 0.99 && dot.getAttribute("cx") === "40", 2000, "both moved")
    setOpen(false)
    flush()
    await until(() => !ward.mounted(), 2000, "its exit landed")
    expect(page.style.display, "hidden where it is").toBe("none")
    setOpen(true)
    flush()
    await until(() => page.style.display !== "none" && opacityOf(page) >= 0.99, 2000, "shown again")
    unmount()
    expect(page.getAttribute("role"), "what it had before is back").toBe("note")
  })

  it("SO6: a show ward's own settings and a config scope's land a move at once, and its own skipAnimations false beats a scope's", async () => {
    const skipping = createConfigScope({ skipAnimations: true })
    expect(await movedBy((to, shown) => createWard(skipping, { show: shown, animate: () => ({ x: to() }), transition: SLOW })), "a scope's, as a rune: skipped").toBeCloseTo(100, 0)
    const reduced = createConfigScope({ reducedMotion: "always" })
    expect(await movedBy((to, shown) => createWard(reduced, { show: shown, animate: () => ({ x: to() }), transition: SLOW })), "reduced").toBeCloseTo(100, 0)
    expect(await movedBy((to, shown) => createWard({ show: shown, animate: () => ({ x: to() }), transition: SLOW, skipAnimations: true })), "its own").toBeCloseTo(100, 0)
    expect(
      await movedBy((to, shown) => createWard({ show: shown, animate: () => ({ x: to() }), transition: SLOW, skipAnimations: false }), (piece) => skipping.within(piece)),
      "its own `skipAnimations: false`",
    ).toBeLessThan(30)
  })

  it("SO8: a show ward that lays out slides into the space a show ward above it leaves, and out of its way as it comes back, by its layoutDependency too", async () => {
    const [open, setOpen] = createSignal(true)
    const [tall, setTall] = createSignal(false)
    const shown = (): boolean => true
    const Column = (): JSX.Element => {
      const card = createWard({ show: open, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.1 } })
      const grows = createWard({ show: shown, layout: true, layoutDependency: tall, transition: { type: "tween", duration: 0.3, ease: "linear" } })
      const below = createWard({ show: shown, layout: true, transition: { type: "tween", duration: 0.3, ease: "linear" } })
      return (
        <section>
          <div data-part="card" {...card}>
            <div style={{ height: "40px" }} />
          </div>
          <div data-part="grows" {...grows}>
            <div style={{ height: "20px" }} />
            <Show when={tall()}>
              <div style={{ height: "40px" }} />
            </Show>
          </div>
          <div data-part="below" {...below}>
            <div style={{ height: "20px" }} />
          </div>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Column />)
    const below = at(host, "below")
    await settle()
    /** Whether `el`, on its way `by` pixels down from where it is (up, for a negative `by`), was seen between the two before it got there. */
    const slidBy = async (el: HTMLElement, by: number): Promise<boolean> => {
      const from = el.getBoundingClientRect().top
      const to = from + by
      let between = false
      await until(
        () => {
          const top = el.getBoundingClientRect().top
          if (top > Math.min(from, to) + 3 && top < Math.max(from, to) - 3) between = true
          return Math.abs(top - to) < 0.5
        },
        3000,
        "it reached its new place",
      )
      return between
    }
    const up = slidBy(below, -40)
    setOpen(false)
    flush()
    expect(await up, "it slid up into the space the card left").toBe(true)
    const down = slidBy(below, 40)
    setOpen(true)
    flush()
    expect(await down, "and down out of its way as it came back").toBe(true)
    await settle()
    const pushed = slidBy(below, 40)
    setTall(true)
    flush()
    expect(await pushed, "pushed down by the one above it growing, as its layoutDependency says").toBe(true)
    unmount()
  })

  it("SO9: a show view hands the twins inside it home as it starts to leave: one with a show of its own, and one with none, each flying home before the view goes", async () => {
    const [open, setOpen] = createSignal(false)
    const shown = (): boolean => true
    const View = (): JSX.Element => {
      const frame = createWard({ show: open, initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.1 } })
      const plainCard = createWard({ layoutId: "so-plain" })
      const ownCard = createWard({ layoutId: "so-own", show: shown })
      /** The view's two twins: made each time it's shown, as a view's insides are. */
      const Insides = (): JSX.Element => {
        const plainBig = createWard({ layoutId: "so-plain" })
        const ownBig = createWard({ layoutId: "so-own", show: shown })
        return (
          <>
            <div class="so-big so-plain-big" data-part="plain-big" {...plainBig} />
            <div class="so-big so-own-big" data-part="own-big" {...ownBig} />
          </>
        )
      }
      return (
        <section style={{ position: "relative", width: "600px", height: "400px" }}>
          <style>
            {
              ".so-home{position:absolute;top:300px;width:60px;height:60px}.so-plain-home{left:20px}.so-own-home{left:100px}.so-big{position:absolute;top:20px;width:120px;height:120px}.so-plain-big{left:260px}.so-own-big{left:420px}"
            }
          </style>
          <div class="so-home so-plain-home" data-part="plain-home" {...plainCard} />
          <div class="so-home so-own-home" data-part="own-home" {...ownCard} />
          <Show when={frame.mounted()}>
            <div data-part="view" {...frame}>
              <Insides />
            </div>
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <View />)
    const left = (el: Element): number => el.getBoundingClientRect().left - host.getBoundingClientRect().left
    const plainHome = left(at(host, "plain-home"))
    const ownHome = left(at(host, "own-home"))
    setOpen(true)
    flush()
    await until(() => at(host, "view") !== null, 2000, "the view on the page")
    // Each twin flies out from its card's place to its own, and settles there.
    let last = Number.NaN
    await until(
      () => {
        const now = left(at(host, "plain-big")) + left(at(host, "own-big"))
        const still = Math.abs(now - last) < 0.5 && left(at(host, "own-big")) > 400
        last = now
        return still
      },
      4000,
      "both twins at their own places",
    )
    const view = at(host, "view")
    setOpen(false)
    flush()
    let plainFlew = false
    let ownFlew = false
    await until(
      () => {
        const plain = left(at(host, "plain-home")) - plainHome
        const own = left(at(host, "own-home")) - ownHome
        if (view.isConnected && plain > 20 && plain < 220) plainFlew = true
        if (view.isConnected && own > 20 && own < 300) ownFlew = true
        return !view.isConnected
      },
      5000,
      "the view gone",
    )
    expect(plainFlew, "the plain card's twin on its way home while the view was still on the page").toBe(true)
    expect(ownFlew, "and the one with a show of its own").toBe(true)
    expect(Math.abs(left(at(host, "plain-home")) - plainHome), "home, or all but, as the view went").toBeLessThan(4)
    expect(Math.abs(left(at(host, "own-home")) - ownHome), "both of them").toBeLessThan(4)
    unmount()
  })

  it("SO10: a show ward that drags is draggable false with its axis's touch-action, follows the pointer with its whileDrag on, and drags again once it's shown again", async () => {
    const [open, setOpen] = createSignal(true)
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      ward = createWard({ show: open, drag: "x", dragElastic: 0, dragMomentum: false, whileDrag: { opacity: 0.5 }, transition: { type: "tween", duration: 0.05 } })
      return <div class="so-piece" data-piece {...ward} />
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{PIECE}</style>
        <Piece />
      </section>
    ))
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    expect(piece.getAttribute("draggable"), "draggable false, as a drag needs, from its first render").toBe("false")
    expect(piece.style.touchAction, "no browser panning along its axis").toBe("pan-y")
    expect(piece.style.userSelect, "and no text selection").toBe("none")
    await ward.next("ready")
    const home = piece.getBoundingClientRect().left
    /** Its piece pressed and taken 40 px right, its opacity read while it's held, and let go. */
    const dragged = async (): Promise<number> => {
      const from = centreOf(piece)
      await mouse.move(from)
      await mouse.down(from)
      await glide(from, add(from, 40, 0), 6)
      let held = 1
      await until(
        () => {
          held = Number(getComputedStyle(piece).opacity)
          return held < 0.55
        },
        2000,
        "its whileDrag on while it's held",
      )
      await mouse.up(add(from, 40, 0))
      await settle()
      return held
    }
    expect(await dragged(), "held at its whileDrag").toBeLessThan(0.55)
    expect(piece.getBoundingClientRect().left - home, "followed the pointer").toBeGreaterThan(35)
    await until(() => Number(getComputedStyle(piece).opacity) > 0.99, 2000, "its whileDrag off once let go")
    setOpen(false)
    flush()
    await until(() => !ward.mounted(), 2000, "hidden")
    setOpen(true)
    flush()
    await until(() => piece.style.display !== "none", 2000, "shown again")
    await settle()
    await dragged()
    expect(piece.getBoundingClientRect().left - home, "and dragged again").toBeGreaterThan(75)
    unmount()
  })

  it("SO11: a show ward's grip: a press on it drags the ward, a press elsewhere on the ward doesn't, and the grip takes its axis's touch-action", async () => {
    const shown = (): boolean => true
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      const card = createWard({ show: shown, drag: "x", dragElastic: 0, dragMomentum: false })
      ward = card
      const grip = createWard(createGrip(card))
      return (
        <div class="so-piece" data-piece {...card}>
          <button class="so-grip" data-grip {...grip} />
        </div>
      )
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{PIECE}</style>
        <Piece />
      </section>
    ))
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    const grip = host.querySelector<HTMLElement>("[data-grip]")!
    await ward.next("ready")
    await settle()
    expect(grip.style.touchAction, "the grip pans along nothing of its axis").toBe("pan-y")
    expect(piece.style.touchAction, "the ward none while its grip's in use").toBe("")
    const home = piece.getBoundingClientRect().left
    /** A press at `from`, taken 40 px right, and let go. */
    const pressedFrom = async (from: { readonly x: number; readonly y: number }): Promise<void> => {
      await mouse.move(from)
      await mouse.down(from)
      await glide(from, add(from, 40, 0), 6)
      await wait(100)
      await mouse.up(add(from, 40, 0))
      await settle()
    }
    await pressedFrom(add(centreOf(piece), 20, 20))
    expect(Math.abs(piece.getBoundingClientRect().left - home), "not by its body").toBeLessThan(1)
    await pressedFrom(centreOf(grip))
    expect(piece.getBoundingClientRect().left - home, "by its grip").toBeGreaterThan(35)
    unmount()
  })

  it("SO12: a show ward given a layout group puts the group's id before its layoutId", async () => {
    /** A twin of `id` at `left`, a `show` ward in `group` where it's given one; the one swapped in says so. */
    const Twin = (props: { readonly id: string; readonly left: number; readonly to?: boolean; readonly group?: HookLayoutGroup }): JSX.Element => {
      const shown = (): boolean => true
      const own = { show: shown, layoutId: untrack(() => props.id), style: { width: "100px", height: "40px" } }
      const card = UndefinedOr.match(
        untrack(() => props.group),
        { onUndefined: () => createWard(own), onDefined: (group) => createWard(group, own) },
      )
      return (
        <div style={{ position: "absolute", top: "0", left: `${untrack(() => props.left)}px` }}>
          <div data-to={String(untrack(() => props.to) === true)} {...card} />
        </div>
      )
    }
    /** `from` at left 20 swapped for `to` at 300 in one task: where `to` is drawn two frames on, from its container's left. */
    const swapped = async (from: () => JSX.Element, to: () => JSX.Element): Promise<number> => {
      const [swap, setSwap] = createSignal(false)
      const { host, unmount } = mount(() => (
        <div style={{ position: "relative", "margin-top": "40px", height: "40px" }}>
          <Show when={swap()} fallback={from()}>
            {to()}
          </Show>
        </div>
      ))
      const root = host.firstElementChild as HTMLElement
      await settle()
      setSwap(true)
      flush()
      await raf()
      await raf()
      const left = root.querySelector('[data-to="true"]')!.getBoundingClientRect().left - root.getBoundingClientRect().left
      unmount()
      return left
    }
    const Grouped = (): JSX.Element => <Twin id="u" left={20} group={createLayoutGroup("g")} />
    expect(await swapped(() => <Grouped />, () => <Twin id="g-u" left={300} to />), "paired with g-u: flying from its place").toBeLessThan(150)
    expect(await swapped(() => <Grouped />, () => <Twin id="u" left={300} to />), "not the plain u").toBeCloseTo(300, 0)
  })

  it("SO13: a show ward's onUpdate is told each step it draws, and its transformTemplate writes its transform from its first render", async () => {
    const shown = (): boolean => true
    let updates = 0
    let latestX: unknown
    const Piece = (): JSX.Element => {
      const piece = createWard(
        { show: shown, initial: { x: 0 }, animate: { x: 40 }, transition: { type: "tween", duration: 0.1, ease: "linear" } },
        {
          onUpdate: (latest) => {
            updates += 1
            latestX = latest["x"]
          },
          transformTemplate: (_values, generated) => `${generated} rotate(0deg)`,
        },
      )
      return <div class="so-piece" data-piece {...piece} />
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{PIECE}</style>
        <Piece />
      </section>
    ))
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    expect(piece.style.transform, "its template's, on its first render").toContain("rotate(0deg)")
    await until(() => latestX === 40, 2000, "`onUpdate` told of the landing")
    expect(updates, "told of each step").toBeGreaterThan(1)
    expect(piece.style.transform, "and its template's as it's drawn").toContain("rotate(0deg)")
    unmount()
  })

  it("SO14: a show ward with inherit false takes none of its leader's names, where one without it does", async () => {
    const [open, setOpen] = createSignal(false)
    const shown = (): boolean => true
    const VARIANTS = { variants: { open: { opacity: 1 }, closed: { opacity: 0.2 } }, transition: { type: "tween", duration: 0.05 } } as const
    const Parts = (): JSX.Element => {
      const panel = createWard({ show: shown, initial: false, animate: () => nameOf(open()) })
      const following = createWard({ follow: panel, show: shown }, VARIANTS)
      const own = createWard({ follow: panel, show: shown, inherit: false }, VARIANTS)
      return (
        <section>
          <div data-part="panel" {...panel} />
          <div data-part="following" {...following} />
          <div data-part="own" {...own} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Parts />)
    const drawn = (name: string): number => Number(getComputedStyle(at(host, name)).opacity)
    await until(() => Math.abs(drawn("following") - 0.2) < 0.01, 1000, "the one that inherits at its leader's closed")
    expect(drawn("own"), "the one that doesn't, not").toBeCloseTo(1, 2)
    setOpen(true)
    flush()
    await until(() => drawn("following") > 0.99, 1000, "the one that inherits open")
    setOpen(false)
    flush()
    await until(() => Math.abs(drawn("following") - 0.2) < 0.01, 1000, "and closed again")
    expect(drawn("own"), "the one that doesn't, as it was").toBeCloseTo(1, 2)
    unmount()
  })

  it("SO15: a lifted show ward has its whileDrag on while it's lifted", async () => {
    const [lifted, setLifted] = createSignal(false)
    const shown = (): boolean => true
    const Piece = (): JSX.Element => {
      const piece = createWard({ show: shown, lifted, whileDrag: { opacity: 0.5 }, transition: { type: "tween", duration: 0.05 } })
      return <div class="so-piece" data-piece {...piece} />
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{PIECE}</style>
        <Piece />
      </section>
    ))
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    const drawn = (): number => Number(getComputedStyle(piece).opacity)
    await settle()
    expect(drawn(), "not lifted").toBeCloseTo(1, 2)
    setLifted(true)
    flush()
    await until(() => drawn() < 0.51, 2000, "its whileDrag on while lifted")
    setLifted(false)
    flush()
    await until(() => drawn() > 0.99, 2000, "and off once let down")
    unmount()
  })

  it("SO16: a show ward's layout measures call its onBeforeLayoutMeasure, then its onLayoutMeasure with its box", async () => {
    const calls: Array<string> = []
    const [moved, setMoved] = createSignal(false)
    const shown = (): boolean => true
    const LEFT = { true: "200px", false: "0px" } as const
    const Card = (): JSX.Element => {
      const card = createWard({
        show: shown,
        layout: true,
        layoutDependency: moved,
        transition: { type: "tween", duration: 0.3, ease: "linear" },
        onBeforeLayoutMeasure: () => void calls.push("before"),
        onLayoutMeasure: (box) => void calls.push(`measured ${Math.round(box.x.max - box.x.min)}`),
        style: () => ({ position: "absolute", top: "50px", left: LEFT[String(moved()) as "true" | "false"], width: "30px", height: "20px" }),
      })
      return <div {...card} />
    }
    const { unmount } = mount(() => (
      <div style={{ position: "relative", width: "400px", height: "80px" }}>
        <Card />
      </div>
    ))
    await settle()
    calls.length = 0
    setMoved(true)
    flush()
    await until(() => calls.includes("measured 30"), 2000, "measured as it moved")
    expect(calls.indexOf("before"), "the first before the second").toBeLessThan(calls.indexOf("measured 30"))
    unmount()
  })

  it("SO17: a show ward with enter false starts at its animate with no entrance, leaves to its initial, and enters from it as it's shown again", async () => {
    const [open, setOpen] = createSignal(true)
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      ward = createWard({ show: open, enter: false, initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { type: "tween", duration: 0.3, ease: "linear" } })
      return <div class="so-piece" data-piece {...ward} />
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{PIECE}</style>
        <Piece />
      </section>
    ))
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    expect(opacityOf(piece), "at its animate from its first render").toBe(1)
    let entered = false
    for (let i = 0; i < 6; i++) {
      await raf()
      if (opacityOf(piece) < 0.99) entered = true
    }
    expect(entered, "with no entrance").toBe(false)
    setOpen(false)
    flush()
    await until(() => !ward.mounted(), 2000, "its exit landed")
    expect(near(piece, 0), "at its initial").toBe(true)
    setOpen(true)
    flush()
    await until(
      () => {
        const now = opacityOf(piece)
        if (now > 0.05 && now < 0.95) entered = true
        return now > 0.99
      },
      2000,
      "shown again",
    )
    expect(entered, "it entered from its initial").toBe(true)
    unmount()
  })

  it("SO17: a show ward with enter false whose element the page takes away and draws again enters it afresh, from its initial", async () => {
    const [open, setOpen] = createSignal(true)
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      ward = createWard({ show: open, enter: false, initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { type: "tween", duration: 0.3, ease: "linear" } })
      return (
        <Show when={ward.mounted()}>
          <div class="so-piece" data-piece {...ward} />
        </Show>
      )
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{PIECE}</style>
        <Piece />
      </section>
    ))
    expect(opacityOf(host.querySelector<HTMLElement>("[data-piece]")!), "at its animate from its first render").toBe(1)
    setOpen(false)
    flush()
    await until(() => host.querySelector("[data-piece]") === null, 2000, "taken away once its exit landed")
    setOpen(true)
    flush()
    const again = host.querySelector<HTMLElement>("[data-piece]")!
    const first = opacityOf(again)
    await until(() => opacityOf(again) > 0.99, 2000, "shown again")
    expect(first, "drawn again at its initial").toBeLessThan(0.05)
    unmount()
  })
})
