// Variants down three's graph (#885's PR 3; ADR-0073 decision 17, *Amendment (#885)* Q7; the Stage API
// rethink's step 7, which moved a Stage's graph to `@wardic/solid/three`), wards attached on `TestStage` in
// Node with no DOM, on both of Solid's builds.
//
// - GV1: a ward with variants and no names of its own follows the ward above its Subject in the graph:
//   it starts at the name that ward's `initial` hands down, and moves with its `animate`.
// - GV2: `staggerChildren` follows the children's places among their parent's `children`, not the order
//   their wards were attached in.
// - GV3: an object moved to another parent follows that parent's ward from then on.
// - GV4: a ward above that starts after its children's are attached: they follow it then.
// - GV5: a ward with names of its own, one with `inherit: false`, and a material follow no one.
// - GV6: `when: "beforeChildren"` holds the children until the ward above settles.
// - GV7: a mesh's own variants fade its material, through the lookup (ADR-0069 decision 5).
// - GV8: a Subject off show from the start, given `parent`, follows the ward above where it will join: it
//   comes on show at that ward's name and moves with it, with nothing reported (the development build's
//   gate: a follower that found its ward only once its Subject had joined wrote a signal from an effect,
//   and showed a frame at its own values).
//
// Not so, the owner's to settle: a follower with a `show` has no `initial` of its own to rest at, so it
// moves with the ward above while it's off show, and comes on show where that ward's name puts it, with no
// enter. One attached as it comes (a list's row, a component mounted later) enters as GV1's does.
import { createWard } from "@wardic/solid/three"
import { createSignal, flush } from "solid-js"
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from "three"
import { describe, expect, it } from "vitest"
import { LINEAR, mounted, stageOf } from "./harness.tsx"

const meshOf = (): Mesh<BoxGeometry, MeshBasicMaterial> => new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ transparent: true }))

const PIP = { closed: { scale: 0 }, open: { scale: 1 } } as const

/** `"open"` while `on()`, else `"closed"`. */
const nameOf = (on: () => boolean) => (): "open" | "closed" => {
  if (on()) return "open"
  return "closed"
}

