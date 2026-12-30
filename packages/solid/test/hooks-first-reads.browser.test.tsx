// A hook ward's reads (probe: hooks-first), in a real browser with a real mouse and real keys: its
// gestures and its motion as state, on the ward itself, with nothing set up and no sensor made.
//
// - HD1: `hovering()`: false, true while the pointer is over it, false once it leaves. The ward has no
//   `whileHover`: the read alone has `hover` fetched.
// - HD18 (the gap grill's Q27): the same on a ward of two runes, neither naming a gesture: a ward that
//   names none makes no watch for one (#525's `gestureless`) until the read wants it.
// - HD2: `pressing()`: true while a press is held, false at its release.
// - HD3: `dragging()`: true from a drag's start to its release; and `pressing()` goes false as the drag
//   takes the press over.
// - HD4: `viewing()`: false below the fold, true once scrolled into view, false scrolled away.
// - HD5: `focusing()`: true while its element has the focus, false once it's blurred.
// - HD6: `animating()`: false at rest, true while a change is on its way, false once it has landed.
// - HD7: a read is one accessor, kept: taken off the ward and called alone, it's the same reading; and
//   a ward's spread carries none of them.
// - HD8: a `createRune(fn)` reads the ward it's handed: its hover dims the element with no listener and
//   no signal of the rune's own, and its press, its focus and its motion are the finished ward's.
//
// Whether it's shown, on the page and leaving (`shown()`, `mounted()`, `exiting()`), right wherever
// they're read; and what a function rune is handed of them, its ward's own:
//
// - HD10: read before the ward's presence takes it, they hear the presence once the page has settled.
// - HD11: a function rune's set its Subject's attributes: `inert` only while it leaves.
// - HD12: an effect and a memo made in a function rune's body, which run before the ward is finished,
//   are right from their first reading where its `show` is a plain rune's, and follow it.
// - HD13: a function rune acts once its ward has gone, on `exitComplete`: the focus handed back.
// - HD14: a list's row and a presence's ward hand their function runes the same.
// - HD15: a `show` given by a rune after the one that read is heard once the page has settled.
// - HD17: on a row and under a presence, a function rune's effect follows its ward to the end, and it
//   acts on `exitComplete`: a row's root, which ends with its row, ends after the flush that told it.
//
// HD16 is the hydrated one (`hooks-first-reads.hydrate.browser.test.tsx`).
import type { JSX } from "@solidjs/web"
import { createEffect, createMemo, createSignal, flush, For, Show, untrack } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createPresence, createRune, createWard, createWards, type HookWard, type Row } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { distinct, GONE, last, LEAVING, said, SHOWN } from "./hook-ward-states.ts"
import { mount } from "./mount.tsx"
import { add, again, centreOf, glide, hover, mouse, OFF, resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

// A square at left 60 and top 60: inside the test iframe.
const CSS = ".hd-piece{position:absolute;left:60px;top:60px;width:80px;height:80px;background:#9cf}"

/** A piece on the ward `made` gives, with what `read` gives of it recorded at each change. */
const mountPiece = (made: () => HookWard, read: (ward: HookWard) => boolean, tag: "div" | "button" = "div"): { readonly piece: () => HTMLElement; readonly ward: () => HookWard; readonly seen: Array<boolean> } => {
  let ward!: HookWard
  const seen: Array<boolean> = []
  const Piece = (): JSX.Element => {
    ward = made()
    createEffect(
      () => read(ward),
      (now) => {
        seen.push(now)
      },
    )
    const element = (): JSX.Element => {
      if (tag === "button") return <button class="hd-piece" data-piece {...ward} />
      return <div class="hd-piece" data-piece {...ward} />
    }
    return (
      <section>
        <style>{CSS}</style>
        {element()}
      </section>
    )
  }
  const { host } = mount(() => <Piece />)
  return { piece: () => host.querySelector<HTMLElement>("[data-piece]")!, ward: () => ward, seen }
}

/** A fade slow enough to be caught part way: 300 ms each way. */
const fades = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.3, ease: "linear" } })

