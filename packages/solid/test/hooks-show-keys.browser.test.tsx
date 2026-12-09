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
import type { JSX } from "@solidjs/web"
import type { WardicVariantTransition } from "@wardic/core/unstable/Config"
import { createSignal, flush, Show, untrack } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createConfigScope, createWard, type HookWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const SLOW: WardicVariantTransition = { type: "tween", duration: 10, ease: "linear" }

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
})
