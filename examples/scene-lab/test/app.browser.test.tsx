/**
 * The scene lab's page in Chromium (#883's PR 5c; ADR-0073 decision 26's browser tier): a card for every
 * scenario, each canvas drawn by its own WebGL renderer, and one real pointer path, a real mouse over a
 * mesh and a click on it, through the scene's input on a real canvas and window. And the Solid hooks'
 * cards (#885), each on a Stage from `createStage`: its renderer made, its canvas sized, one real pointer
 * path through `@wardic/solid`'s hooks; each step on its own time budget (*Amendment (#885)* Q11, #913), SL2's
 * hover and click among them. On a slow CI runner (#1091): SL2's hover and click skip Playwright's checks that wait
 * on the page's frames, each on 10 s, and SL7's buttons are clicked in the page, its checks starting at once.
 */
import { type JSX, render } from "@solidjs/web"
import { afterEach, describe, expect, it } from "vitest"
import { userEvent } from "vitest/browser"
import { App } from "../src/App.tsx"
import { Card } from "../src/Card.tsx"
import { BatchCard } from "../src/hooks/BatchCard.tsx"
import { DragCard } from "../src/hooks/DragCard.tsx"
import { FrameEffectCard } from "../src/hooks/FrameEffectCard.tsx"
import { GraphVariantsCard } from "../src/hooks/GraphVariantsCard.tsx"
import { PanCard } from "../src/hooks/PanCard.tsx"
import { SceneObjectCard } from "../src/hooks/SceneObjectCard.tsx"
import { StageCard } from "../src/hooks/StageCard.tsx"
import { scenarios } from "../src/scenarios.ts"

/** Waits until `check` holds, polling each frame, else fails naming `what`. */
const until = async (check: () => boolean, what: string, timeout = 8000): Promise<void> => {
  const start = performance.now()
  while (!check()) {
    if (performance.now() - start > timeout) throw new Error(`timed out waiting for ${what}`)
    await new Promise((resolve) => requestAnimationFrame(resolve))
  }
}

const disposers: Array<() => void> = []
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose()
  document.body.replaceChildren()
})

/** `view`, mounted in a host of its own. */
const mounted = (view: () => JSX.Element): HTMLElement => {
  const host = document.createElement("div")
  document.body.append(host)
  disposers.push(render(view, host))
  return host
}