describe("variants down three's graph (#885's PR 3)", () => {
  it("GV1: a ward with variants follows the ward above its Subject: from its initial name, with its animate", async () => {
    const { scene, stage, frames } = stageOf()
    const card = meshOf()
    const pips = [meshOf(), meshOf()]
    const [open, setOpen] = createSignal(true)
    mounted(() => {
      stage.attach(createWard({ variants: { closed: { y: 0 }, open: { y: 0 } }, initial: "closed", animate: nameOf(open), transition: LINEAR }), card, { parent: scene })
      for (const pip of pips) stage.attach(createWard({ variants: PIP, transition: LINEAR }), pip, { parent: card })
    })
    flush()
    expect(pips[0]!.parent).toBe(card)
    stage.frame()
    expect(pips[0]!.scale.x, "they start at the card's initial name").toBeLessThan(0.1)
    await frames(20)
    expect(pips.map((pip) => pip.scale.x)).toEqual([1, 1])
    setOpen(false)
    await frames(20)
    expect(pips.map((pip) => pip.scale.x)).toEqual([0, 0])
  })

  it("GV2: staggerChildren follows their places among the parent's children, not the order they were attached in", async () => {
    const { scene, stage, frames } = stageOf()
    const card = meshOf()
    scene.add(card)
    const [a, b, c] = [meshOf(), meshOf(), meshOf()]
    // Their places: c, b, a. Their wards are attached a, b, c.
    card.add(c, b, a)
    const [open, setOpen] = createSignal(false)
    mounted(() => {
      stage.attach(
        createWard({
          variants: { closed: { y: 0 }, open: { y: 0, transition: { staggerChildren: 0.1 } } },
          animate: nameOf(open),
        }),
        card,
      )
      for (const pip of [a, b, c]) stage.attach(createWard({ variants: PIP, transition: LINEAR }), pip)
    })
    await frames(20)
    expect([a, b, c].map((pip) => pip.scale.x)).toEqual([0, 0, 0])
    setOpen(true)
    await frames(9)
    // 0.15 s in: c started at 0, b at 0.1 s, a at 0.2 s.
    expect(c.scale.x).toBeGreaterThan(b.scale.x)
    expect(b.scale.x).toBeGreaterThan(a.scale.x)
    expect(a.scale.x).toBeCloseTo(0, 5)
    await frames(30)
    expect([a, b, c].map((pip) => pip.scale.x)).toEqual([1, 1, 1])
  })

  it("GV3: an object moved to another parent follows that parent's ward from then on", async () => {
    const { scene, stage, frames } = stageOf()
    const left = meshOf()
    const right = meshOf()
    scene.add(left, right)
    const pip = meshOf()
    left.add(pip)
    mounted(() => {
      stage.attach(createWard({ variants: { closed: {}, open: {} }, animate: "open" }), left)
      stage.attach(createWard({ variants: { closed: {}, open: {} }, animate: "closed" }), right)
      stage.attach(createWard({ variants: PIP, transition: LINEAR }), pip)
    })
    await frames(20)
    expect(pip.scale.x).toBeCloseTo(1, 5)
    right.add(pip)
    await frames(20)
    expect(pip.scale.x, "it follows the right card's closed").toBeCloseTo(0, 5)
    left.add(pip)
    await frames(20)
    expect(pip.scale.x).toBeCloseTo(1, 5)
  })

  it("GV4: a ward above that starts after its children's are attached: they follow it then", async () => {
    const { scene, stage, frames } = stageOf()
    const card = meshOf()
    scene.add(card)
    const pip = meshOf()
    card.add(pip)
    const [shown, setShown] = createSignal(false)
    mounted(() => {
      const on = () => {
        if (shown()) return card
        return undefined
      }
      stage.attach(createWard({ variants: { closed: {}, open: {} }, animate: "open" }), on)
      stage.attach(createWard({ variants: { closed: { x: 0 }, open: { x: 2 } }, transition: LINEAR }), pip)
    })
    await frames(20)
    expect(pip.position.x, "no ward above it yet").toBe(0)
    setShown(true)
    await frames(20)
    expect(pip.position.x).toBeCloseTo(2, 5)
  })

  it("GV5: a ward with names of its own, one with inherit: false, and a material follow no one", async () => {
    const { scene, stage, frames } = stageOf()
    const card = meshOf()
    scene.add(card)
    const own = meshOf()
    const apart = meshOf()
    card.add(own, apart)
    const material = new MeshBasicMaterial({ transparent: true, opacity: 0.5 })
    mounted(() => {
      stage.attach(createWard({ variants: { closed: {}, open: {} }, animate: "open" }), card)
      stage.attach(createWard({ variants: { closed: { x: 0 }, open: { x: 2 }, mine: { x: -1 } }, animate: "mine", transition: LINEAR }), own)
      stage.attach(createWard({ variants: { closed: { x: 0 }, open: { x: 2 } }, inherit: false, transition: LINEAR }), apart)
      stage.attach(createWard({ variants: { closed: { opacity: 0 }, open: { opacity: 1 } }, transition: LINEAR }), material)
    })
    await frames(20)
    expect(own.position.x).toBeCloseTo(-1, 5)
    expect(apart.position.x).toBe(0)
    expect(material.opacity).toBe(0.5)
  })

  it("GV6: when: beforeChildren holds the children until the ward above settles", async () => {
    const { scene, stage, frames } = stageOf()
    const card = meshOf()
    const pip = meshOf()
    const [open, setOpen] = createSignal(false)
    mounted(() => {
      stage.attach(
        createWard({
          variants: { closed: { y: 0 }, open: { y: 1, transition: { ...LINEAR, when: "beforeChildren" } } },
          animate: nameOf(open),
          transition: LINEAR,
        }),
        card,
        { parent: scene },
      )
      stage.attach(createWard({ variants: PIP, transition: LINEAR }), pip, { parent: card })
    })
    await frames(20)
    setOpen(true)
    await frames(6)
    expect(card.position.y, "the card moves first").toBeGreaterThan(0.2)
    expect(pip.scale.x, "the pip waits").toBe(0)
    await frames(30)
    expect(card.position.y).toBeCloseTo(1, 5)
    expect(pip.scale.x).toBeCloseTo(1, 5)
  })

  it("GV7: a mesh's own variants fade its material, through the lookup", async () => {
    const { stage, frames } = stageOf()
    const card = meshOf()
    const group = new Group()
    const [open, setOpen] = createSignal(false)
    mounted(() => {
      stage.attach(createWard({ variants: { closed: { opacity: 0 }, open: { opacity: 1 } }, animate: nameOf(open), transition: LINEAR }), card, { parent: group })
    })
    await frames(20)
    expect(card.material.opacity).toBeCloseTo(0, 5)
    setOpen(true)
    await frames(20)
    expect(card.material.opacity).toBeCloseTo(1, 5)
  })

  it("GV8: a Subject off show from the start follows the ward above where it will join, and comes on show at its name", async () => {
    const { scene, stage, frames } = stageOf()
    const card = meshOf()
    const pip = meshOf()
    const [shown, setShown] = createSignal(false)
    const [open, setOpen] = createSignal(false)
    mounted(() => {
      stage.attach(createWard({ variants: { closed: { y: 0 }, open: { y: 0 } }, initial: "closed", animate: nameOf(open), transition: LINEAR }), card, { parent: scene })
      stage.attach(createWard({ variants: PIP, show: shown, transition: LINEAR }), pip, { parent: card })
    })
    flush()
    expect(pip.parent, "off show from the start: not in the scene").toBeNull()
    stage.frame()
    expect(pip.scale.x, "and already at the card's name, from the parent it will join").toBe(0)
    await frames(5)
    setShown(true)
    flush()
    expect(pip.parent).toBe(card)
    stage.frame()
    // Never at its own scale, 1, for a frame: it followed no one until it had joined, then shrank to "closed".
    expect(pip.scale.x, "it comes on show closed, with its card").toBe(0)
    await frames(20)
    expect(pip.scale.x).toBe(0)
    setOpen(true)
    await frames(20)
    expect(pip.scale.x, "and opens with it").toBe(1)
  })
})
