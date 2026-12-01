/**
 * `frame-bytes.test.ts`' probe (#895), run in a `node` of its own: `SUBJECTS` plain objects, each moving
 * numeric keys on a linear tween long enough that none lands, on `@wardic/object`'s runtime and on frames this
 * pumps as a host loop would. It prints what the heap grew by, per Subject per frame, as JSON.
 *
 * `case=one` (the default) moves `opacity`, `case=three` `opacity`, `x` and `y`, and `case=keyframes` `opacity`
 * through three keyframes (#1031).
 *
 * Its `node` is given `--expose-gc`, for a `gc()` before each block, and `--max-semi-space-size=256`, a young
 * generation too big to collect inside one: a block's growth is then what its frames allocated. The median
 * of `BLOCKS` blocks of `FRAMES` frames each, after a warm-up long enough for V8 to optimise the frame's code.
 */
import * as WardicObject from "@wardic/object/WardicObject"

const args = Object.fromEntries(process.argv.slice(2).map((arg) => arg.split("=") as [string, string]))
const LONG = { type: "tween", duration: 1000, ease: "linear" } as const

/** Each case's animation of one Subject. */
const CASES: Record<string, (wardic: WardicObject.WardicObject) => void> = {
  one: (wardic) => void wardic.animate({ opacity: 1 }, { opacity: 0 }, LONG),
  three: (wardic) => void wardic.animate({ opacity: 1, x: 0, y: 0 }, { opacity: 0, x: 100, y: 100 }, LONG),
  keyframes: (wardic) => void wardic.animate({ opacity: 1 }, { opacity: [1, 0.5, 0] }, LONG),
}
const start = CASES[args.case ?? "one"]
if (start === undefined) throw new Error(`frame-bytes.run.ts: no case ${args.case}`)
const SUBJECTS = 1000
const WARM_UP = 120
const BLOCKS = 20
const FRAMES = 30
const FRAME = 1000 / 60

const gc = (globalThis as { readonly gc?: () => void }).gc
if (gc === undefined) throw new Error("frame-bytes.run.ts: run it with --expose-gc")

const wardic = WardicObject.make()
for (let i = 0; i < SUBJECTS; i++) start(wardic)
// A run asks for its first frame a microtask after `animate()`.
await Promise.resolve()

const clock = { time: 0 }
const pump = (frames: number): void => {
  for (let i = 0; i < frames; i++) {
    clock.time += FRAME
    wardic.frame(clock.time)
  }
}

pump(WARM_UP)
const perFrame: Array<number> = []
for (let block = 0; block < BLOCKS; block++) {
  gc()
  const before = process.memoryUsage().heapUsed
  pump(FRAMES)
  perFrame.push((process.memoryUsage().heapUsed - before) / FRAMES / SUBJECTS)
}
perFrame.sort((a, b) => a - b)
wardic.dispose()
console.log(JSON.stringify({ bytes: perFrame[Math.floor(BLOCKS / 2)], lowest: perFrame[0], highest: perFrame[BLOCKS - 1] }))
