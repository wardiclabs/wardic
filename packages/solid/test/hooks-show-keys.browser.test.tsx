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
// - SO53 (#1145): a `show` view closed before the `layout` Feature arrives leaves by its own exit: as the Feature
//   lands, the twin inside it starts no flight, its card stays home, and the twin stays where it was drawn.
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
// - SO18: a `show` ward with `layoutScroll`: a `show` ward inside it measured again after a scroll stays where it's
//   scrolled to. The page reads every other scroll as well, so this shows the key taken, not what it changes.
// - SO19: a `show` ward with `layout` and `layoutRoot` takes its new place at once: no flight of its own.
// - SO20: a `show` ward with `layoutAnchor: false` is measured against the page: on a slower transition than its
//   parent's, it falls behind it.
// - SO21: a `show` ward with `layoutCrossfade: false`, beside a live twin, flies from its twin's box at full
//   opacity, its twin hidden throughout.
// - SO22: a `show` ward with `appear: false` drawn in the browser enters from its `initial`, as one without it does:
//   the key is a server's.
// - SO23: a `show` ward with `propagate: { tap: false }` keeps a press on it from the `show` ward around it, whose
//   `whileTap` stays off; one without it lets the press reach that ward.
// - SO24: a `show` ward given a `key`, a `<Presence>`'s child back under that key while its leaver is mid-exit, takes
//   over from where the leaver was drawn: one node at once, then at its `animate`.
// - SO25: a `w.<tag>` element's ward, given a `show` among its runes, stays `wardWith`'s (#1124's Q10 (b)), where a
//   `createWard` with a `show` is core's ward's.
// - SO26: `createScroll`'s `target` takes a `show` ward, its progress the ward's element's way through, and follows it
//   to another element.
// - SO27: a sensor given a `show` ward reads its gestures on the element it's on: `createHover`, `createPress` and
//   `createFocus`.
// - SO28: `createDrag` given a `show` ward that drags reads its drag's samples as it's dragged.
//
// Function runes (Q4's step 3): the ward made first, each `createRune(fn)` called with it and filling its slot.
//
// - SO29: a ward whose function rune gives `enter: false` starts at its `animate`, with no entrance.
// - SO30: a ward whose function rune gives a `show` that's off as it's made starts off, with nothing to leave,
//   then enters and leaves by it, its leave told once.
// - SO31: the settings a function rune gives (`skipAnimations`, `reducedMotion`) land a move at once, and its own
//   `skipAnimations: false` beats a config scope's around it.
// - SO32: a ward whose function rune gives a `drag` is `draggable="false"` with its axis's `touch-action` from its
//   first render, follows the pointer with its `whileDrag` on, and its `ward.drag` hears its samples.
// - SO33: a ward whose function rune gives `tag: "circle"` starts with its attribute keys as attributes.
// - SO34: a ward whose function rune gives its Subject moves that element, its `props` set on it and put back.
// - SO35: a ward whose function rune gives it a `show`, inside a presence's leaving value, comes and goes by that
//   `show`: the value's leave doesn't take it.
// - SO36: a `createWard` made of function runes is core's ward's, with a `show` of its own or none.
// - SO37: a ward whose function rune gives its `exit`, inside a leaving row with no exit of its own, runs it, and
//   the row stays until it has landed.
// - SO38: a `show` ward leaves by the `custom` it started to leave with: one that changes as it leaves doesn't
//   turn it round, and it's read again once it's shown.
// - SO39: a list's row that pops is pinned where it was before the change that took it out, a taller row coming
//   in above it.
// - SO40 (Q13 (b)): a list's row never on the page whose item leaves leaves at once, as a ward with nothing to move:
//   gone from the list, its `exitStart` and then its `exitComplete` heard, its `next("exitComplete")` landed, and its
//   ward ended with its root before the list's owner ends. (`wardWith` kept it among the list's rows as leaving.)
// - SO41 (Q12 (a)): a list's row with a function rune among its runes is core's ward's: a row's function's, and a
//   `createReorder`'s row (`list.item`).
//
// Followers' own names (Q11 (c)): read as their variants' values before core reads them, as `wardWith` read them.
//
// - SO49 (a limit, the same on both engines; ADR-0078's *Limits*): a ward whose function rune gives it a `follow`
//   joins no leader: it takes none of its leader's names, where one whose written rune gives the same does.
//
// - SO42: a `show` ward that follows with an `exit` it names takes its leader's names, and leaves by its exit.
// - SO43: a `show` ward that follows with an `animate` it names starts at its leader's `initial` name, and goes to its
//   own.
// - SO44: a `show` ward that follows with a gesture it names takes its leader's names all the same.
// - SO45: a list's row that follows a ward is core's ward's, one with an `exit` it names among them.
// - SO50 (step 6): a `createWard` with no `show` of its own that follows a ward is core's ward's, one with an `exit` of
//   its own among them.
// - SO51: a ward with no `show` that follows a ward outside a presence's value, inside that value's element, leaves
//   with its leader: the value's leave doesn't take it to run its own exit.
// - SO52: a `show` ward that follows a presence's ward, inside its value's element, keeps what's inside it as the value
//   leaves: a ward with no `show` inside it isn't taken to run its own exit.
//
// Under a `<Presence>` (step 6): a ward with no `show` of its own made there is core's ward's, and hears its
// child's leave from the presence as `wardWith`'s did.
//
// - SO46: a `createWard` made under a `<Presence>` is core's ward's, with no `show` of its own, and with a function
//   rune among its runes.
// - SO47: a ward under a `<Presence>` whose function rune gives it a `show` leaves by that `show` alone: its `next`
//   and its `on` of its exits, taken in the rune's body, hear the leave its `show` starts, its child still there.
// - SO48: a ward whose function rune gives it a `layoutId`, inside a `show` view, is a twin of its own: handed home
//   as the view starts to leave, flying home while the view is still on the page, as SO9's written one is.
import type { JSX } from "@solidjs/web"
import type { WardicVariantTransition } from "@wardic/core/unstable/Config"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createSignal, flush, For, Show, untrack } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import type * as Drag from "@wardic/core/Drag"
import { DomLive } from "@wardic/dom"
import { createDrag, createFocus, createHover, createPress, createScroll, domAnimation } from "@wardic/solid"
import { createConfigScope, createGrip, createLayoutGroup, createPresence, createReorder, createRune, createWard, createWards, type HookLayoutGroup, type HookWard, makeWard, Presence } from "../src/hooks/index.ts"
import { isCoreHookWard } from "../src/hooks/core-ward.ts"
import { w } from "../src/w.tsx"
import "./browser-commands.ts"
import { leftIn, opacityOf, raf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { heldLayout, readThroughLateLayout, twinFliesOut } from "./held-layout.ts"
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

/** Where `el` is drawn, from the page's left and top. */
const leftOf = (el: Element): number => el.getBoundingClientRect().left
const topOf = (el: Element): number => el.getBoundingClientRect().top


/**
 * Until a `show` view's two big twins (SO9's and SO48's) have each been seen flying out from its card, then settled
 * at their own places, 260 and 420 px into `host`. Stillness alone would pass before the open's flights began, as
 * where the `layout` Feature loads late, and the test would close the view before them (#1143).
 */
const untilFlownOut = async (host: HTMLElement): Promise<void> => {
  let plainAway = false
  let ownAway = false
  let last = Number.NaN
  await until(
    () => {
      const plain = leftIn(host, at(host, "plain-big"))
      const own = leftIn(host, at(host, "own-big"))
      // Short of its own place: on its way out from its card.
      if (plain < 250) plainAway = true
      if (own < 410) ownAway = true
      const now = plain + own
      const settled = plainAway && ownAway && Math.abs(now - last) < 0.5 && own > 400
      last = now
      return settled
    },
    4000,
    "both twins flown out from their cards to their own places",
  )
}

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

  it("SO49: a ward whose function rune gives it a follow joins no leader, where one whose written rune gives it does", async () => {
    const [open, setOpen] = createSignal(false)
    const VARIANTS = { variants: { closed: { opacity: 0.2 }, open: { opacity: 1 } }, transition: { type: "tween", duration: 0.05 } } as const
    const Parts = (): JSX.Element => {
      const leader = createWard({ initial: "closed", animate: () => nameOf(open()) })
      const written = createWard({ follow: leader }, VARIANTS)
      const fromRune = createWard(
        createRune(() => ({ follow: leader })),
        { initial: { opacity: 0.5 } },
        VARIANTS,
      )
      return (
        <section>
          <div data-part="leader" {...leader} />
          <div data-part="written" {...written} />
          <div data-part="rune" {...fromRune} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Parts />)
    await until(() => near(at(host, "written"), 0.2), 2000, "the written follower at its leader's closed")
    setOpen(true)
    flush()
    await until(() => near(at(host, "written"), 1), 2000, "the written follower at its leader's open")
    await wait(150)
    expect(opacityOf(at(host, "rune")), "the function rune's follower at its own initial still").toBeCloseTo(0.5, 2)
    unmount()
  })

  it("SO42: a show ward that follows with an exit it names takes its leader's names, and leaves by its exit", async () => {
    const [open, setOpen] = createSignal(false)
    const [shown, setShown] = createSignal(true)
    let chevron!: HookWard
    const Parts = (): JSX.Element => {
      const panel = createWard({ show: () => true, initial: false, animate: () => nameOf(open()) })
      chevron = createWard({ follow: panel, show: shown, variants: { open: { opacity: 1 }, closed: { opacity: 0.2 }, gone: { opacity: 0 } }, exit: "gone", transition: { type: "tween", duration: 0.3, ease: "linear" } })
      return (
        <section>
          <div data-part="panel" {...panel} />
          <div data-part="chevron" {...chevron} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Parts />)
    const part = at(host, "chevron")
    await until(() => near(part, 0.2), 1000, "at its leader's first name, closed")
    setOpen(true)
    flush()
    await until(() => opacityOf(part) > 0.99, 2000, "following its leader open")
    setShown(false)
    flush()
    let faded = false
    await until(
      () => {
        if (opacityOf(part) > 0.05 && opacityOf(part) < 0.95) faded = true
        return !untrack(() => chevron.mounted())
      },
      2000,
      "gone by its exit",
    )
    expect(faded, "fading to its exit's values on the way").toBe(true)
    unmount()
  })

  it("SO43: a show ward that follows with an animate it names starts at its leader's initial name, and goes to its own", async () => {
    const Parts = (): JSX.Element => {
      const panel = createWard({ show: () => true, initial: "closed", animate: "open" })
      const badge = createWard({
        follow: panel,
        show: () => true,
        variants: { closed: { opacity: 0 }, open: { opacity: 1 }, lit: { opacity: 0.6 } },
        animate: "lit",
        transition: { type: "tween", duration: 0.3, ease: "linear" },
      })
      return (
        <section>
          <div data-part="panel" {...panel} />
          <div data-part="badge" {...badge} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Parts />)
    const badge = at(host, "badge")
    expect(opacityOf(badge), "at its leader's initial name, closed, from its first render").toBeLessThan(0.05)
    await until(() => near(badge, 0.6), 2000, "at its own name, lit")
    unmount()
  })

  it("SO44: a show ward that follows with a gesture it names takes its leader's names all the same", async () => {
    const [open, setOpen] = createSignal(false)
    const Parts = (): JSX.Element => {
      const panel = createWard({ show: () => true, initial: false, animate: () => nameOf(open()) })
      const tab = createWard({ follow: panel, show: () => true, variants: { open: { opacity: 1 }, closed: { opacity: 0.3 }, pressed: { scale: 0.9 } }, whileTap: "pressed" })
      return (
        <section>
          <div data-part="panel" {...panel} />
          <div data-part="tab" {...tab} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Parts />)
    const tab = at(host, "tab")
    await until(() => near(tab, 0.3), 1000, "at its leader's first name, closed")
    setOpen(true)
    flush()
    await until(() => opacityOf(tab) > 0.99, 2000, "following its leader open")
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
    const left = (el: Element): number => leftIn(host, el)
    const plainHome = left(at(host, "plain-home"))
    const ownHome = left(at(host, "own-home"))
    setOpen(true)
    flush()
    await until(() => at(host, "view") !== null, 2000, "the view on the page")
    // Each twin flies out from its card's place to its own, and settles there.
    await untilFlownOut(host)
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

  it("SO53: a show view closed before the layout Feature arrives leaves by its own exit: as it lands, the card stays home and the twin where it was drawn", async () => {
    // `layout` held back until the view is leaving.
    const { load, arrive } = heldLayout()
    const late = makeWard({ env: DomLive, features: [domAnimation, load] })
    const [open, setOpen] = createSignal(false)
    const View = (): JSX.Element => {
      const frame = late.createWard({ show: open, initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.3 } })
      const card = late.createWard({ layoutId: "so-late" })
      /** The view's twin: made each time it's shown, as a view's insides are. */
      const Insides = (): JSX.Element => {
        const big = late.createWard({ layoutId: "so-late" })
        return <div class="so-big" data-part="big" {...big} />
      }
      return (
        <section style={{ position: "relative", width: "600px", height: "400px" }}>
          <style>{".so-home{position:absolute;left:20px;top:300px;width:60px;height:60px}.so-big{position:absolute;left:260px;top:20px;width:120px;height:120px}"}</style>
          <div class="so-home" data-part="home" {...card} />
          <Show when={frame.mounted()}>
            <div data-part="view" {...frame}>
              <Insides />
            </div>
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <View />)
    const home = at(host, "home")
    const homeAt = leftIn(host, home)
    setOpen(true)
    flush()
    await until(() => at(host, "view") !== null, 2000, "the view on the page")
    const view = at(host, "view")
    const big = at(host, "big")
    await raf()
    await raf()
    const bigAt = leftIn(host, big)
    let cardOut = 0
    let bigOut = 0
    let bigLeastOpacity = 1
    // Closed, and the Feature let in as the view fades.
    await readThroughLateLayout(
      () => setOpen(false),
      arrive,
      () => !view.isConnected,
      () => {
        cardOut = Math.max(cardOut, Math.abs(leftIn(host, home) - homeAt))
        if (!big.isConnected) return
        bigOut = Math.max(bigOut, Math.abs(leftIn(host, big) - bigAt))
        bigLeastOpacity = Math.min(bigLeastOpacity, Number(getComputedStyle(big).opacity))
      },
    )
    expect(cardOut, "the card at home on every frame, as the Feature landed and after the view went").toBeLessThan(1)
    expect(bigOut, "the twin where it was drawn while the view faded").toBeLessThan(1)
    expect(bigLeastOpacity, "its own opacity untouched: the view's fade is what hides it").toBeGreaterThan(0.99)
    const flew = await twinFliesOut(
      () => setOpen(true),
      () => {
        const again = host.querySelector('[data-part="big"]')
        if (again === null) return undefined
        return leftIn(host, again)
      },
      260,
    )
    expect(flew, "the layout on the page by then: the view opened again, its twin flies out from the card").toBe(true)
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

  it("SO18: a show ward with layoutScroll: a show ward inside it measured again after a scroll stays where it's scrolled to", async () => {
    const [dep, setDep] = createSignal(0)
    const shown = (): boolean => true
    const Scroller = (): JSX.Element => {
      const scroller = createWard({ show: shown, layoutScroll: true })
      const item = createWard({ show: shown, layout: true, layoutDependency: dep })
      return (
        <div data-part="scroller" {...scroller.with({ style: { position: "absolute", top: "0", left: "0", width: "120px", height: "80px", overflow: "auto" } })}>
          <div style={{ position: "relative", height: "400px" }}>
            <div data-part="item" {...item.with({ style: { position: "absolute", top: "150px", left: "10px", width: "50px", height: "30px" } })} />
          </div>
        </div>
      )
    }
    const { host, unmount } = mount(() => <Scroller />)
    const scroller = at(host, "scroller")
    const item = at(host, "item")
    await settle()
    const before = topOf(item)
    scroller.scrollTop = 50
    await raf()
    const scrolled = topOf(item)
    expect(before - scrolled, "scrolled").toBeCloseTo(50, 0)
    setDep(1)
    flush()
    let jumpedBack = false
    for (let i = 0; i < 12; i++) {
      await raf()
      if (Math.abs(topOf(item) - before) < 10) jumpedBack = true
    }
    expect(jumpedBack, "no flight back to where it was before the scroll").toBe(false)
    expect(Math.abs(topOf(item) - scrolled), "where it's scrolled to").toBeLessThan(2)
    unmount()
  })

  it("SO19: a show ward with layout and layoutRoot takes its new place at once: no flight of its own", async () => {
    const [moved, setMoved] = createSignal(false)
    const shown = (): boolean => true
    const Root = (): JSX.Element => {
      const root = createWard({ show: shown, layout: true, layoutRoot: true, layoutDependency: moved })
      return (
        <div style={{ position: "relative", width: "600px", height: "200px" }}>
          <div data-part="root" class={{ "so-root": true, "so-moved": moved() }} {...root} />
        </div>
      )
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{".so-root{position:absolute;top:0;left:0;width:100px;height:100px}.so-root.so-moved{left:200px}"}</style>
        <Root />
      </section>
    ))
    const root = at(host, "root")
    await settle()
    const base = leftOf(root)
    setMoved(true)
    flush()
    let flew = false
    for (let i = 0; i < 12; i++) {
      await raf()
      if (Math.abs(leftOf(root) - base) < 190) flew = true
    }
    expect(flew, "no flight from where it was").toBe(false)
    expect(Math.abs(leftOf(root) - base - 200), "at its new place").toBeLessThan(2)
    unmount()
  })

  it("SO20: a show ward with layoutAnchor false is measured against the page: on a slower transition than its parent's, it falls behind it", async () => {
    const [moved, setMoved] = createSignal(false)
    const shown = (): boolean => true
    const Pair = (): JSX.Element => {
      const parent = createWard({ show: shown, layout: true, layoutDependency: moved, transition: { type: "tween", duration: 0.15 } })
      const kid = createWard({ show: shown, layout: true, layoutAnchor: false, transition: { type: "spring", stiffness: 20, damping: 10 } })
      return (
        <div style={{ position: "relative", width: "600px", height: "200px" }}>
          <div data-part="parent" class={{ "so-root": true, "so-moved": moved() }} {...parent}>
            <div data-part="kid" {...kid.with({ style: { position: "absolute", top: "10px", left: "10px", width: "20px", height: "20px" } })} />
          </div>
        </div>
      )
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{".so-root{position:absolute;top:0;left:0;width:100px;height:100px}.so-root.so-moved{left:200px}"}</style>
        <Pair />
      </section>
    ))
    const parent = at(host, "parent")
    const kid = at(host, "kid")
    await settle()
    setMoved(true)
    flush()
    const offsets: Array<number> = []
    for (let i = 0; i < 20; i++) {
      await raf()
      offsets.push(leftOf(kid) - leftOf(parent))
    }
    expect(Math.max(...offsets.map((o) => Math.abs(o - 10))), "off its parent's offset mid-flight, px").toBeGreaterThan(20)
    unmount()
  })

  it("SO21: a show ward with layoutCrossfade false, beside a live twin, flies from its twin's box at full opacity, its twin hidden throughout", async () => {
    const [open, setOpen] = createSignal(false)
    const shown = (): boolean => true
    const FLY = { type: "tween", duration: 0.5 } as const
    const Twins = (): JSX.Element => {
      const a = createWard({ show: shown, layoutId: "so-lc", transition: FLY })
      /** The other twin: made as it's drawn, as a view's insides are. */
      const B = (): JSX.Element => {
        const b = createWard({ show: shown, layoutId: "so-lc", layoutCrossfade: false, transition: FLY })
        return <div data-part="b" class="so-ind so-b" {...b} />
      }
      return (
        <div data-part="root" style={{ position: "relative" }}>
          <div data-part="a" class="so-ind so-a" {...a} />
          <Show when={open()}>
            <B />
          </Show>
        </div>
      )
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{".so-ind{position:absolute;top:0;width:100px;height:40px}.so-a{left:20px}.so-b{left:300px}"}</style>
        <Twins />
      </section>
    ))
    const base = leftOf(at(host, "root"))
    const a = at(host, "a")
    await settle()
    setOpen(true)
    flush()
    await raf()
    const b = at(host, "b")
    expect(leftOf(b) - base, "from its twin's box").toBeLessThan(200)
    /** An element's own opacity: 1 where it has none. */
    const op = (el: HTMLElement): number => Number(el.style.opacity || "1")
    const seen: Array<{ readonly a: number; readonly b: number; readonly left: number }> = []
    await until(
      () => {
        seen.push({ a: op(a), b: op(b), left: leftOf(b) - base })
        return Math.abs(leftOf(b) - base - 300) < 1
      },
      3000,
      "it landed",
    )
    expect(seen.some((f) => f.left > 60 && f.left < 260), "it flew").toBe(true)
    expect(Math.min(...seen.map((f) => f.b)), "at full opacity throughout").toBeGreaterThan(0.99)
    expect(Math.max(...seen.map((f) => f.a)), "its twin hidden throughout").toBeLessThan(0.01)
    unmount()
  })

  it("SO22: a show ward with appear false drawn in the browser enters from its initial, as one without it does", async () => {
    const shown = (): boolean => true
    const FADE = { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { type: "tween", duration: 0.3, ease: "linear" } } as const
    const Pair = (): JSX.Element => {
      const quiet = createWard({ show: shown, appear: false }, FADE)
      const plain = createWard({ show: shown }, FADE)
      return (
        <section>
          <div data-part="quiet" {...quiet} />
          <div data-part="plain" {...plain} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Pair />)
    const quiet = at(host, "quiet")
    const plain = at(host, "plain")
    expect([opacityOf(quiet), opacityOf(plain)], "each at its initial on its first render").toEqual([0, 0])
    let between = false
    await until(
      () => {
        const now = opacityOf(quiet)
        if (now > 0.05 && now < 0.95) between = true
        return now > 0.99 && opacityOf(plain) > 0.99
      },
      2000,
      "both entered",
    )
    expect(between, "it entered").toBe(true)
    unmount()
  })

  it("SO23: a show ward with propagate tap false keeps a press on it from the show ward around it; one without lets it reach that ward", async () => {
    const shown = (): boolean => true
    const PRESS = { whileTap: { opacity: 0.5 }, transition: { type: "tween", duration: 0.05 } } as const
    /** The outer ward's opacity while a press on the inner one is held, with the inner one's `propagate`. */
    const heldWith = async (propagate: { readonly tap: boolean } | undefined): Promise<number> => {
      const Pair = (): JSX.Element => {
        const outer = createWard({ show: shown }, PRESS)
        const inner = createWard({ show: shown, ...UndefinedOr.match(propagate, { onUndefined: () => ({}), onDefined: (given) => ({ propagate: given }) }) }, PRESS)
        return (
          <div data-part="outer" {...outer.with({ style: { position: "absolute", top: "200px", left: "100px", width: "260px", height: "180px", padding: "40px", "box-sizing": "border-box", background: "#ccc" } })}>
            <div data-part="inner" {...inner.with({ style: { width: "80px", height: "60px", background: "teal" } })} />
          </div>
        )
      }
      const { host, unmount } = mount(() => <Pair />)
      await settle()
      const from = centreOf(at(host, "inner"))
      await mouse.move(from)
      await mouse.down(from)
      await wait(150)
      const seen = Number(getComputedStyle(at(host, "outer")).opacity)
      const inner = Number(getComputedStyle(at(host, "inner")).opacity)
      await mouse.up(from)
      await wait(80)
      unmount()
      expect(inner, "the inner ward's whileTap on").toBeLessThan(0.6)
      return seen
    }
    expect(await heldWith(undefined), "the press reaches the outer ward").toBeLessThan(0.6)
    expect(await heldWith({ tap: false }), "kept from it").toBe(1)
  })

  it("SO24: a show ward given a key, a Presence's child back under that key mid-exit, takes over from where the leaver was drawn", async () => {
    const [items, setItems] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const shown = (): boolean => true
    const FADE = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4 } } as const
    /** A child that leaves by its exit, which its presence runs. */
    const Leaver = (props: { readonly id: string }): JSX.Element => {
      const ward = createWard({ key: untrack(() => props.id) }, FADE)
      return <li data-item={props.id} {...ward} />
    }
    /** A child with a `show` of its own: one back under its key. */
    const Back = (props: { readonly id: string }): JSX.Element => {
      const ward = createWard({ key: untrack(() => props.id), show: shown }, FADE)
      return <li data-item={props.id} {...ward} />
    }
    // The first two made leave; one made after comes back.
    let made = 0
    const Item = (props: { readonly id: string }): JSX.Element => {
      made += 1
      const back = made > 2
      return (
        <Show when={back} fallback={<Leaver id={props.id} />}>
          <Back id={props.id} />
        </Show>
      )
    }
    const { host, unmount } = mount(() => (
      <ul>
        <Presence>
          <For each={items()}>{(id) => <Item id={id} />}</For>
        </Presence>
      </ul>
    ))
    const all = (id: string): Array<HTMLElement> => Array.from(host.querySelectorAll<HTMLElement>(`[data-item="${id}"]`))
    await until(() => all("b").length === 1 && opacityOf(all("b")[0]!) >= 0.99, 2000, "b in")
    const b = all("b")[0]!
    setItems(["a"])
    flush()
    await until(() => opacityOf(b) > 0.3 && opacityOf(b) < 0.7, 2000, "b mid-exit")
    const was = opacityOf(b)
    setItems(["a", "b"])
    flush()
    await new Promise<void>((resolve) => queueMicrotask(resolve))
    expect(b.isConnected, "the leaver went at once").toBe(false)
    expect(all("b").length, "one node").toBe(1)
    const again = all("b")[0]!
    expect(opacityOf(again), "drawn where the leaver was").toBeCloseTo(was, 1)
    await until(() => opacityOf(again) >= 0.99, 2000, "at its animate")
    unmount()
  })

  it("SO25: a `w.<tag>` element's ward with a `show` stays `wardWith`'s, where a `createWard` with one is core's ward's", async () => {
    let element: unknown
    let hook!: HookWard
    const Element = w.div as unknown as (props: Readonly<Record<string, unknown>>) => JSX.Element
    const { unmount } = mount(() => {
      hook = createWard({ show: () => true, animate: { opacity: 1 } })
      return (
        <section>
          <Element runes={[{ show: () => true }]} animate={{ opacity: 1 }} wardRef={(ward: unknown) => (element = ward)} />
          <div {...hook} />
        </section>
      )
    })
    await settle()
    expect(Predicate.isNotUndefined(element), "the element handed its ward").toBe(true)
    expect(isCoreHookWard(element), "the element's: wardWith's").toBe(false)
    expect(isCoreHookWard(hook), "the hook's: core's").toBe(true)
    unmount()
  })

  it("SO26: createScroll's target takes a `show` ward, and follows it to another element", async () => {
    const [first, setFirst] = createSignal(true)
    let progress!: Accessor<number>
    let box!: HTMLDivElement
    const { unmount } = mount(() => {
      const card = createWard({ show: () => true })
      const { scrollYProgress } = createScroll({ container: () => box, target: card, offset: ["start end", "end start"] })
      progress = scrollYProgress
      return (
        <div ref={box} style={{ height: "200px", overflow: "auto" }}>
          <div style={{ height: "300px" }} />
          <Show when={first()}>
            <p {...card}>first</p>
          </Show>
          <div style={{ height: "600px" }} />
          <Show when={!first()}>
            <p {...card}>second</p>
          </Show>
          <div style={{ height: "300px" }} />
        </div>
      )
    })
    // Scrolls `el`'s middle to the container's: halfway between entering at its foot and leaving at its head.
    const centre = async (el: Element): Promise<void> => {
      const at = el.getBoundingClientRect()
      const frame = box.getBoundingClientRect()
      box.scrollTop += at.top + at.height / 2 - (frame.top + frame.height / 2)
      await wait(150)
    }
    await wait(100)
    await centre(box.querySelector("p")!)
    expect(progress(), "the first element, halfway through").toBeCloseTo(0.5, 1)
    setFirst(false)
    flush()
    await wait(150)
    expect(progress(), "the second, still below the container").toBe(0)
    await centre(box.querySelector("p")!)
    expect(progress(), "the second, halfway through").toBeCloseTo(0.5, 1)
    unmount()
  })

  it("SO27: a sensor given a `show` ward reads its gestures on its element: createHover, createPress and createFocus", async () => {
    let hovered!: Accessor<boolean>
    let pressed!: Accessor<boolean>
    let focused!: Accessor<boolean>
    // Its gestures' Features given, as a sensor brings none of a ward's own.
    const sensed = makeWard({ features: [domAnimation] })
    const Piece = (): JSX.Element => {
      const ward = sensed.createWard({ show: () => true })
      hovered = createHover(ward)
      pressed = createPress(ward)
      focused = createFocus(ward)
      return <button class="so-piece" data-piece {...ward} />
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{PIECE}</style>
        <Piece />
      </section>
    ))
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    await settle()
    expect([hovered(), pressed(), focused()], "none at rest").toEqual([false, false, false])
    const at = centreOf(piece)
    await mouse.move(at)
    await until(hovered, 2000, "hovered")
    await mouse.down(at)
    await until(pressed, 2000, "pressed")
    await mouse.up(at)
    await until(() => !pressed(), 2000, "let go")
    await mouse.move(add(at, 200, 200))
    await until(() => !hovered(), 2000, "left")
    piece.focus({ focusVisible: true } as FocusOptions)
    await until(focused, 2000, "focused")
    piece.blur()
    await until(() => !focused(), 2000, "blurred")
    unmount()
  })

  it("SO28: createDrag given a `show` ward that drags reads its drag's samples", async () => {
    let sample!: Accessor<Drag.Sample | null>
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      ward = createWard({ show: () => true, drag: "x", dragElastic: 0, dragMomentum: false })
      // A hooks ward is one of createDrag's targets at runtime; its overloads name the 2.x ward's type.
      sample = (createDrag as unknown as (target: HookWard) => Accessor<Drag.Sample | null>)(ward)
      return <div class="so-piece" data-piece {...ward} />
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{PIECE}</style>
        <Piece />
      </section>
    ))
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    await ward.next("ready")
    expect(sample(), "none before a drag").toBeNull()
    const from = centreOf(piece)
    await mouse.move(from)
    await mouse.down(from)
    await glide(from, add(from, 40, 0), 6)
    await until(
      () => {
        const now = sample()
        return now !== null && now.offset.x >= 30
      },
      2000,
      "its drag's offset read",
    )
    await mouse.up(add(from, 40, 0))
    await settle()
    unmount()
  })
})

