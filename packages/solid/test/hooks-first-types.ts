// The hooks-first probe's types-only experiment (probe: hooks-first): the two type checks the
// prototype's loose types leave out, declared here with no implementation, to see whether each can
// be written and what it costs the checker. Not a test file: `tsc -p tsconfig.test.json` checks it.
//
// - T1: `read`'s keys and values typed across several parts, a `createPart(fn)`'s config among them.
// - T2: a follower's variant names checked against the names its leader hands down.
// - T3: the built `createPart`, given a config, checks it where it's written. Not an experiment: it's
//   the hook's own types, kept here beside the other two.
//
// Both hold: every `@ts-expect-error` below is an error the types give, and the lines without one
// check. What they cost is measured apart, on a file of many wards (the findings' types section).
import type { Accessor } from "solid-js"
import { createReorder, type HookWard, type PresenceProps } from "../src/hooks/index.ts"
import { createPart, type Followers } from "../src/hooks/part.ts"
import type { Ward, WardConfig } from "../src/ward.tsx"
import type { WardKey, WardValueOf } from "../src/ward-keys.ts"

/** A part's config: a ward's, with the hooks' keys. `follow` is typed loosely here and checked below. */
type TypedPartConfig = Omit<WardConfig, "variants"> & {
  readonly variants?: Readonly<Record<string, object>>
  readonly follow?: TypedWard<any>
  readonly show?: Accessor<boolean>
  readonly followers?: Followers
}

/** A `createPart(fn)` that keeps its config's type. */
interface TypedFunctionPart<C> {
  readonly config?: C
}

/** `P`'s config: a `createPart(fn)`'s, or the part itself. */
type ConfigOf<P> = P extends TypedFunctionPart<infer C> ? C : P

type Intersect<U> = (U extends unknown ? (u: U) => void : never) extends (i: infer I) => void ? I : never

/** Every part's config as one: a key in several parts has every part's values. */
type Joined<P extends ReadonlyArray<unknown>> = Intersect<ConfigOf<P[number]>>

/** A ward made of parts `P`: its `read` typed by them all, and its config kept for a follower to read. */
type TypedWard<J> = Omit<Ward, "read"> & {
  readonly read: <K extends WardKey<J>>(key: K) => Accessor<WardValueOf<J, K & string>>
  readonly mounted: Accessor<boolean>
  readonly joined?: J
}

/** The names a variant prop names. */
type LabelsOf<V> = V extends string ? V : V extends ReadonlyArray<infer N> ? (N extends string ? N : never) : never

/** The names a leader hands down: its variants', and every name its own props name. */
type NamesOf<C> =
  | (C extends { readonly variants?: infer V } ? keyof V & string : never)
  | LabelsOf<C extends { readonly initial?: infer V } ? V : never>
  | LabelsOf<C extends { readonly animate?: infer V } ? V : never>
  | LabelsOf<C extends { readonly exit?: infer V } ? V : never>
  | LabelsOf<C extends { readonly whileHover?: infer V } ? V : never>
  | LabelsOf<C extends { readonly whileTap?: infer V } ? V : never>
  | LabelsOf<C extends { readonly whileFocus?: infer V } ? V : never>
  | LabelsOf<C extends { readonly whileInView?: infer V } ? V : never>
  | LabelsOf<C extends { readonly whileDrag?: infer V } ? V : never>

/** The config of the ward `P` follows; `never` when it follows none. */
type LeaderOf<P extends ReadonlyArray<unknown>> = Joined<P> extends { readonly follow: TypedWard<infer L> } ? L : never

/** A name its leader doesn't hand down, as the error reads. */
type NotALeaderName<N> = `"${N & string}" is not a name this ward's leader hands down`

/** `V`'s names checked against `Names`: a name outside them is the error's words, where its target was. */
type CheckedVariants<V, Names> = { readonly [N in keyof V]: N extends Names ? V[N] : NotALeaderName<N> }

/** One part, its variants' names checked: the part itself when every name is its leader's. */
type CheckedPart<Part, Names> = Part extends { readonly variants: infer V } ? Omit<Part, "variants"> & { readonly variants: CheckedVariants<V, Names> } : Part

/** `P` with each variant's name checked against its leader's names; itself, with no leader. */
type Following<P extends ReadonlyArray<unknown>> = [LeaderOf<P>] extends [never] ? P : { readonly [I in keyof P]: CheckedPart<P[I], NamesOf<LeaderOf<P>>> }

export declare const typedPart: <const C extends TypedPartConfig>(make: (ward: Ward) => C) => TypedFunctionPart<C>
export declare const typedWard: <const P extends ReadonlyArray<TypedPartConfig | TypedFunctionPart<TypedPartConfig>>>(...parts: P & Following<P>) => TypedWard<Joined<P>>