/** A press held at `at`: let go first, if the last one was lost. */
const press = (at: { readonly x: number; readonly y: number }) => async (): Promise<void> => {
  await mouse.up(at)
  await mouse.move(at)
  await mouse.down(at)
}

describe("hooks-first: a ward's reads (probe)", () => {
  it("HD1: `hovering()` is the pointer over it, with no `whileHover` and nothing set up", async () => {
    const scene = mountPiece(() => createWard({}), (ward) => ward.hovering())
    await until(() => scene.seen.length > 0, 2000, "its first reading")
    expect(scene.seen[0]).toBe(false)
    const at = centreOf(scene.piece())
    // `hover` is a module of its own, fetched because the read asked: hover until it has arrived.
    await again(hover(at), () => last(scene.seen) === true, "hovering, once `hover` has arrived")
    await mouse.move(OFF)
    await until(() => last(scene.seen) === false, 2000, "no longer hovering")
  })

  it("HD18 (Q27): `hovering()` on a ward of two runes, neither naming a gesture, is the pointer over it: the read begins its watch", async () => {
    const quiet = createRune({ transition: { type: "tween", duration: 0.2 } })
    const scene = mountPiece(() => createWard(fades, quiet), (ward) => ward.hovering())
    await until(() => scene.seen.length > 0, 2000, "its first reading")
    expect(scene.seen[0]).toBe(false)
    const at = centreOf(scene.piece())
    await again(hover(at), () => last(scene.seen) === true, "hovering, once `hover` has arrived")
    await mouse.move(OFF)
    await until(() => last(scene.seen) === false, 2000, "no longer hovering")
  })

  it("HD2: `pressing()` is a press held", async () => {
    const scene = mountPiece(() => createWard({ whileTap: { scale: 0.95 } }), (ward) => ward.pressing())
    await until(() => scene.seen.length > 0, 2000, "its first reading")
    const at = centreOf(scene.piece())
    // `press` is fetched by the ward's own `whileTap`: press until it has arrived.
    await again(press(at), () => last(scene.seen) === true, "pressing")
    await mouse.up(at)
    await until(() => last(scene.seen) === false, 2000, "let go")
  })

  it("HD3: `dragging()` is a drag from its start to its release, and it takes the press over", async () => {
    let pressing: () => boolean = () => false
    const scene = mountPiece(
      () => {
        const ward = createWard({ drag: true, dragMomentum: false, dragSnapToOrigin: true })
        pressing = ward.pressing
        return ward
      },
      (ward) => ward.dragging(),
    )
    await scene.ward().next("ready")
    await settle()
    expect(last(scene.seen), "at rest").toBe(false)
    const at = centreOf(scene.piece())
    await mouse.move(at)
    await mouse.down(at)
    await glide(at, add(at, 60, 0), 6)
    await until(() => last(scene.seen) === true, 2000, "dragging")
    flush()
    expect(pressing(), "a press a drag took over").toBe(false)
    await mouse.up(add(at, 60, 0))
    await until(() => last(scene.seen) === false, 2000, "let go")
  })

  it("HD4: `viewing()` is its element in view", async () => {
    let ward!: HookWard
    const seen: Array<boolean> = []
    const Page = (): JSX.Element => {
      ward = createWard({})
      createEffect(
        () => ward.viewing(),
        (now) => {
          seen.push(now)
        },
      )
      return (
        <section style={{ height: "3000px" }}>
          {/* Its place is its class's: a ward's spread has the element's `style`. */}
          <style>{".hd-far{margin-top:2000px;width:80px;height:80px;background:#9cf}"}</style>
          <div class="hd-far" data-piece {...ward} />
        </section>
      )
    }
    const { host } = mount(() => <Page />)
    await until(() => seen.length > 0, 2000, "its first reading")
    await wait(300)
    expect(last(seen), "below the fold").toBe(false)
    host.querySelector("[data-piece]")!.scrollIntoView()
    await until(() => last(seen) === true, 5000, "in view, once `inView` has arrived")
    window.scrollTo(0, 0)
    await until(() => last(seen) === false, 3000, "out of view again")
  })

  it("HD5: `focusing()` is its element holding the focus", async () => {
    const scene = mountPiece(() => createWard({}), (ward) => ward.focusing(), "button")
    await until(() => scene.seen.length > 0, 2000, "its first reading")
    expect(scene.seen[0]).toBe(false)
    // `focus` is fetched because the read asked: focus it until that has arrived.
    await until(
      () => {
        scene.piece().blur()
        scene.piece().focus()
        return last(scene.seen) === true
      },
      5000,
      "focusing, once `focus` has arrived",
    )
    scene.piece().blur()
    await until(() => last(scene.seen) === false, 2000, "blurred")
  })

  it("HD9: `focusing()` holds its answer as another of its ward's Features arrives", async () => {
    const scene = mountPiece(() => createWard({}), (ward) => ward.focusing(), "button")
    await until(() => scene.seen.length > 0, 2000, "its first reading")
    await until(
      () => {
        scene.piece().blur()
        scene.piece().focus()
        return last(scene.seen) === true
      },
      5000,
      "focusing, once `focus` has arrived",
    )
    const readings = scene.seen.length
    // Asked for with the focus on its element: `hover` is fetched, and the ward's Features grow as it lands.
    const hovering = scene.ward().hovering
    await again(hover(centreOf(scene.piece())), () => untrack(hovering), "hovering, once `hover` has arrived")
    expect(scene.piece().ownerDocument.activeElement, "the focus hasn't moved").toBe(scene.piece())
    expect(scene.seen.slice(readings), "and it was never told otherwise on the way").toEqual([])
    expect(last(scene.seen)).toBe(true)
    await mouse.move(OFF)
  })

  it("HD6: `animating()` is a change on its way", async () => {
    const [x, setX] = createSignal(0)
    const scene = mountPiece(() => createWard({ animate: () => ({ x: x() }), transition: { type: "tween", duration: 0.3 } }), (ward) => ward.animating())
    await until(() => scene.seen.length > 0, 2000, "its first reading")
    await wait(200)
    expect(last(scene.seen), "at rest").toBe(false)
    setX(100)
    flush()
    await until(() => last(scene.seen) === true, 2000, "animating")
    await until(() => last(scene.seen) === false, 3000, "landed")
  })

  it("HD7: a read is one accessor, kept, and no spread sees it", async () => {
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      ward = createWard({ whileHover: { scale: 1.1 } })
      return (
        <section>
          <style>{CSS}</style>
          <div class="hd-piece" data-piece {...ward} />
        </section>
      )
    }
    const { host } = mount(() => <Piece />)
    await until(() => host.querySelector("[data-piece]") !== null, 2000, "the piece on the page")
    const alone = ward.hovering
    expect(ward.hovering, "the same accessor at each read").toBe(alone)
    expect(alone()).toBe(false)
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    const at = centreOf(piece)
    await again(hover(at), alone, "read off the ward, hovering")
    const READS = ["hovering", "pressing", "dragging", "viewing", "focusing", "animating"]
    // What a spread reads of a ward handed back in an object is its enumerable keys: its `ref` and its `style`.
    expect(Object.keys(ward).filter((key) => READS.includes(key)), "a read among a ward's enumerable keys").toEqual([])
    const names = Array.from(piece.attributes).map((one) => one.name)
    expect(names.filter((name) => READS.includes(name)), "a read written as an attribute").toEqual([])
  })

  it("HD8: a function rune reads the ward it's part of: its hover, its press, its focus and its motion", async () => {
    allowDiagnostic("WASTED_RECOMPUTE", "its hover, press and focus turn in under a second: each tells the ward's changes, and its watches and its other gesture reads re-run to the same answer (#1189)")
    const seen = { pressing: [] as Array<boolean>, focusing: [] as Array<boolean>, animating: [] as Array<boolean> }
    // A rune that dims what it's on while the pointer is over it: no listener, no signal of its own.
    // The read is taken off the ward at the top, before the finished ward is made.
    const dims = createRune((ward) => {
      const over = ward.hovering
      createEffect(
        () => ward.pressing(),
        (now) => {
          seen.pressing.push(now)
        },
      )
      createEffect(
        () => ward.focusing(),
        (now) => {
          seen.focusing.push(now)
        },
      )
      createEffect(
        () => ward.animating(),
        (now) => {
          seen.animating.push(now)
        },
      )
      return { animate: () => ({ opacity: [1, 0.5][Number(over())] as number }), transition: { type: "tween", duration: 0.15 } }
    })
    const Piece = (): JSX.Element => {
      const ward = createWard(dims)
      return (
        <section>
          <style>{CSS}</style>
          <button class="hd-piece" data-piece {...ward} />
        </section>
      )
    }
    const { host } = mount(() => <Piece />)
    await until(() => host.querySelector("[data-piece]") !== null, 2000, "the piece on the page")
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    const opacity = (): number => Number(getComputedStyle(piece).opacity)
    await until(() => seen.pressing.length > 0 && seen.focusing.length > 0 && seen.animating.length > 0, 2000, "the rune's first readings")
    expect(opacity(), "at rest").toBe(1)
    const at = centreOf(piece)
    // Its hover, read by the rune, moves the element: `hover` fetched because the rune read it.
    await again(hover(at), () => opacity() < 0.6, "dimmed under the pointer")
    expect(seen.animating, "its own animation, on its way at some point").toContain(true)
    // Its press.
    await again(press(at), () => last(seen.pressing) === true, "the rune hears its press")
    await mouse.up(at)
    await until(() => last(seen.pressing) === false, 2000, "and its release")
    // Its focus: the element is the finished ward's, which the rune's ward follows.
    await until(
      () => {
        piece.blur()
        piece.focus()
        return last(seen.focusing) === true
      },
      5000,
      "the rune hears its focus",
    )
    piece.blur()
    await until(() => last(seen.focusing) === false, 2000, "and its blur")
    // The pointer away: back whole, and at rest.
    await mouse.move(OFF)
    await until(() => opacity() > 0.99, 3000, "whole again once the pointer has left")
    await until(() => last(seen.animating) === false, 3000, "at rest")
  })

  it("HD10: a ward's shown, mounted and exiting, read before its presence takes it, hear the presence once the page has settled", async () => {
    const early: Array<string> = []
    const late: Array<string> = []
    // No value as the page opens: what's read before the presence exists says shown, and isn't.
    const [tab, setTab] = createSignal<string | undefined>(undefined)
    const Tabs = (): JSX.Element => {
      const panel = createWard(fades)
      createEffect(said(panel), (now) => void early.push(now))
      const shown = createPresence(panel, tab)
      createEffect(said(panel), (now) => void late.push(now))
      return (
        <Show when={shown()} keyed>
          {(name) => <p data-tab={name} {...panel} />}
        </Show>
      )
    }
    mount(() => <Tabs />)
    await until(() => last(early) === GONE, 3000, "the read made before the presence has heard it")
    expect(early[0], "what it read first: the ward before any presence had it").toBe(SHOWN)
    expect(last(late), "as the read made after it").toBe(GONE)
    setTab("a")
    flush()
    await until(() => last(early) === SHOWN && last(late) === SHOWN, 3000, "both hear its value come")
    setTab(undefined)
    flush()
    await until(() => last(early) === LEAVING && last(late) === LEAVING, 3000, "both hear it start to leave")
    await until(() => last(early) === GONE && last(late) === GONE, 3000, "and go")
    expect(distinct(early).slice(1), "from the settle on, the two heard the same").toEqual(distinct(late))
  })

  it("HD11: a function rune's exiting, shown and mounted set its Subject's attributes: inert only while it leaves", async () => {
    const [open, setOpen] = createSignal(true)
    const marks = createRune((ward) => ({ props: { inert: ward.exiting, "data-shown": ward.shown, "data-mounted": ward.mounted } }))
    let ward!: HookWard
    const Drawer = (): JSX.Element => {
      ward = createWard({ show: open }, fades, marks)
      return <aside data-drawer {...ward} />
    }
    const { host } = mount(() => <Drawer />)
    const drawer = host.querySelector<HTMLElement>("[data-drawer]") as HTMLElement
    const marked = (): string => ["inert", "data-shown", "data-mounted"].filter((name) => drawer.hasAttribute(name)).join(" ")
    expect(marked(), "shown as it's rendered").toBe("data-shown data-mounted")
    await until(() => opacityOf(drawer) >= 0.99, 2000, "it landed")
    setOpen(false)
    flush()
    expect(marked(), "inert from the moment it starts to leave, and on the page still").toBe("inert data-mounted")
    await until(() => !ward.mounted(), 3000, "its exit landed")
    await until(() => marked() === "", 2000, "gone: neither inert nor mounted")
    setOpen(true)
    flush()
    expect(marked(), "shown again").toBe("data-shown data-mounted")
  })

  it("HD12: an effect and a memo made in a function rune's body are right from their first reading, and follow the ward", async () => {
    const [open, setOpen] = createSignal(false)
    const seen: Array<string> = []
    // Both run at once, inside the rune's body, before the ward they read is finished.
    const follows = createRune((ward) => {
      const leaving = createMemo(() => ward.exiting())
      createEffect(
        () => `shown=${String(ward.shown())} mounted=${String(ward.mounted())} exiting=${String(leaving())}`,
        (now) => void seen.push(now),
      )
      return {}
    })
    const Piece = (): JSX.Element => {
      const piece = createWard({ show: open }, fades, follows)
      return <div data-piece {...piece} />
    }
    mount(() => <Piece />)
    await until(() => seen.length > 0, 2000, "its first reading")
    await settle()
    expect(distinct(seen), "not shown as the page opens, and never told it was").toEqual([GONE])
    setOpen(true)
    flush()
    await until(() => last(seen) === SHOWN, 2000, "shown")
    setOpen(false)
    flush()
    await until(() => last(seen) === GONE, 3000, "gone again")
    expect(distinct(seen), "each state it was in, in turn").toEqual([GONE, SHOWN, LEAVING, GONE])
  })

  it("HD13: a function rune acts once its ward has gone: the focus handed back to what had it, on exitComplete", async () => {
    const [open, setOpen] = createSignal(false)
    // What had the focus as its Subject came, kept by its `ref`; given it back once the exit has landed.
    const returnsFocus = createRune((ward) => {
      let opener: Element | null = null
      ward.on("exitComplete", () => {
        if (opener instanceof HTMLElement) opener.focus()
      })
      return {
        ref: () => {
          opener = document.activeElement
        },
      }
    })
    let ward!: HookWard
    const Page = (): JSX.Element => {
      ward = createWard({ show: open }, fades, returnsFocus, { props: { tabindex: -1 }, ref: (subject) => void subject.focus() })
      return (
        <section>
          <button data-opener>Open</button>
          <Show when={ward.mounted()}>
            <div data-panel {...ward} />
          </Show>
        </section>
      )
    }
    const { host } = mount(() => <Page />)
    const opener = host.querySelector<HTMLElement>("[data-opener]") as HTMLElement
    opener.focus()
    setOpen(true)
    flush()
    await until(() => document.activeElement === host.querySelector("[data-panel]"), 3000, "the panel took the focus as it came")
    setOpen(false)
    flush()
    expect(document.activeElement, "not handed back as it starts to leave").toBe(host.querySelector("[data-panel]"))
    await until(() => !ward.mounted(), 3000, "its exit landed")
    await until(() => document.activeElement === opener, 2000, "the focus is back where it was")
  })

  it("HD14: a list's row and a presence's ward hand their function runes the same: each row's own leaving, and a presence's word", async () => {
    const [items, setItems] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const [tab, setTab] = createSignal<string | undefined>(undefined)
    const seen: Array<string> = []
    const marksRow = (row: Row<string>) => createRune((ward) => ({ props: { "data-row": row.item, inert: ward.exiting } }))
    // Its effect reads before its ward is finished, and before any presence has it.
    const tells = createRune((ward) => {
      createEffect(said(ward), (now) => void seen.push(now))
      return { props: { inert: ward.exiting } }
    })
    const Page = (): JSX.Element => {
      const rows = createWards(items, fades, marksRow)
      const panel = createWard(fades, tells)
      const shown = createPresence(panel, tab)
      return (
        <section>
          <ul>
            <For each={rows()}>{(row) => <li {...row} />}</For>
          </ul>
          <Show when={shown()} keyed>
            {(name) => <p data-tab={name} {...panel} />}
          </Show>
        </section>
      )
    }
    const { host } = mount(() => <Page />)
    const row = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-row="${name}"]`)
    await until(() => row("a") !== null && row("b") !== null, 2000, "both rows on the page")
    await until(() => opacityOf(row("a") as HTMLElement) >= 0.99, 2000, "landed")
    setItems(["b"])
    flush()
    expect([row("a")?.hasAttribute("inert"), row("b")?.hasAttribute("inert")], "the row that leaves is inert, the one that stays isn't").toEqual([true, false])
    await until(() => row("a") === null, 3000, "the row has gone")
    // The presence's ward: its rune's effect read "shown" before the presence existed, with no value.
    await until(() => last(seen) === GONE, 3000, "the rune's effect has heard the presence")
    setTab("first")
    flush()
    await until(() => last(seen) === SHOWN, 3000, "and hears its value come")
    const panel = host.querySelector<HTMLElement>('[data-tab="first"]') as HTMLElement
    expect(panel.hasAttribute("inert")).toBe(false)
    setTab(undefined)
    flush()
    await until(() => last(seen) === LEAVING, 3000, "and start to leave")
    expect(panel.hasAttribute("inert"), "inert as it leaves").toBe(true)
    await until(() => last(seen) === GONE, 3000, "and go")
  })

  it("HD17: on a list's row and under a presence, a function rune's effect follows its ward to the end, and it acts on exitComplete", async () => {
    const [items, setItems] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const [tab, setTab] = createSignal<string | undefined>("first")
    const seen: Array<string> = []
    const gone: Array<string> = []
    // An effect made in its body, and what it does once its ward has gone: on a row, for that row.
    const follows = (name: string) =>
      createRune((ward) => {
        createEffect(said(ward), (now) => void seen.push(`${name}: ${now}`))
        ward.on("exitComplete", () => void gone.push(name))
        return {}
      })
    const Page = (): JSX.Element => {
      const rows = createWards(items, fades, (row) => follows(`row ${row.item}`))
      const panel = createWard(fades, follows("panel"))
      const shown = createPresence(panel, tab)
      return (
        <section>
          <ul>
            <For each={rows()}>{(row) => <li data-row={row.item} {...row} />}</For>
          </ul>
          <Show when={shown()} keyed>
            {(name) => <p data-tab={name} {...panel} />}
          </Show>
        </section>
      )
    }
    const { host } = mount(() => <Page />)
    const of = (name: string): ReadonlyArray<string> => distinct(seen.filter((one) => one.startsWith(`${name}: `)).map((one) => one.slice(name.length + 2)))
    await until(() => host.querySelector('[data-row="a"]') !== null, 2000, "the rows on the page")
    await settle()
    expect(of("row a"), "a row's rune is told its row is shown, from its first reading").toEqual([SHOWN])
    setItems(["b"])
    flush()
    await until(() => host.querySelector('[data-row="a"]') === null, 3000, "the row has gone")
    await settle()
    expect(of("row a"), "each state its row was in, to the end").toEqual([SHOWN, LEAVING, GONE])
    expect(of("row b"), "the row that stayed heard nothing more").toEqual([SHOWN])
    expect(gone, "and it acted once its row had gone").toEqual(["row a"])
    setTab(undefined)
    flush()
    await until(() => gone.includes("panel"), 3000, "the presence's ward's rune acted once its value had gone")
    expect(last(of("panel")), "having followed it there").toBe(GONE)
  })

  it("HD15: a `show` given by a rune after the one that read is heard once the page has settled", async () => {
    const [open, setOpen] = createSignal(false)
    const seen: Array<string> = []
    const tells = createRune((ward) => {
      createEffect(said(ward), (now) => void seen.push(now))
      return {}
    })
    const shows = createRune(() => ({ show: open }))
    const Piece = (): JSX.Element => {
      const piece = createWard(fades, tells, shows)
      return <div data-piece {...piece} />
    }
    mount(() => <Piece />)
    await until(() => last(seen) === GONE, 3000, "the earlier rune's read has heard the `show` given after it")
    setOpen(true)
    flush()
    await until(() => last(seen) === SHOWN, 2000, "and follows it from there")
  })
})