describe("a ward with a show of its own, as it leaves", () => {
  it("SO38: a show ward leaves by the custom it started to leave with: one that changes as it leaves doesn't turn it round", async () => {
    allowDiagnostic("WASTED_RECOMPUTE", "it leaves, its custom changes as it leaves, and it's shown and leaves again in about a second: each tells the ward, and a memo core makes through the binding re-runs to the same value (#1156)")
    const [shown, setShown] = createSignal(true)
    const [way, setWay] = createSignal(1)
    let made: HookWard | undefined
    const { host, unmount } = mount(() => {
      const piece = createWard({
        show: shown,
        variants: { on: { x: 0, opacity: 1 }, off: (direction: number) => ({ x: direction * -80, opacity: 0 }) },
        initial: "off",
        animate: "on",
        exit: "off",
        custom: way,
        transition: { type: "tween", duration: 0.4, ease: "linear" },
      })
      made = piece
      return <div data-part="piece" {...piece} />
    })
    const piece = at(host, "piece")
    await until(() => near(piece, 1), 2000, "the piece in")
    // It leaves to the left, by the `custom` it had as it started to.
    setShown(false)
    flush()
    await until(() => xOf(piece) < -15, 2000, "on its way out to the left")
    setWay(-1)
    flush()
    let furthestRight = xOf(piece)
    await until(
      () => {
        if (untrack(() => made!.mounted())) furthestRight = Math.max(furthestRight, xOf(piece))
        return !untrack(() => made!.mounted())
      },
      3000,
      "the piece gone",
    )
    expect(furthestRight, "never back toward the right").toBeLessThan(-14)
    // Shown again, it reads its `custom` as it is: its next leave goes to the right.
    setShown(true)
    flush()
    await until(() => near(piece, 1), 2000, "the piece back")
    setShown(false)
    flush()
    await until(() => xOf(piece) > 15, 2000, "on its way out to the right")
    unmount()
  })
})

