// A ward as a subject's types (the 3.0 bar's Q4): wherever Wardic takes an element to animate, its types
// take a hook ward too. Not a test file: `tsc -p tsconfig.test.json` checks it, every `@ts-expect-error`
// below an error the types give, and the lines without one checking.
//
// - WT1: `animate(ward, target)` takes a ward, and a `createWards` row.
// - WT2: a sequence's step takes a ward, `[ward, target]` and `[ward, target, options]`, beside the others.
// - WT3: `createScroll`'s `target` takes a ward, and its `container` doesn't.
// - WT4: a misspelt key in a ward's target is an error, at the call and in a step.
import { createAnimate, createScroll, type WardicAnimationSequence } from "../src/index.tsx"
import { createWard, createWards } from "../src/hooks/index.ts"

const card = createWard()
const shown = createWard({ show: () => true })
const rows = createWards(() => ["a", "b"])
const [, animate] = createAnimate()

export const runsAWard = animate(card, { x: 100 }, { duration: 0.3 })
export const runsAShownWard = animate(shown, { x: [0, 8, -8, 0] })
export const runsARow = animate(rows()[0]!, { opacity: 0 })

const steps: WardicAnimationSequence = [
  [card, { x: 100 }],
  [rows()[1]!, { opacity: [0, 1] }, { at: "<" }],
  ["li", { y: 0 }],
  [(value: number) => void value, [0, 1]],
]
export const playsSteps = animate(steps)
export const playsInline = animate([[card, { scale: 1.1 }], [card, { scale: 1 }, { duration: 0.2 }]])

export const scrollsAWard = createScroll({ target: card })
// @ts-expect-error a ward is a target, not a container: the scrolling element is the app's.
export const scrollsInAWard = createScroll({ container: card })

// @ts-expect-error a misspelt key in a ward's target.
export const misspelt = animate(card, { opactiy: 1 })
// @ts-expect-error a misspelt key in a ward's step.
export const misspeltStep = animate([[card, { opactiy: 1 }]])
