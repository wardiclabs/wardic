// A rune is fixed once made (probe: hooks-first), in a real browser: its keys are the ones it has
// as it's made, and a plain value in it can't change. What changes is an accessor (a function, or a
// getter) or a store, read where the ward reads it; what depends on the ward itself is a function rune.
//
// - HX1: `createRune(config)` fixes the rune it's given: a key can't be set, added or deleted, nor a
//   value inside its targets, its transition or its variants. Its accessor is still followed. What's
//   under `custom` is the app's own, and isn't touched.
// - HX2: an object given straight to `createWard` is fixed as the ward is made, as one `createRune`
//   made is.
// - HX3: a getter in a rune is still read where the ward reads it: followed.
// - HX4: a store given as a ward's one rune keeps the keys it had as the ward was made: a key it gains
//   later isn't read, and a value it changes is followed.
// - HX5: a store given to `createRune` is the same, and is still the store's own to write.
// - HX6: a function rune's config is fixed once its ward has made it.
// - HX7: Solid's merged props given as a rune are read as a store is: followed, and never frozen.
import type { JSX } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import { createSignal, createStore, flush, merge } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createRune, type HookWard, makeWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { leftOf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const { createWard } = makeWard({ env: DomLive, features: [domAnimation] })

// A square at left 60 and top 60: inside the test iframe.
const CSS = ".hx-piece{position:absolute;left:60px;top:60px;width:80px;height:80px;background:#9cf}"

const QUICK = { type: "tween", duration: 0.05, ease: "linear" } as const

/** A piece on the ward `made` makes, mounted, and how far it's drawn from where it began. */
const mountPiece = (made: () => HookWard): { readonly moved: () => number } => {
  const Piece = (): JSX.Element => {
    const ward = made()
    return (
      <section>
        <style>{CSS}</style>
        <div class="hx-piece" data-piece {...ward} />
      </section>
    )
  }
  const { host } = mount(() => <Piece />)
  const piece = (): HTMLElement => host.querySelector<HTMLElement>("[data-piece]")!
  const from = leftOf(piece())
  return { moved: () => leftOf(piece()) - from }
}

/** Whether `write` throws, as a write to what's frozen does in a module's strict code. */
const refused = (write: () => void): boolean => {
  try {
    write()
    return false
  } catch (error) {
    return error instanceof TypeError
  }
}

describe("a rune is fixed once made (probe: hooks-first)", () => {
  it("HX1: createRune(config) fixes the rune it makes of the config, its accessor still followed, and leaves `custom` the app's", async () => {
    const [x, setX] = createSignal(0)
    const own = { side: "left" }
    const given = {
      initial: { x: 0 },
      animate: () => ({ x: x() }),
      whileHover: { scale: 1.05 },
      transition: QUICK,
      variants: { away: { x: 80 } },
      custom: own,
    }
    const made = createRune(given)
    const rune = made as unknown as Record<string, unknown>
    // #1124's PR 2: a rune of core's (`Rune.make`), its keys the object's own.
    expect(Object.keys(rune), "the rune has the keys it was given").toEqual(Object.keys(given))
    expect(rune["whileHover"], "and their values").toBe(given.whileHover)
    expect(refused(() => (rune["transition"] = { duration: 1 })), "a key can't be set").toBe(true)
    expect(refused(() => (rune["exit"] = { x: -10 })), "nor added").toBe(true)
    expect(refused(() => delete rune["whileHover"]), "nor deleted").toBe(true)
    expect(refused(() => ((rune["whileHover"] as Record<string, unknown>)["scale"] = 2)), "nor a value inside a target").toBe(true)
    expect(refused(() => ((rune["transition"] as Record<string, unknown>)["duration"] = 2)), "nor inside its transition").toBe(true)
    expect(refused(() => (((rune["variants"] as Record<string, Record<string, unknown>>)["away"] as Record<string, unknown>)["x"] = 2)), "nor inside its variants").toBe(true)
    expect(Object.isFrozen(own), "what's under `custom` is the app's own").toBe(false)
    const scene = mountPiece(() => createWard(made))
    await settle()
    setX(40)
    flush()
    await until(() => Math.abs(scene.moved() - 40) < 1, 2000, "the accessor's new value followed")
  })

  it("HX2: an object given straight to createWard is fixed as the ward is made", async () => {
    const config = { initial: { x: 0 }, animate: { x: 0 }, transition: QUICK }
    const given = config as unknown as Record<string, unknown>
    mountPiece(() => createWard(config))
    await settle()
    expect(refused(() => (given["animate"] = { x: 40 })), "a key can't be set").toBe(true)
    expect(refused(() => (given["exit"] = { x: -10 })), "nor added").toBe(true)
    expect(refused(() => delete given["initial"]), "nor deleted").toBe(true)
    expect(refused(() => ((given["animate"] as Record<string, unknown>)["x"] = 40)), "nor a value inside a target").toBe(true)
  })

  it("HX3: a getter in a rune is read where the ward reads it", async () => {
    const [x, setX] = createSignal(0)
    const rune = createRune({
      initial: { x: 0 },
      get animate() {
        return { x: x() }
      },
      transition: QUICK,
    })
    const scene = mountPiece(() => createWard(rune))
    await settle()
    setX(40)
    flush()
    await until(() => Math.abs(scene.moved() - 40) < 1, 2000, "the getter's new value followed")
  })

  it("HX4: a store given as a ward's one rune keeps the keys it had: one it gains isn't read, a value it changes is", async () => {
    const [moves, setMoves] = createStore({ initial: { x: 0 }, animate: { x: 0 }, transition: QUICK })
    const Piece = (): JSX.Element => {
      const ward = createWard(moves)
      return (
        <section>
          <style>{CSS}</style>
          <div class="hx-piece" data-piece {...ward} />
        </section>
      )
    }
    const { host } = mount(() => <Piece />)
    await settle()
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    const from = leftOf(piece)
    // A key it had: its value is followed.
    setMoves((draft) => {
      draft.animate = { x: 40 }
    })
    flush()
    await until(() => Math.abs(leftOf(piece) - from - 40) < 1, 2000, "a value of a key it had, followed")
    // A key it gains after the ward is made isn't one of the ward's.
    setMoves((draft) => {
      ;(draft as Record<string, unknown>)["style"] = { "outline-width": "3px" }
    })
    flush()
    await wait(100)
    expect(piece.style.outlineWidth, "a key the store gained after the ward was made isn't read").not.toBe("3px")
    expect(Object.isFrozen(moves), "the store isn't frozen").toBe(false)
  })

  it("HX5: a store given to createRune keeps the keys it had, its values followed, and is still its own to write", async () => {
    const [moves, setMoves] = createStore({ initial: { x: 0 }, animate: { x: 0 }, transition: QUICK })
    const rune = createRune(moves)
    const scene = mountPiece(() => createWard(rune))
    await settle()
    setMoves((draft) => {
      draft.animate = { x: 40 }
      ;(draft as Record<string, unknown>)["exit"] = { x: -10 }
    })
    flush()
    await until(() => Math.abs(scene.moved() - 40) < 1, 2000, "a value of a key it had, followed")
    expect((moves as Record<string, unknown>)["exit"], "the store took its own write").toEqual({ x: -10 })
    expect("exit" in (rune as object), "the rune's keys are the store's as the rune was made").toBe(false)
  })

  it("HX6: a function rune's config is fixed once its ward has made it", async () => {
    let made: Record<string, unknown> | undefined
    const rune = createRune(() => {
      const config = { initial: { x: 0 }, animate: { x: 0 }, transition: QUICK }
      made = config
      return config
    })
    mountPiece(() => createWard(rune))
    await settle()
    expect(made, "the rune ran").toBeDefined()
    expect(refused(() => ((made as Record<string, unknown>)["animate"] = { x: 40 })), "its config can't be changed").toBe(true)
  })

  it("HX7: Solid's merged props given as a rune are followed, and never frozen", async () => {
    const [x, setX] = createSignal(0)
    const base = { initial: { x: 0 }, transition: QUICK }
    const moving = {
      get animate() {
        return { x: x() }
      },
    }
    const merged = merge(base, moving)
    const scene = mountPiece(() => createWard(merged))
    await settle()
    setX(40)
    flush()
    await until(() => Math.abs(scene.moved() - 40) < 1, 2000, "merged props followed")
    expect(Object.isFrozen(base), "what was merged isn't frozen").toBe(false)
  })
})