describe("a ward under a <Presence>", () => {
  it("SO51: a ward that follows a ward outside a presence's value, inside that value's element, isn't taken by the value's leave", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const SLOW_FADE = { type: "tween", duration: 0.4, ease: "linear" } as const
    const Page = (): JSX.Element => {
      const leader = createWard({ initial: "on", animate: "on", variants: { on: { opacity: 1 } } })
      const panel = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: SLOW_FADE })
      const shown = createPresence(panel, tab)
      const badge = createWard({ follow: leader, exit: { opacity: 0 }, transition: SLOW_FADE })
      return (
        <section {...leader}>
          <Show when={shown()}>
            <div data-part="panel" {...panel}>
              <span data-part="badge" {...badge}>
                !
              </span>
            </div>
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Page />)
    await until(() => at(host, "panel") !== null && near(at(host, "panel"), 1), 2000, "the panel in")
    const panel = at(host, "panel")
    const badge = at(host, "badge")
    setTab(undefined)
    flush()
    let lowest = 1
    await until(
      () => {
        if (panel.isConnected) lowest = Math.min(lowest, Number(getComputedStyle(badge).opacity))
        return !panel.isConnected
      },
      3000,
      "the panel gone",
    )
    expect(lowest, "the badge never faded by its own exit as the value left").toBeGreaterThan(0.99)
    unmount()
  })

  it("SO52: a show ward that follows a presence's ward, inside its value's element, keeps what's inside it as the value leaves", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const SLOW_FADE = { type: "tween", duration: 0.4, ease: "linear" } as const
    const shown = (): boolean => true
    const Page = (): JSX.Element => {
      const panel = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: SLOW_FADE })
      const value = createPresence(panel, tab)
      const follower = createWard({ follow: panel, show: shown })
      const inner = createWard({ exit: { opacity: 0 }, transition: SLOW_FADE })
      return (
        <section>
          <Show when={value()}>
            <div data-part="panel" {...panel}>
              <div data-part="follower" {...follower}>
                <span data-part="inner" {...inner}>
                  !
                </span>
              </div>
            </div>
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Page />)
    await until(() => at(host, "panel") !== null && near(at(host, "panel"), 1), 2000, "the panel in")
    const panel = at(host, "panel")
    const inner = at(host, "inner")
    setTab(undefined)
    flush()
    let lowest = 1
    await until(
      () => {
        if (panel.isConnected) lowest = Math.min(lowest, Number(getComputedStyle(inner).opacity))
        return !panel.isConnected
      },
      3000,
      "the panel gone",
    )
    expect(lowest, "the ward inside the show follower never ran its own exit").toBeGreaterThan(0.99)
    unmount()
  })

  it("SO47: a ward under a <Presence> whose function rune gives it a show leaves by that show alone, its next and on taken in the rune's body hearing it", async () => {
    const [open, setOpen] = createSignal(true)
    const heard: Array<string> = []
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      ward = createWard(
        { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.2, ease: "linear" } },
        createRune((own) => {
          own.on("exitStart", () => void heard.push("on: exitStart"))
          own.next("exitComplete").then(
            () => void heard.push("next: exitComplete"),
            () => void heard.push("next: ended"),
          )
          return { show: open }
        }),
      )
      return <div class="so-piece" data-piece {...ward} />
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{PIECE}</style>
        <Presence>
          <Piece />
        </Presence>
      </section>
    ))
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    await until(() => opacityOf(piece) > 0.99, 2000, "shown")
    setOpen(false)
    flush()
    await until(() => heard.includes("next: exitComplete"), 2000, "its exit landed")
    expect(heard, "its own leave, told once").toEqual(["on: exitStart", "next: exitComplete"])
    expect(piece.isConnected, "its child still there").toBe(true)
    expect([ward.shown(), ward.mounted()], "hidden by its show").toEqual([false, false])
    unmount()
  })
})

