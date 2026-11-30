/**
 * A DOM element's projector (#1030, ADR-0034 *Amendment (#1030)*): what the DOM's Renderer gives the Flush gate
 * for each element it registers, drawing what `project` draws into a patch of the element's own.
 *
 * - PJ1: over seeded runs of frames whose keys come and go (transform keys at and off their identity, in their
 *   units and others, style keys, a Transform template, a layout projection), each frame's patch from one
 *   projector writes what `project`'s does: the same keys in the same order, each as the same text.
 * - PJ2: a projector hands back the same patch while an element's keys stay the same, and a new one, without
 *   the keys that went, once they change.
 */
import * as Projection from "@wardic/core/Projection"
import * as Renderer from "@wardic/core/Renderer"
import * as Projector from "@wardic/core/unstable/Projector"
import * as DomRenderer from "@wardic/dom/DomRenderer"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import { describe, expect, it } from "vitest"

const renderer = Effect.runSync(Effect.gen(function* () {
  return yield* Renderer.Renderer
}).pipe(Effect.provide(DomRenderer.layer)))

/** A new projector of the DOM's, as the gate makes one for an element. */
const projectorOf = (): Projector.Projector => Option.getOrThrowWith(Projector.makerOf(renderer), () => new Error("the DOM's Renderer has no projector"))()

/** What a patch's commit writes, in order: each key with the text `setProperty` is given. */
const writesOf = (patch: Renderer.Patch): Array<string> => Object.keys(patch).map((key) => `${key}=${String(patch[key])}`)

/** A seeded generator, so every run checks the same frames. */
const seeded = (seed: number): (() => number) => {
  let state = seed
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648
  }
}

type Random = () => number

const pick = <A>(random: Random, from: ReadonlyArray<A>): A => from[Math.floor(random() * from.length)]!

/** A transform value: at its identity a third of the time, else a fractional number or a string in some unit. */
const transformValue = (random: Random, identity: number, units: ReadonlyArray<string>): unknown => {
  const roll = random()
  if (roll < 0.3) return identity
  if (roll < 0.4) return `${identity}${pick(random, units)}`
  if (roll < 0.55) return `${Math.round(random() * 200 - 100)}${pick(random, units)}`
  return random() * 200 - 100
}

const LENGTH_UNITS = ["px", "%", "rem", "vw"]
const ANGLE_UNITS = ["deg", "turn", "rad"]

/** Each key a frame may carry, and a value for it. */
const KEYS: Record<string, (random: Random) => unknown> = {
  x: (random) => transformValue(random, 0, LENGTH_UNITS),
  y: (random) => transformValue(random, 0, LENGTH_UNITS),
  z: (random) => transformValue(random, 0, ["px"]),
  translateX: (random) => transformValue(random, 0, LENGTH_UNITS),
  translateY: (random) => transformValue(random, 0, LENGTH_UNITS),
  translateZ: (random) => transformValue(random, 0, ["px"]),
  scale: (random) => transformValue(random, 1, [""]),
  scaleX: (random) => transformValue(random, 1, [""]),
  scaleY: (random) => transformValue(random, 1, [""]),
  scaleZ: (random) => transformValue(random, 1, [""]),
  rotate: (random) => transformValue(random, 0, ANGLE_UNITS),
  pathRotation: (random) => transformValue(random, 0, ["deg"]),
  rotateX: (random) => transformValue(random, 0, ANGLE_UNITS),
  rotateY: (random) => transformValue(random, 0, ANGLE_UNITS),
  rotateZ: (random) => transformValue(random, 0, ANGLE_UNITS),
  skewX: (random) => transformValue(random, 0, ANGLE_UNITS),
  skewY: (random) => transformValue(random, 0, ANGLE_UNITS),
  transformPerspective: (random) => transformValue(random, 0, ["px"]),
  opacity: (random) => random(),
  width: (random) => pick(random, [random() * 300, "50%", 120]),
  zIndex: (random) => Math.round(random() * 10),
  backgroundColor: (random) => pick(random, ["red", "rgb(10, 20, 30)", "rgba(0, 0, 0, 0.5)"]),
  "--glow": (random) => random(),
  "z-index": (random) => Math.round(random() * 10),
  "pointer-events": (random) => pick(random, ["auto", "none"]),
  transform: (random) => pick(random, ["rotate(5deg)", "none"]),
  [DomRenderer.TEMPLATE_KEY]: (random) =>
    pick<DomRenderer.TransformTemplate>(random, [(_values, generated) => `translateX(-50%) ${generated}`, (values) => `rotate(${String(values.rotate ?? 0)})`]),
  [Projection.KEY]: (random) => projectionOf(random),
}

/** A layout projection: a delta and a tree scale off their identity or on it, and its optional parts some of the time. */
const projectionOf = (random: Random): Projection.Value => {
  const axis = () => ({ translate: pick(random, [0, random() * 80 - 40]), scale: pick(random, [1, 0.5 + random()]), origin: 0.5, originPoint: 0 })
  const value: { -readonly [K in keyof Projection.Value]: Projection.Value[K] } = {
    delta: { x: axis(), y: axis() },
    treeScale: pick(random, [{ x: 1, y: 1 }, { x: 0.5 + random(), y: 0.5 + random() }]),
  }
  if (random() < 0.3) value.opacity = random()
  if (random() < 0.2) value.blendOpacity = random()
  if (random() < 0.2) value.raise = Math.round(random() * 5)
  if (random() < 0.2) value.passesPointer = true
  if (random() < 0.2) value.rotate = pick(random, [0, random() * 90])
  return value
}

const NAMES = Object.keys(KEYS)

describe("a DOM element's projector (#1030)", () => {
  it("PJ1: each frame's patch writes what `project`'s does, key for key, in order, as text, as an element's keys come and go", () => {
    const random = seeded(1030)
    let frames = 0
    for (let run = 0; run < 200; run++) {
      const projector = projectorOf()
      // One values object for the run, changed in place as the gate's is: a key written, a key released.
      const values: Record<string, unknown> = {}
      for (let frame = 0; frame < 40; frame++) {
        if (frame === 0 || random() < 0.25) {
          const name = pick(random, NAMES)
          if (Object.hasOwn(values, name) && random() < 0.5) delete values[name]
          else values[name] = KEYS[name]!(random)
        }
        for (const name of Object.keys(values)) if (random() < 0.7) values[name] = KEYS[name]!(random)
        const drawn = writesOf(projector(values))
        expect(drawn, `run ${run}, frame ${frame}: ${JSON.stringify(Object.keys(values))}`).toEqual(writesOf(DomRenderer.project(values)))
        frames++
      }
    }
    expect(frames).toBe(8000)
  })

  it("PJ2: a projector hands back the same patch while the element's keys stay the same, and a new one without the keys that went", () => {
    const projector = projectorOf()
    const values: Record<string, unknown> = { x: 10, opacity: 0.5, width: 100 }
    const first = projector(values)
    values.x = 20
    values.opacity = 0.25
    const second = projector(values)
    expect(second).toBe(first)
    expect(writesOf(second)).toEqual(["transform=translateX(20px)", "opacity=0.25", "width=100px"])
    delete values.width
    const third = projector(values)
    expect(third).not.toBe(first)
    expect(writesOf(third)).toEqual(["transform=translateX(20px)", "opacity=0.25"])
    values.x = 0
    expect(projector(values)).toBe(third)
    expect(writesOf(third)).toEqual(["transform=none", "opacity=0.25"])
  })
})
