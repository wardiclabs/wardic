// A hook ward's `"ready"` (probe: hooks-first), in a real browser with a real mouse: every Feature the
// ward's own config uses is on the page, so its drag works from there on.
//
// - HY1: a `makeWard` given a load: nothing is told while the load is held, and a drag moves nothing;
//   once it lands, `when("ready")` runs its effect once, `next("ready")` resolves, and a drag moves it.
// - HY2: it's kept: asked for after it, `next("ready")` is resolved already, and an effect over
//   `when("ready")` made then runs.
// - HY3: the hooks with nothing set up: a ward that drags is ready once `drag` has arrived, loaded
//   because the ward asked for it, and a ward that asks for no Feature is ready as it's made.
// - HY4: a ward nobody asks tells nothing and makes nothing: its `when` and `next` of another event
//   are the ward's own, as before.
// - HY5: a callback (`onUpdate`, `transformTemplate`) is the ward's own whichever of its runes gives
//   it: called by the ward, and not read as an accessor of its value.
// - HY6: with nothing set up, a colour only `colors` reads is found in an `animate` that's an
//   accessor: the Feature is loaded, and a change to a colour in another space is animated.
// - HY7: a store given as a rune beside another is read where the ward reads it, so a write to it
//   is followed: its keys aren't taken as plain values when the ward is made.
import type { JSX } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { domAnimation, drag } from "@wardic/solid"
import { createEffect, createSignal, createStore, flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createWard as createWardWithNothingSetUp, type HookWard, makeWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { leftOf, until, waitAtMost } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

// A square at left 60 and top 60: inside the test iframe.
const CSS = ".hy-piece{position:absolute;left:60px;top:60px;width:80px;height:80px;background:#9cf}"

/** A load of `drag` that lands when it's told to. */
const heldLoad = (): { readonly load: () => Promise<typeof drag>; readonly land: () => void } => {
  let land: () => void = () => {}
  const landed = new Promise<void>((resolve) => {
    land = resolve
  })
  return { load: () => landed.then(() => drag), land }
}

/** A piece on `ward`, its `"ready"` counted. */
const mountPiece = (made: () => HookWard): { readonly piece: () => HTMLElement; readonly ward: () => HookWard; readonly told: () => number } => {
  let ward!: HookWard
  let told = 0
  const Piece = (): JSX.Element => {
    ward = made()
    createEffect(ward.when("ready"), () => {
      told += 1
    })
    return (
      <section>
        <style>{CSS}</style>
        <div class="hy-piece" data-piece {...ward} />
      </section>
    )
  }
  const { host } = mount(() => <Piece />)
  return { piece: () => host.querySelector<HTMLElement>("[data-piece]")!, ward: () => ward, told: () => told }
}

/** A drag of `el` 60 px to the right, held and let go: how far it was drawn from where it began, at the hold's end. */
const draggedBy = async (el: HTMLElement): Promise<number> => {
  const from = leftOf(el)
  const at = centreOf(el)
  await mouse.move(at)
  await mouse.down(at)
  await glide(at, add(at, 60, 0), 6)
  await settle()
  const moved = leftOf(el) - from
  await mouse.up(add(at, 60, 0))
  await settle()
  return moved
}

describe("hooks-first: a ward's `ready` (probe)", () => {
  it("HY1: a ward whose `drag` is still loading isn't ready, and is once it lands", async () => {
    const held = heldLoad()
    const { createWard } = makeWard({ env: DomLive, features: [domAnimation, held.load] })
    const scene = mountPiece(() => createWard({ drag: true, dragMomentum: false, dragSnapToOrigin: true }))
    await until(() => scene.piece() !== null, 2000, "the piece on the page")
    await settle()
    let next = "pending"
    void scene
      .ward()
      .next("ready")
      .then(() => {
        next = "resolved"
      })
    await wait(150)
    flush()
    expect(scene.told(), "told while its load is held").toBe(0)
    expect(next, "`next` while its load is held").toBe("pending")
    expect(Math.abs(await draggedBy(scene.piece())), "a drag before `drag` arrives").toBeLessThan(2)
    held.land()
    await until(() => scene.told() === 1, 2000, "`ready` told once the load has landed")
    await until(() => next === "resolved", 2000, "`next` resolved")
    expect(await draggedBy(scene.piece()), "a drag once it's ready").toBeGreaterThan(40)
    await wait(100)
    expect(scene.told(), "told once").toBe(1)
  })

  it("HY2: it's kept: asked for after it, it's there at once", async () => {
    const held = heldLoad()
    const { createWard } = makeWard({ env: DomLive, features: [domAnimation, held.load] })
    held.land()
    const scene = mountPiece(() => createWard({ drag: true, dragMomentum: false }))
    await until(() => scene.told() === 1, 2000, "ready")
    // Asked again, well after: a wait of any other event would hang here.
    const again = await Promise.race([scene.ward().next("ready").then(() => "resolved"), wait(500).then(() => "still waiting")])
    expect(again).toBe("resolved")
    // And a ward made after the Feature is on the page is ready as it's made.
    const later = mountPiece(() => createWard({ drag: true, dragMomentum: false }))
    await until(() => later.told() === 1, 2000, "a later ward, ready")
  })

  it("HY3: with nothing set up, a ward is ready once the Feature it asked for has arrived, and at once if it asked for none", async () => {
    const plain = mountPiece(() => createWardWithNothingSetUp({ animate: { opacity: 1 } }))
    await until(() => plain.told() === 1, 2000, "a ward that asks for no Feature, ready")
    plain.piece().remove()
    const scene = mountPiece(() => createWardWithNothingSetUp({ drag: true, dragMomentum: false, dragSnapToOrigin: true }))
    // `drag` is a module of its own, fetched because this ward asked for it.
    await until(() => scene.told() === 1, 5000, "a ward that drags, ready")
    expect(await draggedBy(scene.piece()), "a drag once it's ready").toBeGreaterThan(40)
  })

  it("HY4: a ward's other events are its own still", async () => {
    const { createWard } = makeWard({ env: DomLive, features: [domAnimation, drag] })
    let ward!: HookWard
    let landings = 0
    const Piece = (): JSX.Element => {
      ward = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { type: "tween", duration: 0.1 } })
      createEffect(ward.when("settled"), () => {
        landings += 1
      })
      return <div data-piece {...ward} />
    }
    mount(() => <Piece />)
    await until(() => landings === 1, 2000, "its landing, heard through `when`")
    // A `next` of an event that doesn't come stays pending: `ready`'s promise isn't every event's.
    expect(await waitAtMost(200, () => false)).toBe(false)
    const hover = await Promise.race([ward.next("hoverStart").then(() => "told"), wait(200).then(() => "waiting")])
    expect(hover).toBe("waiting")
  })

  it("HY5: a callback is the ward's own whichever of its runes gives it: called, and not read as an accessor", async () => {
    const { createWard } = makeWard({ env: DomLive, features: [domAnimation, drag] })
    let updates = 0
    let latestX: number | string | undefined
    const scene = mountPiece(() =>
      createWard(
        { initial: { x: 0 }, animate: { x: 40 }, transition: { type: "tween", duration: 0.1, ease: "linear" } },
        {
          onUpdate: (latest) => {
            updates += 1
            latestX = latest["x"]
          },
          transformTemplate: (_values, generated) => `${generated} rotate(0deg)`,
        },
      ),
    )
    await until(() => latestX === 40, 2000, "`onUpdate`, given by the second rune, told of the landing")
    expect(updates, "told of each step").toBeGreaterThan(0)
    expect(scene.piece().style.transform, "`transformTemplate`, given by the second rune, writes the transform").toContain("rotate(0deg)")
  })

  it("HY6: with nothing set up, a colour only `colors` reads is found in an `animate` that's an accessor, and animated", async () => {
    // Named by an accessor alone: a colour given plainly is found as the rune is written.
    const [plain, setPlain] = createSignal(false)
    const colour = (): string => {
      if (plain()) return "rgb(200, 80, 80)"
      return "oklch(0.7 0.15 250)"
    }
    const scene = mountPiece(() => createWardWithNothingSetUp({ animate: () => ({ "background-color": colour() }), transition: { type: "tween", duration: 0.4, ease: "linear" } }))
    await until(() => scene.told() === 1, 5000, "ready")
    // Past the load of `colors`, where the ward asked for it.
    await wait(400)
    setPlain(true)
    flush()
    // From a colour in one space to a colour in another: only `colors` reads both, and without it
    // there's the one jump.
    const seen = new Set<string>()
    await waitAtMost(700, () => {
      seen.add(getComputedStyle(scene.piece()).backgroundColor)
      return false
    })
    expect(seen.size, `colours drawn on the way: ${[...seen].join(" | ")}`).toBeGreaterThan(3)
  })

  it("HY7: a store given as a rune beside another is read where the ward reads it: a write to it is followed", async () => {
    const { createWard } = makeWard({ env: DomLive, features: [domAnimation, drag] })
    const [moves, setMoves] = createStore({ animate: { x: 0 } })
    // The first rune is the ward's config itself, and the store is read beside it.
    const scene = mountPiece(() => createWard({ transition: { type: "tween", duration: 0.05 } }, moves))
    await settle()
    const from = leftOf(scene.piece())
    setMoves((draft) => {
      draft.animate = { x: 40 }
    })
    flush()
    await until(() => Math.abs(leftOf(scene.piece()) - from - 40) < 1, 2000, "the ward at the store's new `animate`")
  })
})