describe("a list's rows", () => {
  it("SO39: a list's row that pops is pinned where it was before the change that took it out, a taller row coming in above it", async () => {
    const [items, setItems] = createSignal<ReadonlyArray<string>>(["x", "a"])
    const HEIGHT: Readonly<Record<string, number>> = { x: 20, a: 30, c: 60 }
    const { host, unmount } = mount(() => {
      const rows = createWards(items, { exit: { opacity: 0 }, transition: { type: "tween", duration: 0.6, ease: "linear" }, pop: true })
      return (
        <section data-part="list" style={{ position: "relative" }}>
          <For each={rows()}>
            {(row) => (
              <div data-part={row.item} {...row}>
                <div style={{ height: `${HEIGHT[row.item]}px` }} />
              </div>
            )}
          </For>
        </section>
      )
    })
    await raf()
    await raf()
    const list = at(host, "list")
    const a = at(host, "a")
    const topIn = (el: HTMLElement): number => topOf(el) - topOf(list)
    expect(topIn(a), "a below x").toBeCloseTo(20, 0)
    // x stays, c comes in first, and a leaves: c, a and x, a popped where it was.
    setItems(["c", "x"])
    flush()
    await raf()
    expect(a.isConnected, "a leaving").toBe(true)
    expect(getComputedStyle(a).position, "a out of the flow").toBe("absolute")
    expect(Math.abs(topIn(a) - 20), "a where it was, not below c").toBeLessThan(2)
    unmount()
  })

  // Core's ward's alone (#1124's Q13 (b)): `wardWith` kept the row among the list's as leaving.
  it("SO40: a list's row never on the page whose item leaves leaves at once: its exits heard in order, its next landed, its ward ended before the list's owner", async () => {
    const [items, setItems] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const heard: Array<string> = []
    let rows!: Accessor<ReadonlyArray<HookWard & { readonly item: string }>>
    const { unmount } = mount(() => {
      rows = createWards(items, { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })
      // Its rows made, and none spread on an element.
      return <p>{rows().length}</p>
    })
    await raf()
    const a = untrack(rows)[0]!
    a.on("exitStart", () => void heard.push("exitStart"))
    a.on("exitComplete", () => void heard.push("exitComplete"))
    a.next("exitComplete").then(
      () => void heard.push("next: landed"),
      () => void heard.push("next: ended"),
    )
    setItems(["b"])
    flush()
    for (let i = 0; i < 3; i++) await raf()
    expect(
      untrack(rows).map((row) => row.item),
      "a gone from the list, b still its",
    ).toEqual(["b"])
    expect(heard, "its leave begun and landed at once, in order").toEqual(["exitStart", "exitComplete", "next: landed"])
    // Its ward ended with its root, the list's owner still there: a wait asked of it now is refused at once.
    let after = "pending"
    a.next("exitStart").then(
      () => {
        after = "landed"
      },
      () => {
        after = "ended"
      },
    )
    await raf()
    expect(after, "its ward ended before the list's owner").toBe("ended")
    unmount()
  })
})

