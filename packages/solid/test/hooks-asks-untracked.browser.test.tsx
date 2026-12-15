// A hooks ward's asks read untracked as it's made (#1124's PR 4, Q58): core reads which gestures its runes ask for
// as it's made, in the component's body, and a key given as a signal was read there, which Solid 2's dev build
// reports (STRICT_READ_UNTRACKED). Its asks' watch still reads them tracked, so a key that turns on later is asked
// for then. In a real browser with a real mouse; the Solid 2 gate fails a test on the diagnostic.
//
// - AU1: each of core's `while` keys given as a signal, its look there as the ward mounts, tells no diagnostic, and
//   the ward is ready; its look taken away later tells none either.
// - AU2: a `whileHover` given as a signal shows its look under the pointer, and follows it as it changes.
// - AU3: a `whileHover` given as a signal with no look as the ward mounts is asked for once its look comes: the
//   pointer over it then shows it.
// - AU4: a `whileInView` and its `viewport` given as signals: no diagnostic, and its look on in view, followed as it
//   changes.
// - AU5: a `drag` given as a signal, on as the ward mounts, tells no diagnostic and drags; turned off, it doesn't.
// - AU6: a `whileHover` reading a value still loading as the ward is made, from above its component, under a
//   `<Loading>`: the component renders at once, its ward reading the key as none until it lands (Q59,
//   `hooks-asks-loading`), and once it lands the ward shows its look under the pointer. Read tracked, it was an error
//   (PENDING_ASYNC_UNTRACKED_READ), and Solid halted; read untracked (Q58), the component waited for it.
//
// The `drag` given as a signal that turns on later, with a `whileDrag`, is `hooks-while-drag`'s WQ2.
import type { JSX } from "@solidjs/web"
import { type Accessor, createMemo, createSignal, Loading } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createWard, type HookWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { leftOf, opacityOf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, resetScene, settle } from "./reorder-scene.tsx"

afterEach(resetScene)

// A square inside the test iframe, with a button inside it for a focus within.
const CSS = ".au-piece{position:absolute;top:60px;left:60px;width:80px;height:80px;background:#9cf}"

/** A piece for the ward `make` makes, a button inside it. */
const mountPiece = (make: () => HookWard): (() => HTMLElement) => {
  const Piece = (): JSX.Element => {
    const ward = make()
    return (
      <div class="au-piece" tabindex="0" data-piece {...ward}>
        <button data-inside>in</button>
      </div>
    )
  }
  const { host } = mount(() => (
    <section>
      <style>{CSS}</style>
      <Piece />
    </section>
  ))
  return () => host.querySelector<HTMLElement>("[data-piece]")!
}

/** Core's keys that ask for a gesture, as the hooks take them. */
const WHILE_KEYS = ["whileHover", "whileTap", "whileFocus", "whileFocusWithin", "whileInView", "whileDrag"] as const

const FAST = { duration: 0.05 } as const