describe("the scene lab's page (#883's PR 5c)", () => {
  it("SL1: renders a card for every scenario, each canvas drawn by its own renderer, with no error", async () => {
    const errors: Array<unknown> = []
    const error = console.error
    console.error = (...args: Array<unknown>) => {
      errors.push(args)
      error(...args)
    }
    try {
      const host = mounted(() => <App />)
      await until(() => host.querySelectorAll("canvas[data-drawn]").length === scenarios.length, "every canvas to draw")
      await until(() => host.querySelectorAll(".viewport canvas").length === 7, "the Solid hooks cards' canvases")
      expect(Array.from(host.querySelectorAll("article.card"), (card) => (card as HTMLElement).dataset.scenario)).toEqual([
        ...scenarios.map((scenario) => scenario.id),
        "stage",
        "scene-objects",
        "graph-variants",
        "drag",
        "batches",
        "frame-effects",
        "pan",
      ])
      expect(errors).toEqual([])
    } finally {
      console.error = error
    }
  })

  // Each step on a budget of its own, as SL3's on are (#913): on CI's software WebGL a 16 s first draw and
  // hover left the click 2.2 s of the test's, so it failed as the click. A slow step fails as itself now, and
  // the test's budget covers its steps'.
  it("SL2: a real mouse over a mesh hovers it, and a click on it taps it", { timeout: 60_000 }, async () => {
    // Its card alone: the page's six render loops on CI's software WebGL kept Playwright's scroll from
    // ever running on #902's CI (`locator.hover` stuck at "scrolling into view if needed").
    const gestures = scenarios.find((scenario) => scenario.id === "gestures")!
    const host = mounted(() => <Card scenario={gestures} />)
    const card = host.querySelector('[data-scenario="gestures"]') as HTMLElement
    const canvas = card.querySelector("canvas") as HTMLCanvasElement
    const output = card.querySelector("output") as HTMLOutputElement
    await until(() => canvas.dataset.drawn === "true", "the canvas to draw", 8000)
    canvas.scrollIntoView({ block: "center" })
    // The centre cube, at y 0.7 from a camera at z 8 with a 45° fov: 0.394 of the way down the canvas.
    const rect = canvas.getBoundingClientRect()
    const position = { x: rect.width / 2, y: rect.height * 0.394 }
    // Forced past Playwright's checks that the canvas is still and takes the pointer, each waiting on the page's
    // frames: on a slow CI runner's software WebGL they took the hover past 4 s (#1091). The mouse is still a real
    // one, and the readout says whether Wardic heard it.
    await userEvent.hover(canvas, { position, force: true, timeout: 10_000 })
    await until(() => output.textContent === "over centre", `a hover, not "${output.textContent}"`, 10_000)
    await userEvent.click(canvas, { position, force: true, timeout: 10_000 })
    await until(() => output.textContent === "tap centre", `a tap, not "${output.textContent}"`, 10_000)
  })

  it("SL3: createStage makes its renderer, sizes its canvas to its viewport, and a real mouse hovers and taps the crate", async () => {
    const host = mounted(() => <StageCard />)
    const card = host.querySelector('[data-scenario="stage"]') as HTMLElement
    const viewport = card.querySelector(".viewport") as HTMLElement
    const output = card.querySelector("output") as HTMLOutputElement
    // Made once the page has settled, then mounted in the viewport.
    await until(() => viewport.querySelector("canvas") !== null, "the renderer's canvas in the viewport", 4000)
    const canvas = viewport.querySelector("canvas") as HTMLCanvasElement
    // The ResizeObserver's first call: the drawing buffer at the viewport's size, times the pixel ratio.
    const ratio = Math.min(window.devicePixelRatio, 2)
    await until(() => canvas.width === Math.round(viewport.clientWidth * ratio), `the canvas sized to its viewport, not ${canvas.width}`, 4000)
    expect(canvas.clientHeight).toBe(viewport.clientHeight)
    canvas.scrollIntoView({ block: "center" })
    // The crate at the origin, the camera aimed at it: the canvas's centre. It rises in under a still pointer.
    const rect = canvas.getBoundingClientRect()
    const position = { x: rect.width / 2, y: rect.height / 2 }
    await userEvent.hover(canvas, { position })
    await until(() => output.textContent?.startsWith("over the crate") === true, `a hover, not "${output.textContent}"`, 4000)
    await userEvent.click(canvas, { position })
    await until(() => output.dataset.taps === "1", `a tap, not ${output.dataset.taps} taps`, 4000)
  })

  it("SL4: a Stage's lists and membership: a crate added joins the scene; one removed stays in it while its exit plays, then leaves; a shape swapped waits for the last to go", async () => {
    const host = mounted(() => <SceneObjectCard />)
    const card = host.querySelector('[data-scenario="scene-objects"]') as HTMLElement
    const output = card.querySelector("output") as HTMLOutputElement
    const button = (name: string) => Array.from(card.querySelectorAll("button")).find((one) => one.textContent?.trim() === name) as HTMLButtonElement
    const state = () => `${output.dataset.listed} listed, ${output.dataset.inScene} in the scene`
    await until(() => card.querySelector(".viewport canvas") !== null, "the renderer's canvas in the viewport", 4000)
    await until(() => output.dataset.inScene === "3", `three crates in the scene, not ${state()}`, 4000)
    await userEvent.click(button("Add a crate"))
    await until(() => output.dataset.inScene === "4", `a fourth crate joining, not ${state()}`, 2000)
    await userEvent.click(button("Remove the last"))
    // Its exit runs 0.35 s, and the readout reads the scene every 0.1 s.
    await until(() => output.dataset.listed === "3" && output.dataset.inScene === "4", `the last crate exiting, not ${state()}`, 2000)
    await until(() => output.dataset.inScene === "3", `the last crate gone once its exit landed, not ${state()}`, 4000)
    // The presence: the box there, then the ball once the box's exit has landed and it has left the scene.
    const shapes = () => `the ${output.dataset.shape}, ${output.dataset.shapes} in the scene`
    expect(shapes()).toBe("the box, 1 in the scene")
    await userEvent.click(button("Swap the shape"))
    await until(() => output.dataset.shape === "ball" && output.dataset.shapes === "1", `the ball alone in the scene, not ${shapes()}`, 4000)
  })

  it("SL5: variants down the graph: a card's pips follow it open, and a pip moved to the closed card closes", async () => {
    const host = mounted(() => <GraphVariantsCard />)
    const card = host.querySelector('[data-scenario="graph-variants"]') as HTMLElement
    const output = card.querySelector("output") as HTMLOutputElement
    const button = (name: string) => Array.from(card.querySelectorAll("button")).find((one) => one.textContent?.trim() === name) as HTMLButtonElement
    const state = () => `left ${output.dataset.leftShown} of ${output.dataset.left} showing, right ${output.dataset.rightShown} of ${output.dataset.right}`
    await until(() => card.querySelector(".viewport canvas") !== null, "the renderer's canvas in the viewport", 4000)
    await until(() => output.dataset.left === "4" && output.dataset.leftShown === "0", `four closed pips on the left, not ${state()}`, 4000)
    await userEvent.click(button("Open or close the left"))
    await until(() => output.dataset.leftShown === "4", `the left's pips open, not ${state()}`, 3000)
    await userEvent.click(button("Move a pip right"))
    await until(() => output.dataset.right === "1" && output.dataset.rightShown === "0", `the moved pip closed on the closed card, not ${state()}`, 3000)
    await userEvent.click(button("Open or close the right"))
    await until(() => output.dataset.rightShown === "1", `the moved pip open with the right card, not ${state()}`, 3000)
  })

  it("SL6: drag in 3D: a real mouse drags the knob along its rail, and it comes to rest within its range", async () => {
    const host = mounted(() => <DragCard />)
    const card = host.querySelector('[data-scenario="drag"]') as HTMLElement
    const viewport = card.querySelector(".viewport") as HTMLElement
    const output = card.querySelector("output") as HTMLOutputElement
    const knob = () => Number(output.dataset.knob)
    await until(() => viewport.querySelector("canvas") !== null, "the renderer's canvas in the viewport", 4000)
    const canvas = viewport.querySelector("canvas") as HTMLCanvasElement
    // Sized to its viewport first: a position taken before would miss the knob once it's resized.
    const ratio = Math.min(window.devicePixelRatio, 2)
    await until(() => canvas.width === Math.round(viewport.clientWidth * ratio), `the canvas sized to its viewport, not ${canvas.width}`, 4000)
    canvas.scrollIntoView({ block: "center" })
    // The knob at the middle of the view, the camera aimed at it.
    const rect = canvas.getBoundingClientRect()
    const middle = { x: rect.width / 2, y: rect.height / 2 }
    await userEvent.dragAndDrop(canvas, canvas, { sourcePosition: middle, targetPosition: { x: middle.x + 120, y: middle.y } })
    await until(() => knob() > 0.5, `the knob dragged right along its rail, not at ${knob()}`, 3000)
    await until(() => Math.abs(knob() - 1.5) < 0.02, `the knob at rest at its range's end, 1.5, not at ${knob()}`, 4000)
  })

  it("SL7: createBatch in a scene: a tile added is drawn; one removed is drawn while its exit plays, then goes", async () => {
    const host = mounted(() => <BatchCard />)
    const card = host.querySelector('[data-scenario="batches"]') as HTMLElement
    const output = card.querySelector("output") as HTMLOutputElement
    const button = (name: string) => Array.from(card.querySelectorAll("button")).find((one) => one.textContent?.trim() === name) as HTMLButtonElement
    const state = () => `${output.dataset.listed} listed, ${output.dataset.drawn} drawn`
    await until(() => card.querySelector(".viewport canvas") !== null, "the renderer's canvas in the viewport", 4000)
    await until(() => output.dataset.drawn === "8", `eight tiles drawn, not ${state()}`, 4000)
    // Its buttons clicked in the page, not through `userEvent`: on a slow CI runner that round trip outlasted the
    // removed tile's exit, and the check for it began once it had gone (#1091).
    button("Add a tile").click()
    await until(() => output.dataset.drawn === "9", `a ninth tile drawn, not ${state()}`, 2000)
    button("Remove the first").click()
    // Its exit runs 0.3 s, and the readout reads the board every 0.1 s.
    await until(() => output.dataset.listed === "8" && output.dataset.drawn === "9", `the first tile exiting, not ${state()}`, 2000)
    await until(() => output.dataset.drawn === "8", `the first tile gone once its exit landed, not ${state()}`, 4000)
  })

  it("SL8: a Frame effect pins a label to the moon from the first frame and as it moves, and a real mouse at the label is over the moon", async () => {
    const host = mounted(() => <FrameEffectCard />)
    const card = host.querySelector('[data-scenario="frame-effects"]') as HTMLElement
    const viewport = card.querySelector(".viewport") as HTMLElement
    const pin = card.querySelector(".pin") as HTMLElement
    const output = card.querySelector("output") as HTMLOutputElement
    const button = card.querySelector("button") as HTMLButtonElement
    const at = () => ({ x: Number(pin.dataset.x), y: Number(pin.dataset.y) })
    await until(() => viewport.querySelector("canvas") !== null, "the renderer's canvas in the viewport", 4000)
    const canvas = viewport.querySelector("canvas") as HTMLCanvasElement
    const ratio = Math.min(window.devicePixelRatio, 2)
    await until(() => canvas.width === Math.round(viewport.clientWidth * ratio), `the canvas sized to its viewport, not ${canvas.width}`, 4000)
    // Pinned from the first frame, which runs before any render: the moon on the planet's right, under the label.
    await until(() => pin.dataset.applies !== undefined, "the Frame effect's first apply", 4000)
    expect(at().x, "right of the planet").toBeGreaterThan(viewport.clientWidth * 0.6)
    canvas.scrollIntoView({ block: "center" })
    await userEvent.hover(canvas, { position: at() })
    await until(() => output.dataset.hovered === "true", `the mouse at the first label over the moon, not "${output.textContent}"`, 4000)
    // The applies so far, read each frame from before the click (#945): a count started once the click had
    // resolved missed the frames before it, and a count of more than 5 asked for a frame rate.
    const applies: Array<number> = []
    let sampling = true
    const sample = () => {
      if (!sampling) return
      applies.push(Number(pin.dataset.applies))
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
    await userEvent.click(button)
    // A quarter on: the moon in front of the planet, at the view's middle, the label applied frame by frame on the way.
    await until(() => Math.abs(at().x - viewport.clientWidth / 2) < 1, `the label at the view's middle, not at ${pin.dataset.x}`, 4000)
    sampling = false
    // From the first frame it moved in to the one it reached the middle: an apply in each, at any frame rate.
    const moving = applies.slice(applies.findIndex((count) => count > applies[0]!))
    expect(moving.length, "frames it moved in").toBeGreaterThan(1)
    expect(moving.slice(1).filter((count, i) => count === moving[i]).length, "frames it moved in with no apply").toBe(0)
    await userEvent.hover(canvas, { position: at() })
    await until(() => output.dataset.hovered === "true", `the mouse at the label over the moon, not "${output.textContent}"`, 4000)
  })

  it("SL9: a pan on a mesh: a real mouse hovers the dial, and a pan round its centre turns it by the app's own Frame effect", async () => {
    const host = mounted(() => <PanCard />)
    const card = host.querySelector('[data-scenario="pan"]') as HTMLElement
    const viewport = card.querySelector(".viewport") as HTMLElement
    const output = card.querySelector("output") as HTMLOutputElement
    await until(() => viewport.querySelector("canvas") !== null, "the renderer's canvas in the viewport", 4000)
    const canvas = viewport.querySelector("canvas") as HTMLCanvasElement
    const ratio = Math.min(window.devicePixelRatio, 2)
    await until(() => canvas.width === Math.round(viewport.clientWidth * ratio), `the canvas sized to its viewport, not ${canvas.width}`, 4000)
    canvas.scrollIntoView({ block: "center" })
    // The dial at the middle of the view.
    const rect = canvas.getBoundingClientRect()
    const middle = { x: rect.width / 2, y: rect.height / 2 }
    await userEvent.hover(canvas, { position: middle })
    await until(() => output.dataset.hovered === "true", `a hover, not "${output.textContent}"`, 4000)
    // From the dial's right to below its centre: a quarter round it, clockwise on the screen. Its radius is
    // about 0.22 of the canvas's height (1.1 at 6 from a 45° camera); the pan goes round at 0.16.
    const round = rect.height * 0.16
    await userEvent.dragAndDrop(canvas, canvas, { sourcePosition: { x: middle.x + round, y: middle.y }, targetPosition: { x: middle.x, y: middle.y + round } })
    await until(() => output.dataset.phase === "end", `the pan ended, not "${output.dataset.phase}"`, 3000)
    // A quarter turn, less what the pan's threshold took from its start.
    await until(() => Number(output.dataset.angle) < -60, `the dial turned clockwise, not at ${output.dataset.angle}°`, 3000)
  })

  it("SL10: a quick pan, its end before the frame after its last move, turns the dial as far as the pointer went round it", async () => {
    const host = mounted(() => <PanCard />)
    const card = host.querySelector('[data-scenario="pan"]') as HTMLElement
    const viewport = card.querySelector(".viewport") as HTMLElement
    const output = card.querySelector("output") as HTMLOutputElement
    await until(() => viewport.querySelector("canvas") !== null, "the renderer's canvas in the viewport", 4000)
    const canvas = viewport.querySelector("canvas") as HTMLCanvasElement
    const ratio = Math.min(window.devicePixelRatio, 2)
    await until(() => canvas.width === Math.round(viewport.clientWidth * ratio), `the canvas sized to its viewport, not ${canvas.width}`, 4000)
    canvas.scrollIntoView({ block: "center" })
    const rect = canvas.getBoundingClientRect()
    // A point `degrees` round the dial's centre, the middle of the view, clockwise on the screen from its right.
    const round = rect.height * 0.16
    const at = (degrees: number) => ({
      clientX: rect.left + rect.width / 2 + round * Math.cos((degrees * Math.PI) / 180),
      clientY: rect.top + rect.height / 2 + round * Math.sin((degrees * Math.PI) / 180),
    })
    const pointer = (type: string, degrees: number, buttons: number) =>
      canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: "mouse", isPrimary: true, button: type === "pointermove" ? -1 : 0, buttons, ...at(degrees) }))
    const frames = (n: number) => new Promise<void>((resolve) => {
      const next = (left: number) => requestAnimationFrame(() => (left <= 1 ? resolve() : next(left - 1)))
      next(n)
    })
    pointer("pointermove", 0, 0)
    await until(() => output.dataset.hovered === "true", `a hover, not "${output.textContent}"`, 4000)
    // Down on the dial's right, and a move past the threshold a third of the way round: the Stage draws a frame.
    pointer("pointerdown", 0, 1)
    pointer("pointermove", 30, 1)
    await until(() => output.dataset.phase === "move", `the pan moving, not "${output.dataset.phase}"`, 3000)
    await frames(3)
    // The rest of the quarter and the release in one task: the pan ends before the Stage's next frame.
    pointer("pointermove", 90, 1)
    pointer("pointerup", 90, 0)
    await until(() => output.dataset.phase === "end", `the pan ended, not "${output.dataset.phase}"`, 3000)
    // Its readout, ten times a second, once the frames after the release have run.
    await frames(6)
    await new Promise((resolve) => setTimeout(resolve, 250))
    expect(Number(output.dataset.angle), "the dial's turn: a quarter, clockwise").toBeCloseTo(-90, -1)
  })
})