// T1: `read` across parts.
const fade = { initial: { opacity: 0 }, animate: { opacity: 1 } } as const
const card = typedWard(
  fade,
  { whileHover: { y: -4 } },
  typedPart(() => ({ drag: "x", whileTap: { scale: 0.97 } })),
)
export const opacity: Accessor<number | undefined> = card.read("opacity")
export const y: Accessor<number | undefined> = card.read("y")
export const scale: Accessor<number | undefined> = card.read("scale")
// A key no part animates is still accepted, as on a ward today: its value is a number or a string.
export const other: Accessor<number | string | undefined> = card.read("--glow")
// @ts-expect-error `opacity` is a number across the parts, not a string.
export const wrong: Accessor<string> = card.read("opacity")

// T2: a follower's names against its leader's.
const leader = typedWard({ initial: "rest", animate: "rest", whileHover: "hover", variants: { rest: { y: 0 }, press: { scale: 0.98 } } })
// Its leader's variants' names, and a name its leader's props name with no variant of its own.
export const follower = typedWard({ follow: leader, variants: { rest: { x: 0 }, hover: { x: 4 }, press: { x: 1 } } })
// @ts-expect-error "hovr" is not a name this ward's leader hands down.
export const misspelt = typedWard({ follow: leader, variants: { rest: { x: 0 }, hovr: { x: 4 } } })
// A ward that follows none takes any names.
export const alone = typedWard({ variants: { anything: { x: 0 } } })
// A follower's own name, for its own gesture, needs its leader to name it too: the check can't tell a
// gesture's own name from a misspelt one. A real version would let a follower's own props name theirs.
// @ts-expect-error "pressed" is the follower's own, which this check doesn't allow for.
export const own = typedWard({ follow: leader, whileTap: "pressed", variants: { rest: { x: 0 }, pressed: { x: 1 } } })

// T3: `createPart` given a config. A literal keeps its type with no `as const`.
export const springy = createPart({ transition: { type: "spring", stiffness: 400, damping: 28 } })
// @ts-expect-error `animte` is no key of a part: the error is here, not where a ward takes it.
export const misspeltKey = createPart({ animte: { opacity: 1 } })
// @ts-expect-error a transition's `type` is one of its own names.
export const misspeltType = createPart({ transition: { type: "sprong", stiffness: 400 } })
// A function part's config is checked the same way.
// @ts-expect-error `animte` again, in what a function part returns.
export const misspeltReturn = createPart(() => ({ animte: { opacity: 1 } }))

// T4: the built `<Presence>`'s props, and a hook ward's exits. As T3, the hooks' own types.
export const pops: PresenceProps = { pop: "bottom-right", enter: false }
export const waits: PresenceProps = { wait: true }
// @ts-expect-error a boundary pops or waits, not both.
export const both: PresenceProps = { pop: true, wait: true }
// @ts-expect-error `enter` only says there's no entrance: with one, leave it out.
export const enters: PresenceProps = { enter: true }
declare const shown: HookWard
export const gone: Promise<undefined> = shown.next("exitComplete")
// A ward's other events are still its own.
export const landed = shown.next("settled")
// @ts-expect-error "exitComplet" is neither an exit's name nor a ward's event.
export const misspeltExit = shown.next("exitComplet")

// T5: the built `createReorder`: its rows carry the list's items, and its group its own events.
declare const pieces: Accessor<ReadonlyArray<{ readonly id: string }>>
const reordered = createReorder({ each: pieces, onReorder: (next: ReadonlyArray<{ readonly id: string }>) => void next }, { whileDrag: { scale: 1.03 } })
export const firstPiece: { readonly id: string } | undefined = reordered.rows()[0]?.item
export const dropped = reordered.next("reorderEnd")
// @ts-expect-error a list its visitor reorders has somewhere to tell the new order: `onReorder`.
export const untold = createReorder({ each: pieces })
// @ts-expect-error "reorderEnded" is no event of a Reorder group's.
export const misspeltReorder = reordered.next("reorderEnded")

// T6: a hook ward's `ready`, beside its exits and a ward's own events: awaited, or a memo for an effect.
export const arrived: Promise<undefined> = shown.next("ready")
export const whenArrived: Accessor<undefined> = shown.when("ready")
// It happens once, so there's nothing to loop over: `each` isn't offered it.
// @ts-expect-error "ready" is `next`'s and `when`'s.
export const eachArrival = shown.each("ready")
// @ts-expect-error "redy" is no event of a ward's.
export const misspeltReady = shown.when("redy")

// T7: a hook ward's reads: its gestures and its motion as accessors, by the names the owner chose.
export const over: Accessor<boolean> = shown.hovering
export const reads: ReadonlyArray<boolean> = [shown.hovering(), shown.pressing(), shown.dragging(), shown.viewing(), shown.focusing(), shown.animating()]
// @ts-expect-error a ward's in-view read is `viewing`.
export const inView = shown.inView
// @ts-expect-error and its focus read is `focusing`.
export const focused = shown.focused
// The ward a function part is handed has them too.
export const dimsOnHover = createPart((ward) => ({ animate: () => ({ opacity: [1, 0.5][Number(ward.hovering())] as number }) }))
// @ts-expect-error by the same names.
export const dimsInView = createPart((ward) => ({ animate: () => ({ opacity: Number(ward.inView()) }) }))
