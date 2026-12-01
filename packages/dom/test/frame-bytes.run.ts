/**
 * `frame-bytes.node.test.ts`' probe (#1030), run in a `node` of its own: `ELEMENTS` stand-in elements on dom's
 * Flush gate and Renderer, each written new values every frame and flushed, as a binding's elements are. For
 * each case it prints what the heap grew by, per element per frame, as JSON.
 *
 * Its `node` is given `--expose-gc`, for a `gc()` before each block, and `--max-semi-space-size=256`, a young
 * generation too big to collect inside one: a block's growth is then what its frames allocated. Each case is
 * the median of `BLOCKS` blocks of `FRAMES` frames, after a warm-up long enough for V8 to optimise the frame's
 * code.
 */
import * as FrameLoop from "@wardic/core/FrameLoop"
import * as Projection from "@wardic/core/Projection"
import * as RefreshFrameSource from "@wardic/core/RefreshFrameSource"
import * as DomRenderer from "@wardic/dom/DomRenderer"
import * as FlushGate from "@wardic/dom/FlushGate"
import { TestClock } from "@wardic/test"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import { AtomRegistry } from "effect/reactivity"

const ELEMENTS = 1000
const WARM_UP = 120
const BLOCKS = 20
const FRAMES = 30

const gc = (globalThis as { readonly gc?: () => void }).gc
if (gc === undefined) throw new Error("frame-bytes.run.ts: run it with --expose-gc")

// Fresh fractional doubles, as a tween's or a spring's are, read from a table so that making them allocates
// nothing: 2^20 of them, so no element sees a value twice within a block.
const TABLE_BITS = 20
const MASK = (1 << TABLE_BITS) - 1
const TABLE = new Float64Array(1 << TABLE_BITS)
let seed = 1030
for (let i = 0; i < TABLE.length; i++) {
  seed = (seed * 1103515245 + 12345) % 2147483648
  TABLE[i] = seed / 2147483648
}
const at = (n: number): number => TABLE[n & MASK]!

// The Refresh frame the gate asks for when it's written to, run by `pump` as a host would run it.
let pending: ((time: number) => void) | undefined
const frames = RefreshFrameSource.layer({
  requestFrame: (callback) => {
    pending = callback
    return 1
  },
  cancelFrame: () => {
    pending = undefined
  },
})
// A Frame loop that never ticks: each write is flushed at the Refresh frame it asked for.
const still = FrameLoop.layer.pipe(Layer.provide(TestClock.layer([])))
const runtime = ManagedRuntime.make(
  FlushGate.layer({ batch: (apply) => apply() }).pipe(Layer.provide(Layer.mergeAll(DomRenderer.layer, frames, still, AtomRegistry.layer))),
)
const gate = runtime.runSync(Effect.gen(function* () {
  return yield* FlushGate.FlushGate
}))

// What the stand-in elements were last given, kept so no write is dead code.
let drawn: unknown = undefined
/** An element's style as the DOM's renderer writes it: `setProperty`, and the value before its first write. */
class Style {
  setProperty(_name: string, value: string): void {
    drawn = value
  }
  getPropertyValue(_name: string): string {
    return ""
  }
}

/** A case: what each element's values start as, and how a frame moves them in place. */
interface Case {
  readonly start: () => Record<string, unknown>
  readonly move: (values: Record<string, unknown>, n: number) => void
}

/** A layout projection whose box moves and scales each frame, with no tree scale. */
const projectionOf = (): Projection.Value => ({
  delta: { x: { translate: 0, scale: 1, origin: 0.5, originPoint: 0 }, y: { translate: 0, scale: 1, origin: 0.5, originPoint: 0 } },
  treeScale: { x: 1, y: 1 },
})

const CASES: Record<string, Case> = {
  opacity: {
    start: () => ({ opacity: 0.5 }),
    move: (values, n) => {
      values.opacity = at(n)
    },
  },
  opacityXY: {
    start: () => ({ opacity: 0.5, x: 0.5, y: 0.5 }),
    move: (values, n) => {
      values.opacity = at(n)
      values.x = at(n + 1) * 100
      values.y = at(n + 2) * 100
    },
  },
  projection: {
    start: () => ({ [Projection.KEY]: projectionOf() }),
    move: (values, n) => {
      const delta = (values[Projection.KEY] as { delta: { x: { translate: number; scale: number }; y: { translate: number; scale: number } } }).delta
      delta.x.translate = at(n) * 100
      delta.y.translate = at(n + 1) * 100
      delta.x.scale = 0.5 + at(n + 2)
      delta.y.scale = 0.5 + at(n + 3)
    },
  },
}

/** Per element per frame, the median of the blocks', and the lowest and highest. */
const measure = (name: string, { start, move }: Case): { readonly bytes: number; readonly lowest: number; readonly highest: number } => {
  const ids = Array.from({ length: ELEMENTS }, (_, i) => `${name}-${i}`)
  // Each element's values, written to the gate each frame and moved in place: a binding's writes allocate
  // nothing here, so what the heap grows by is the gate's and the renderer's.
  const values = ids.map(() => start())
  const unregisters = ids.map((id) => gate.register(id, { target: { style: new Style() } }))
  let frame = 0
  const pump = (count: number): void => {
    for (let f = 0; f < count; f++) {
      const base = frame * ELEMENTS * 4
      for (let e = 0; e < ELEMENTS; e++) {
        move(values[e]!, base + e * 4)
        gate.write(ids[e]!, values[e]!)
      }
      const flush = pending
      pending = undefined
      if (flush !== undefined) flush(frame * 16)
      frame++
    }
  }
  pump(WARM_UP)
  const perFrame: Array<number> = []
  for (let block = 0; block < BLOCKS; block++) {
    gc()
    const before = process.memoryUsage().heapUsed
    pump(FRAMES)
    perFrame.push((process.memoryUsage().heapUsed - before) / FRAMES / ELEMENTS)
  }
  for (const unregister of unregisters) unregister()
  perFrame.sort((a, b) => a - b)
  return { bytes: perFrame[Math.floor(BLOCKS / 2)]!, lowest: perFrame[0]!, highest: perFrame[BLOCKS - 1]! }
}

const measured = Object.fromEntries(Object.entries(CASES).map(([name, given]) => [name, measure(name, given)]))
await runtime.dispose()
if (drawn === undefined) throw new Error("frame-bytes.run.ts: nothing was drawn")
console.log(JSON.stringify(measured))
