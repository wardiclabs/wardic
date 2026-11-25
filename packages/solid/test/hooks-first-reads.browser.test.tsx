// A hook ward's reads (probe: hooks-first), in a real browser with a real mouse and real keys: its
// gestures and its motion as state, on the ward itself, with nothing set up and no sensor made.
//
// - HD1: `hovering()`: false, true while the pointer is over it, false once it leaves. The ward has no
//   `whileHover`: the read alone has `hover` fetched.
// - HD2: `pressing()`: true while a press is held, false at its release.
// - HD3: `dragging()`: true from a drag's start to its release; and `pressing()` goes false as the drag
//   takes the press over.
// - HD4: `viewing()`: false below the fold, true once scrolled into view, false scrolled away.
// - HD5: `focusing()`: true while its element has the focus, false once it's blurred.
// - HD6: `animating()`: false at rest, true while a change is on its way, false once it has landed.
// - HD7: a read is one accessor, kept: taken off the ward and called alone, it's the same reading; and
//   a ward's spread carries none of them.
import type { JSX } from "@solidjs/web"
import { createEffect, createSignal, flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createWard, type HookWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, resetScene, settle, wait } from "./reorder-scene.tsx"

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

const last = (seen: ReadonlyArray<boolean>): boolean | undefined => seen[seen.length - 1]

describe("hooks-first: a ward's reads (probe)", () => {
  it("HD1: `hovering()` is the pointer over it, with no `whileHover` and nothing set up", async () => {
    const scene = mountPiece(() => createWard({}), (ward) => ward.hovering())
    await until(() => scene.seen.length > 0, 2000, "its first reading")
    expect(scene.seen[0]).toBe(false)
    const at = centreOf(scene.piece())
    // `hover` is a module of its own, fetched because the read asked: hover until it has arrived.
    await until(
      () => {
        void mouse.move({ x: 5, y: 5 }).then(() => mouse.move(at))
        return last(scene.seen) === true
      },
      5000,
      "hovering, once `hover` has arrived",
    )
    await mouse.move({ x: 5, y: 5 })
    await until(() => last(scene.seen) === false, 2000, "no longer hovering")
  })

  it("HD2: `pressing()` is a press held", async () => {
    const scene = mountPiece(() => createWard({ whileTap: { scale: 0.95 } }), (ward) => ward.pressing())
    await until(() => scene.seen.length > 0, 2000, "its first reading")
    const at = centreOf(scene.piece())
    await mouse.move(at)
    // `press` is fetched by the ward's own `whileTap`: press until it has arrived.
    await until(
      () => {
        void mouse.down(at)
        return last(scene.seen) === true
      },
      5000,
      "pressing",
    )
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
    await until(
      () => {
        void mouse.move({ x: 5, y: 5 }).then(() => mouse.move(at))
        return alone()
      },
      5000,
      "read off the ward, hovering",
    )
    const READS = ["hovering", "pressing", "dragging", "viewing", "focusing", "animating"]
    // What a spread reads of a ward handed back in an object is its enumerable keys: its `ref` and its `style`.
    expect(Object.keys(ward).filter((key) => READS.includes(key)), "a read among a ward's enumerable keys").toEqual([])
    const names = Array.from(piece.attributes).map((one) => one.name)
    expect(names.filter((name) => READS.includes(name)), "a read written as an attribute").toEqual([])
  })
})