describe("a ward made of function runes, and the keys they give it", () => {
  it("SO29: a ward whose function rune gives enter false starts at its animate, with no entrance", async () => {
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      ward = createWard(
        { show: () => true, initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { type: "tween", duration: 0.3, ease: "linear" } },
        createRune(() => ({ enter: false })),
      )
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
    unmount()
  })

  it("SO30: a ward whose function rune gives a show that's off as it's made starts off with nothing to leave, and enters and leaves by it", async () => {
    const [open, setOpen] = createSignal(false)
    const heard: Array<string> = []
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      ward = createWard(
        { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.3, ease: "linear" } },
        createRune((own) => {
          own.on("exitStart", () => void heard.push("exitStart"))
          return { show: open }
        }),
      )
      return <div class="so-piece" data-piece {...ward} />
    }
    const { host, unmount } = mount(() => (
      <section>
        <style>{PIECE}</style>
        <Piece />
      </section>
    ))
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    for (let i = 0; i < 4; i++) await raf()
    expect([ward.shown(), ward.mounted()], "off from its make").toEqual([false, false])
    expect(heard, "nothing left").toEqual([])
    setOpen(true)
    flush()
    let entered = false
    await until(
      () => {
        const now = opacityOf(piece)
        if (now > 0.05 && now < 0.95) entered = true
        return now > 0.99
      },
      2000,
      "shown",
    )
    expect(entered, "it entered from its initial").toBe(true)
    setOpen(false)
    flush()
    await until(() => !ward.mounted(), 2000, "its exit landed")
    expect(heard, "its leave told once").toEqual(["exitStart"])
    unmount()
  })

  it("SO31: a ward's settings a function rune gives land a move at once over its slow tween, and its own skipAnimations false beats a scope's", async () => {
    const skipping = createConfigScope({ skipAnimations: true })
    expect(await movedBy((to, shown) => createWard(createRune(() => ({ skipAnimations: true })), { show: shown, animate: () => ({ x: to() }), transition: SLOW })), "skipped").toBeCloseTo(100, 0)
    expect(await movedBy((to, shown) => createWard(createRune(() => ({ reducedMotion: "always" as const })), { show: shown, animate: () => ({ x: to() }), transition: SLOW })), "reduced").toBeCloseTo(100, 0)
    expect(
      await movedBy(
        (to, shown) => createWard(createRune(() => ({ skipAnimations: false })), { show: shown, animate: () => ({ x: to() }), transition: SLOW }),
        (piece) => skipping.within(piece),
      ),
      "its own `skipAnimations: false`",
    ).toBeLessThan(30)
  })

  it("SO32: a ward whose function rune gives a drag is draggable false with its axis's touch-action, follows the pointer with its whileDrag on, and tells ward.drag its samples", async () => {
    const offsets: Array<number> = []
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      ward = createWard(
        createRune((own) => {
          own.drag.onSample((sample) => void offsets.push(sample.offset.x))
          return { drag: "x" as const, dragElastic: 0, dragMomentum: false, whileDrag: { opacity: 0.5 }, transition: { type: "tween" as const, duration: 0.05 } }
        }),
      )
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
    const from = centreOf(piece)
    await mouse.move(from)
    await mouse.down(from)
    await glide(from, add(from, 40, 0), 6)
    await until(() => Number(getComputedStyle(piece).opacity) < 0.55, 2000, "its whileDrag on while it's held")
    await mouse.up(add(from, 40, 0))
    await settle()
    expect(piece.getBoundingClientRect().left - home, "followed the pointer").toBeGreaterThan(35)
    expect(Math.max(...offsets), "its samples told to ward.drag").toBeGreaterThan(30)
    unmount()
  })

  it("SO33: a ward whose function rune gives tag circle starts with its attribute keys as attributes, none in its style", async () => {
    const Dot = (): JSX.Element => {
      const dot = createWard(createRune(() => ({ tag: "circle" as const, initial: { cx: 10, r: 5 }, animate: { cx: 40 }, transition: { type: "tween" as const, duration: 0.2 } })))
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
    unmount()
  })

  it("SO34: a ward whose function rune gives its Subject moves that element, its props set on it", async () => {
    let page!: HTMLElement
    const Layout = (): JSX.Element => {
      page = (
        <article data-page role="note">
          a page
        </article>
      ) as HTMLElement
      createWard(
        createRune(() => ({ subject: page })),
        { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { type: "tween", duration: 0.1 } },
        { props: { role: "main" } },
      )
      return <section>{page}</section>
    }
    const { unmount } = mount(() => <Layout />)
    expect(page.getAttribute("role"), "its props set on the element it was given").toBe("main")
    await until(() => opacityOf(page) >= 0.99, 2000, "moved")
    unmount()
    expect(page.getAttribute("role"), "what it had before is back").toBe("note")
  })

  it("SO35: a ward whose function rune gives it a show, inside a presence's leaving value, comes and goes by that show: the value doesn't take it", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Badge = (): JSX.Element => {
      const badge = createWard({ exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } }, createRune(() => ({ show: () => true })))
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const Tabs = (): JSX.Element => {
      const panel = createWard({ exit: { x: 10 }, transition: { type: "tween", duration: 0.3 } })
      const shown = createPresence(panel, tab)
      return (
        <section>
          <Show when={shown()} keyed>
            {(name) => (
              <p data-tab={name} {...panel}>
                <Badge />
              </p>
            )}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Tabs />)
    await until(() => host.querySelector('[data-tab="a"] [data-badge]') !== null, 2000, "a's badge on the page")
    const badge = host.querySelector<HTMLElement>('[data-tab="a"] [data-badge]')!
    setTab(undefined)
    flush()
    let faded = false
    await until(
      () => {
        if (badge.isConnected && Number(getComputedStyle(badge).opacity) < 0.95) faded = true
        return !badge.isConnected
      },
      3000,
      "a off the page",
    )
    expect(faded, "the badge stayed shown as the value left").toBe(false)
    unmount()
  })

  it("SO37: a ward whose function rune gives its exit, inside a leaving row with no exit of its own, runs it, and the row stays until it has landed", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const Badge = (): JSX.Element => {
      const badge = createWard(createRune(() => ({ exit: { opacity: 0 }, transition: { type: "tween" as const, duration: 0.4, ease: "linear" as const } })))
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const List = (): JSX.Element => {
      const rows = createWards(list)
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                <Badge />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    await until(() => host.querySelector('[data-row="b"] [data-badge]') !== null, 2000, "b's badge on the page")
    const badge = host.querySelector<HTMLElement>('[data-row="b"] [data-badge]')!
    setList(["a"])
    flush()
    let faded = false
    await until(
      () => {
        const opacity = Number(getComputedStyle(badge).opacity)
        if (badge.isConnected && opacity > 0.05 && opacity < 0.95) faded = true
        return !badge.isConnected
      },
      3000,
      "b off the page",
    )
    expect(faded, "the badge ran its own exit, its row staying on the page for it").toBe(true)
    unmount()
  })

  it("SO48: a ward whose function rune gives it a layoutId, inside a show view, is handed home as the view starts to leave, beside one written with a show of its own", async () => {
    const [open, setOpen] = createSignal(false)
    const shown = (): boolean => true
    const View = (): JSX.Element => {
      const frame = createWard({ show: open, initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.1 } })
      const plainCard = createWard({ layoutId: "so-plain" })
      const ownCard = createWard({ layoutId: "so-own", show: shown })
      /** The view's two twins: made each time it's shown, as a view's insides are. */
      const Insides = (): JSX.Element => {
        // Its `layoutId` a function rune's, known once the rune has filled its slot.
        const plainBig = createWard(createRune(() => ({ layoutId: "so-plain" })))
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
    const left = (el: Element): number => leftIn(host, el)
    const plainHome = left(at(host, "plain-home"))
    const ownHome = left(at(host, "own-home"))
    setOpen(true)
    flush()
    await until(() => at(host, "view") !== null, 2000, "the view on the page")
    // Each twin flies out from its card's place to its own, and settles there.
    await untilFlownOut(host)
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

  it("SO36: a createWard made of function runes is core's ward's, with a show of its own or none", () => {
    let wards: ReadonlyArray<HookWard> = []
    const Pieces = (): JSX.Element => {
      wards = [createWard({ animate: { opacity: 1 } }, createRune(() => ({}))), createWard({ show: () => true }, createRune(() => ({ animate: { opacity: 1 } })))]
      return <section />
    }
    const { unmount } = mount(() => <Pieces />)
    expect(wards.map(isCoreHookWard)).toEqual([true, true])
    unmount()
  })

  it("SO41: a list's row with a function rune among its runes is core's ward's, a row's function and a createReorder's row among them", () => {
    let rows: ReadonlyArray<HookWard> = []
    const Pieces = (): JSX.Element => {
      const fromItsBody = createWards(() => ["a"], createRune(() => ({ animate: { opacity: 1 } })))
      const ofItsRow = createWards(
        () => ["b"],
        (row) => createRune(() => ({ props: { "data-id": row.item } })),
      )
      const list = createReorder({ each: () => ["c"], onReorder: () => undefined })
      const reordered = createWards(() => ["c"], (row) => list.item(row.item))
      rows = [...untrack(fromItsBody), ...untrack(ofItsRow), ...untrack(reordered)]
      return <section />
    }
    const { unmount } = mount(() => <Pieces />)
    expect(rows.map(isCoreHookWard)).toEqual([true, true, true])
    unmount()
  })

  it("SO46: a createWard made under a <Presence> is core's ward's, with no show of its own and with a function rune", () => {
    let wards: ReadonlyArray<HookWard> = []
    const Page = (): JSX.Element => {
      wards = [createWard({ animate: { opacity: 1 } }), createWard({ exit: { opacity: 0 } }, createRune(() => ({ animate: { opacity: 1 } })))]
      return <section />
    }
    const { unmount } = mount(() => (
      <Presence>
        <Page />
      </Presence>
    ))
    expect(wards.map(isCoreHookWard)).toEqual([true, true])
    unmount()
  })

  it("SO50: a createWard with no show of its own that follows a ward is core's ward's, one with an exit of its own among them", () => {
    let wards: ReadonlyArray<HookWard> = []
    const Pieces = (): JSX.Element => {
      const frame = createWard({ initial: "closed", animate: "open" })
      wards = [createWard({ follow: frame, variants: { closed: { opacity: 0 }, open: { opacity: 1 } } }), createWard({ follow: frame, exit: { opacity: 0 } })]
      return <section {...frame} />
    }
    const { unmount } = mount(() => <Pieces />)
    expect(wards.map(isCoreHookWard)).toEqual([true, true])
    unmount()
  })

  it("SO45: a list's row that follows a ward is core's ward's, one with an exit it names among them", () => {
    let rows: ReadonlyArray<HookWard> = []
    const Pieces = (): JSX.Element => {
      const frame = createWard({ initial: "closed", animate: "open" })
      const named = createWards(() => ["a"], { follow: frame, variants: { closed: { opacity: 0 }, open: { opacity: 1 } }, exit: "closed" })
      const plain = createWards(() => ["b"], { follow: frame, variants: { closed: { opacity: 0 }, open: { opacity: 1 } } })
      rows = [...untrack(named), ...untrack(plain)]
      return <section {...frame} />
    }
    const { unmount } = mount(() => <Pieces />)
    expect(rows.map(isCoreHookWard)).toEqual([true, true])
    unmount()
  })
})
