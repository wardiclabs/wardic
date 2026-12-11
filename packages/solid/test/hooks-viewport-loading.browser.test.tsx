// A hooks ward's `viewport` still loading as it's attached (#1124's PR 4, Q61): an in-view watch reads its ward's
// `viewport` as it starts, at the ward's attach, in an effect's apply, where a value still loading halted Solid. The
// hooks read it first in the computation that attaches the ward, tracked: still loading, it holds that computation,
// never the component, and the watch starts once it lands, with what landed. In a real browser; the Solid 2 gate
// fails a test on a diagnostic.
//
// - VW1: a `whileInView` given as it is, its `viewport` reading a memo still loading made above its component, under a
//   `<Loading>`: the component renders at once, once, and once the `viewport` lands its look is on in view. Read as
//   it was, Solid halted.
// - VW2: the same, the memo made in its own component.
// - VW3: the `viewport` that lands is the watch's: `amount: 1` on a piece half out of view keeps its look off, and
//   it's on once the piece is scrolled fully into view.
// - VW4 and VW5: a `viewport` given as it is, and as a signal holding it: its look on in view, as it was.
import type { JSX } from "@solidjs/web"
import { type Accessor, createMemo, createSignal, Loading } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { opacityOf, paintedReads, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { settle } from "./reorder-scene.tsx"

afterEach(() => {
  window.scrollTo(0, 0)
})

// A square inside the test iframe; `.vw-low` puts it half below the frame's bottom edge, a spacer under it to scroll by.
const CSS = ".vw-piece{position:absolute;top:60px;left:60px;width:80px;height:80px;background:#9cf}.vw-low{top:calc(100vh - 40px)}.vw-spacer{position:absolute;top:0;left:0;width:1px;height:300vh}"

const FAST = { duration: 0.05 } as const

/** Its look in view. */
const LOOK = { opacity: 0.5 } as const

type Viewport = { readonly amount?: number | "some" | "all" }

/** A value that lands when the test says so. */
const later = <A,>() => {
  let land!: (value: A) => void
  const promise = new Promise<A>((resolve) => {
    land = resolve
  })
  return { promise, land }
}

/** A mounted piece. */
interface Scene {
  readonly piece: () => HTMLElement
  readonly renders: () => number
  readonly waiting: () => boolean
}

/**
 * The piece, its ward given a `whileInView` and `viewportOf`'s `viewport`, under a `<Loading>`: `above` made in the
 * component above it. One that renders more than 20 times renders a stub, so a page that would render again and
 * again comes back.
 */
const mountPiece = (low: boolean, above: () => Accessor<Viewport> | undefined, viewportOf: (above: Accessor<Viewport> | undefined) => unknown): Scene => {
  let renders = 0
  const Piece = (props: { readonly above: Accessor<Viewport> | undefined }): JSX.Element => {
    renders += 1
    if (renders > 20) return <p data-looped>looped</p>
    const ward = createWard({ initial: { opacity: 1 }, transition: FAST, whileInView: LOOK, viewport: viewportOf(props.above) } as Parameters<typeof createWard>[0])
    return <div class={["vw-piece", { "vw-low": low }]} data-piece {...ward} />
  }
  const Page = (): JSX.Element => {
    const given = above()
    return (
      <Loading fallback={<p data-waiting>waiting</p>}>
        <Piece above={given} />
      </Loading>
    )
  }
  const { host } = mount(() => (
    <section>
      <style>{CSS}</style>
      <div class="vw-spacer" />
      <Page />
    </section>
  ))
  return {
    piece: () => host.querySelector<HTMLElement>("[data-piece]")!,
    renders: () => renders,
    waiting: () => host.querySelector("[data-waiting]") !== null,
  }
}

/** The piece made at once, once, with no fallback. */
const madeAtOnce = (scene: Scene): void => {
  expect(scene.waiting(), "no fallback: its component didn't wait").toBe(false)
  expect(scene.piece(), "the piece rendered at once").not.toBeNull()
  expect(scene.renders(), "its component rendered once").toBe(1)
}

/** The piece at its in-view look. */
const inView = (scene: Scene): Promise<void> => until(() => opacityOf(scene.piece()) < 0.55, 2000, "its in-view look on")

describe("a hooks ward's `viewport` still loading as it's attached (#1124's PR 4, Q61)", () => {
  it("VW1: a `viewport` reading a memo still loading, made above its component: rendered at once, once, its look on in view once it lands", async () => {
    const { promise, land } = later<Viewport>()
    const scene = mountPiece(
      false,
      () => createMemo(() => promise),
      (above) => () => above!(),
    )
    await settle()
    madeAtOnce(scene)
    land({ amount: 0.5 })
    await settle()
    await inView(scene)
    expect(scene.renders(), "its component rendered once").toBe(1)
  })

  it("VW2: a `viewport` reading a memo its own component makes: rendered at once, once, its look on in view once it lands", async () => {
    const { promise, land } = later<Viewport>()
    const scene = mountPiece(
      false,
      () => undefined,
      () => {
        const viewport = createMemo(() => promise)
        return () => viewport()
      },
    )
    await settle()
    madeAtOnce(scene)
    land({ amount: 0.5 })
    await settle()
    await inView(scene)
    expect(scene.renders(), "its component rendered once").toBe(1)
  })

  it("VW3: the `viewport` that lands is its watch's: `amount: 1` keeps a piece half out of view at rest, and it's on once scrolled into view", async () => {
    const { promise, land } = later<Viewport>()
    const scene = mountPiece(
      true,
      () => undefined,
      () => {
        const viewport = createMemo(() => promise)
        return () => viewport()
      },
    )
    await settle()
    madeAtOnce(scene)
    land({ amount: 1 })
    await settle()
    const reads = await paintedReads(() => opacityOf(scene.piece()), 20)
    expect(Math.min(...reads), "half out of view, at rest").toBe(1)
    window.scrollBy(0, 200)
    await inView(scene)
  })

  it("VW4: a `viewport` given as it is: its look on in view", async () => {
    const scene = mountPiece(
      false,
      () => undefined,
      () => ({ amount: 0.5 }),
    )
    await settle()
    madeAtOnce(scene)
    await inView(scene)
  })

  it("VW5: a `viewport` given as a signal holding it: its look on in view", async () => {
    let set: (viewport: Viewport) => void = () => {}
    const scene = mountPiece(
      false,
      () => undefined,
      () => {
        const [viewport, setViewport] = createSignal<Viewport>({ amount: 0.5 })
        set = (next) => void setViewport(next)
        return viewport
      },
    )
    await settle()
    madeAtOnce(scene)
    await inView(scene)
    set({ amount: 0.6 })
    await settle()
  })
})