describe("a hooks ward's asks read untracked as it's made (#1124's PR 4, Q58)", () => {
  it.each(WHILE_KEYS)("AU1 (%s): given as a signal, it tells no diagnostic as the ward is made, and the ward is ready", async (key) => {
    const [look, setLook] = createSignal<{ readonly opacity: number } | undefined>({ opacity: 0.5 })
    let ward!: HookWard
    mountPiece(() => {
      ward = createWard({ initial: { opacity: 1 }, transition: FAST, [key]: look } as Parameters<typeof createWard>[0])
      return ward
    })
    await ward.next("ready")
    await settle()
    // Its look taken away later, read by its asks' watch, tells none either.
    setLook(undefined)
    await settle()
  })

  it("AU2: a `whileHover` given as a signal shows its look under the pointer, and follows it as it changes", async () => {
    const [look, setLook] = createSignal<{ readonly opacity: number } | undefined>({ opacity: 0.5 })
    let ward!: HookWard
    const piece = mountPiece(() => {
      ward = createWard({ initial: { opacity: 1 }, transition: FAST, whileHover: look })
      return ward
    })
    await ward.next("ready")
    await settle()
    await mouse.move(centreOf(piece()))
    await until(() => opacityOf(piece()) < 0.55, 2000, "its hover look on")
    setLook({ opacity: 0.3 })
    await until(() => opacityOf(piece()) < 0.35, 2000, "its new look followed")
  })

  it("AU3: a `whileHover` given as a signal with no look as the ward mounts is asked for once its look comes", async () => {
    const [look, setLook] = createSignal<{ readonly opacity: number } | undefined>(undefined)
    let ward!: HookWard
    const piece = mountPiece(() => {
      ward = createWard({ initial: { opacity: 1 }, transition: FAST, whileHover: look })
      return ward
    })
    await ward.next("ready")
    await settle()
    setLook({ opacity: 0.5 })
    await settle()
    await mouse.move(centreOf(piece()))
    await until(() => opacityOf(piece()) < 0.55, 2000, "its hover look on")
  })

  it("AU4: a `whileInView` and its `viewport` given as signals tell no diagnostic, and its look is on in view, followed as it changes", async () => {
    const [look, setLook] = createSignal<{ readonly opacity: number } | undefined>({ opacity: 0.5 })
    const [viewport, setViewport] = createSignal({ amount: 0.5 })
    let ward!: HookWard
    const piece = mountPiece(() => {
      ward = createWard({ initial: { opacity: 1 }, transition: FAST, whileInView: look, viewport })
      return ward
    })
    await ward.next("ready")
    await until(() => opacityOf(piece()) < 0.55, 2000, "its in-view look on")
    setViewport({ amount: 1 })
    setLook({ opacity: 0.3 })
    await until(() => opacityOf(piece()) < 0.35, 2000, "its new look followed")
  })

  it("AU5: a `drag` given as a signal, on as the ward mounts, tells no diagnostic and drags; turned off, it doesn't", async () => {
    const [drags, setDrags] = createSignal<false | "x">("x")
    let ward!: HookWard
    const piece = mountPiece(() => {
      ward = createWard({ drag: drags, dragMomentum: false })
      return ward
    })
    await ward.next("ready")
    await settle()
    const from = leftOf(piece())
    const at = centreOf(piece())
    await mouse.move(at)
    await mouse.down(at)
    await glide(at, add(at, 60, 0), 6)
    await until(() => ward.dragging(), 2000, "dragging")
    expect(leftOf(piece()) - from, "dragged").toBeGreaterThan(40)
    await mouse.up(add(at, 60, 0))
    await settle()
    setDrags(false)
    await settle()
    const left = leftOf(piece())
    const again = centreOf(piece())
    await mouse.move(again)
    await mouse.down(again)
    await glide(again, add(again, 60, 0), 6)
    await settle()
    expect(ward.dragging(), "not dragging").toBe(false)
    expect(Math.abs(leftOf(piece()) - left), "not dragged").toBeLessThan(2)
    await mouse.up(add(again, 60, 0))
  })

  it("AU6: a `whileHover` reading a value still loading as the ward is made, from above its component, under a `<Loading>`: rendered at once, it shows once it lands", async () => {
    let land!: (look: { readonly opacity: number }) => void
    const landing = new Promise<{ readonly opacity: number }>((resolve) => {
      land = resolve
    })
    const Piece = (props: { readonly look: Accessor<{ readonly opacity: number }> }): JSX.Element => {
      const ward = createWard({ initial: { opacity: 1 }, transition: FAST, whileHover: () => props.look() })
      return <div class="au-piece" data-piece {...ward} />
    }
    const Page = (): JSX.Element => {
      const look = createMemo(() => landing)
      return (
        <Loading fallback={<p data-waiting>waiting</p>}>
          <Piece look={look} />
        </Loading>
      )
    }
    const { host } = mount(() => (
      <section>
        <style>{CSS}</style>
        <Page />
      </section>
    ))
    await settle()
    expect(host.querySelector("[data-waiting]"), "not waiting for it").toBeNull()
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    expect(piece, "rendered at once").not.toBeNull()
    land({ opacity: 0.5 })
    await settle()
    await mouse.move(centreOf(piece))
    await until(() => opacityOf(piece) < 0.55, 2000, "its hover look on")
  })
})
