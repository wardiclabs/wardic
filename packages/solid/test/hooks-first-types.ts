// The hooks-first probe's types-only experiment (probe: hooks-first): the two type checks the
// prototype's loose types leave out, declared here with no implementation, to see whether each can
// be written and what it costs the checker. Not a test file: `tsc -p tsconfig.test.json` checks it.
//
// - T1: `read`'s keys and values typed across several runes, a `createRune(fn)`'s config among them.
// - T2: a follower's variant names checked against the names its leader hands down.
// - T3: the built `createRune`, given a config, checks it where it's written. Not an experiment: it's
//   the hook's own types, kept here beside the other two.
//
// Both hold: every `@ts-expect-error` below is an error the types give, and the lines without one
// check. What they cost is measured apart, on a file of many wards (the findings' types section).
import type { Accessor } from "solid-js"
import { createReorder, createWard, createWards, type HookWard, type PresenceProps, type RowRune } from "../src/hooks/index.ts"
import { createRune, type Followers, type Rune, type RuneConfig } from "../src/hooks/rune.ts"
import type { stageHooksOf, StageRune } from "../src/hooks/stage.ts"
import type { StageSubject } from "../src/stage.ts"
import type { Ward, WardConfig } from "../src/ward.tsx"
import type { WardKey, WardValueOf } from "../src/ward-keys.ts"

// A scene's own key, for T8, as an Environment adds its own: `@wardic/three/solid`'s is this one, a plane.
declare module "@wardic/solid" {
  interface StageDragConfig {
    readonly dragPlane?: "ground" | "wall" | undefined
  }
}

/** A rune's config: a ward's, with the hooks' keys. `follow` is typed loosely here and checked below. */
type TypedRuneConfig = Omit<WardConfig, "variants"> & {
  readonly variants?: Readonly<Record<string, object>>
  readonly follow?: TypedWard<any>
  readonly show?: Accessor<boolean>
  readonly followers?: Followers
}

/** A `createRune(fn)` that keeps its config's type. */
interface TypedFunctionRune<C> {
  readonly config?: C
}

/** `P`'s config: a `createRune(fn)`'s, or the rune itself. */
type ConfigOf<P> = P extends TypedFunctionRune<infer C> ? C : P

type Intersect<U> = (U extends unknown ? (u: U) => void : never) extends (i: infer I) => void ? I : never

/** Every rune's config as one: a key in several runes has every rune's values. */
type Joined<P extends ReadonlyArray<unknown>> = Intersect<ConfigOf<P[number]>>

/** A ward made of runes `P`: its `read` typed by them all, and its config kept for a follower to read. */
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

/** One rune, its variants' names checked: the rune itself when every name is its leader's. */
type CheckedRune<Rune, Names> = Rune extends { readonly variants: infer V } ? Omit<Rune, "variants"> & { readonly variants: CheckedVariants<V, Names> } : Rune

/** `P` with each variant's name checked against its leader's names; itself, with no leader. */
type Following<P extends ReadonlyArray<unknown>> = [LeaderOf<P>] extends [never] ? P : { readonly [I in keyof P]: CheckedRune<P[I], NamesOf<LeaderOf<P>>> }

export declare const typedRune: <const C extends TypedRuneConfig>(make: (ward: Ward) => C) => TypedFunctionRune<C>
export declare const typedWard: <const P extends ReadonlyArray<TypedRuneConfig | TypedFunctionRune<TypedRuneConfig>>>(...runes: P & Following<P>) => TypedWard<Joined<P>>

// T1: `read` across runes.
const fade = { initial: { opacity: 0 }, animate: { opacity: 1 } } as const
const card = typedWard(
  fade,
  { whileHover: { y: -4 } },
  typedRune(() => ({ drag: "x", whileTap: { scale: 0.97 } })),
)
export const opacity: Accessor<number | undefined> = card.read("opacity")
export const y: Accessor<number | undefined> = card.read("y")
export const scale: Accessor<number | undefined> = card.read("scale")
// A key no rune animates is still accepted, as on a ward today: its value is a number or a string.
export const other: Accessor<number | string | undefined> = card.read("--glow")
// @ts-expect-error `opacity` is a number across the runes, not a string.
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

// T3: `createRune` given a config. A literal keeps its type with no `as const`.
export const springy = createRune({ transition: { type: "spring", stiffness: 400, damping: 28 } })
// @ts-expect-error `animte` is no key of a rune: the error is here, not where a ward takes it.
export const misspeltKey = createRune({ animte: { opacity: 1 } })
// @ts-expect-error a transition's `type` is one of its own names.
export const misspeltType = createRune({ transition: { type: "sprong", stiffness: 400 } })
// A function rune's config is checked the same way.
// @ts-expect-error `animte` again, in what a function rune returns.
export const misspeltReturn = createRune(() => ({ animte: { opacity: 1 } }))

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
// The ward a function rune is handed has them too.
export const dimsOnHover = createRune((ward) => ({ animate: () => ({ opacity: [1, 0.5][Number(ward.hovering())] as number }) }))
// @ts-expect-error by the same names.
export const dimsInView = createRune((ward) => ({ animate: () => ({ opacity: Number(ward.inView()) }) }))

// T8: a rune's keys: Wardic's own, which every Environment's ward takes some of, and each Environment's.
// Where a line says what a type is, the annotation is the claim: `typeOf<T>()` has to be it, not only take it.
declare const typeOf: <T>() => T
// A rune's type is the keys it has and no others, each as a rune types it, a literal still with no
// `as const`. (It was the literal's own type at first, which lost the check inside a key's value, below.)
const lifts = createRune({ whileHover: { y: -4 }, transition: { type: "spring", stiffness: 400, damping: 28 } })
export const liftsKeys: "whileHover" | "transition" = "whileHover" as keyof typeof lifts
export const liftsType: Pick<RuneConfig, "whileHover" | "transition"> = lifts
export const liftsTypeBack: typeof lifts = typeOf<Pick<RuneConfig, "whileHover" | "transition">>()
// @ts-expect-error it has no `animate`, so its type has none.
export const liftsAnimate = lifts.animate
// A misspelt key is still an error where the rune is written, beside keys that are a rune's.
// @ts-expect-error `animte` is no key of a rune's.
export const misspeltBeside = createRune({ whileHover: { y: -4 }, animte: { opacity: 1 } })
// And inside a key's value, as it was: a key a transition, a target or `followers` doesn't have.
// @ts-expect-error `stiffnes` is no key of a spring's.
export const misspeltInTransition = createRune({ transition: { type: "spring", stiffnes: 400 } })
// @ts-expect-error `opactiy` is no value a target animates.
export const misspeltInTarget = createRune({ animate: { opacity: 1, opactiy: 0 } })
// @ts-expect-error `staggr` is no key of `followers`.
export const misspeltInFollowers = createRune({ followers: { staggr: 2 } })
// @ts-expect-error and the same in a rune written in a ward's own call.
export const misspeltInACall = createWard(lifts, { transition: { type: "spring", stiffnes: 400 } })
// A rune of Wardic's keys alone fits every Environment's ward, whichever `createRune` wrote it: one a
// scene's wrote fits the page, and one the page's wrote fits a scene.
declare const scene: ReturnType<typeof stageHooksOf>
declare const crate: StageSubject
const fades = scene.createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })
export const fadesOnThePage: HookWard = createWard(fades, lifts)
export const fadesInAScene: HookWard = scene.createWard(crate, fades, lifts)
// A key that's only the page's is an error at the scene's `createWard` that takes it, and the error
// names the key: alone, beside keys a scene's ward does take, and written in the call.
const popsOut = createRune({ pop: true })
const popsAndFades = createRune({ pop: "bottom-right", exit: { opacity: 0 } })
// @ts-expect-error "pop" isn't a key a ward on a Stage takes.
export const popsInAScene = scene.createWard(crate, popsOut)
// @ts-expect-error nor beside `exit`, which is one.
export const popsAndFadesInAScene = scene.createWard(crate, fades, popsAndFades)
// @ts-expect-error nor in a rune written there.
export const popsWrittenThere = scene.createWard(crate, { pop: true, exit: { opacity: 0 } })
// @ts-expect-error nor with its Subject given as a rune's.
export const popsBySubject = scene.createWard({ subject: crate }, popsAndFades)
// @ts-expect-error and a scene's own `createRune` says so where the rune is written.
export const popsAsASceneRune = scene.createRune({ pop: true, exit: { opacity: 0 } })
// @ts-expect-error as it does for a key misspelt inside a key's value.
export const misspeltInASceneRune = scene.createRune({ transition: { type: "spring", stiffnes: 400 } })
// The keys a scene's ward has nothing for are errors where they're given, each one.
// @ts-expect-error a scene tells of no focus.
export const focusInAScene = scene.createWard(crate, createRune({ whileFocus: { scale: 1.1 }, animate: { opacity: 1 } }))
// @ts-expect-error nor of what's in view.
export const viewInAScene = scene.createWard(crate, createRune({ whileInView: { opacity: 1 }, animate: { opacity: 1 } }))
// @ts-expect-error its variants pass down its graph, so it follows no ward.
export const followInAScene = scene.createWard(crate, createRune({ follow: shown, animate: { opacity: 1 } }))
// @ts-expect-error and times no followers.
export const followersInAScene = scene.createWard(crate, createRune({ followers: { stagger: 0.1 }, animate: { opacity: 1 } }))
// A ward on a Stage is given something: with nothing, it has no Subject.
// @ts-expect-error no Subject, and no rune to give one.
export const nothingInAScene = scene.createWard()
// A rune with no keys fits both, as one of Wardic's keys does.
const saysNothing = createRune({})
export const nothingFits: ReadonlyArray<HookWard> = [createWard(saysNothing), scene.createWard(crate, saysNothing)]
// What the error says, read off the hook's own type for that rune: the key, and whose ward it isn't.
export const whyNotPop: '"pop" isn\'t a key a ward on a Stage takes' = typeOf<Required<Parameters<typeof scene.createWard<[StageSubject, typeof popsOut]>>[1]>["pop"]>()
// What a scene's ward does take still checks, its Subject first or a rune's.
export const fadesBySubject: HookWard = scene.createWard({ subject: crate }, fades, { transition: { type: "spring", stiffness: 300 } })
// An accessor of its Subject is a rune's `subject`: given first, the hooks would read it as a rune.
export const fadesByAccessor: HookWard = scene.createWard({ subject: () => crate }, fades)
// @ts-expect-error so its types take a Subject first, and no accessor of one.
export const accessorFirst = scene.createWard(() => crate, fades)
// A function rune is the page's: a Stage's ward carries none, and its types say so where one is given.
// @ts-expect-error a function rune isn't carried on a Stage.
export const dimsInAScene = scene.createWard(crate, dimsOnHover)
export const whyNotDims: "a function rune (`createRune(fn)`) isn't carried on a Stage" = typeOf<Parameters<typeof scene.createWard<[StageSubject, typeof dimsOnHover]>>[1]>()
// @ts-expect-error and a scene's `createRune` takes a config, never a function of its ward.
export const dimsAsASceneRune = scene.createRune(() => ({ animate: { opacity: 1 } }))
// A scene's rows are a scene's runes too: its list and its presence take what its ward takes.
declare const crates: Accessor<ReadonlyArray<StageSubject>>
export const deepRows = scene.createWards(crates, (row) => ({ subject: row.item, drag: "z" }), fades)
export const deepOne = scene.createPresence(() => crate, { subject: crate, drag: "z" }, fades)
// @ts-expect-error `pop` is no key of a scene's row.
export const poppedRows = scene.createWards(crates, (row) => ({ subject: row.item }), { pop: true })
// @ts-expect-error and a row carries no function rune.
export const dimmedRows = scene.createWards(crates, (row) => ({ subject: row.item }), dimsOnHover)
// @ts-expect-error nor does its presence.
export const dimmedOne = scene.createPresence(() => crate, { subject: crate }, dimsOnHover)
// A key that's only a scene's is an error at the page's `createWard` that takes it, the same way.
const onTheGround = scene.createRune({ dragPlane: "ground" })
const dragsOnTheGround = scene.createRune({ drag: true, dragPlane: "ground", whileDrag: { scale: 1.1 } })
// @ts-expect-error "dragPlane" isn't a key a ward on the page takes.
export const groundOnThePage = createWard(onTheGround)
// @ts-expect-error nor beside `drag` and `whileDrag`, which are.
export const dragsOnThePage = createWard(lifts, dragsOnTheGround)
// `drag` is each Environment's own key, by one name. In a Stage's rune it's a Stage's, which has a
// `z`, so the page doesn't take that rune whatever axis it gives; in the page's, a Stage does.
const dragsDeep = scene.createRune({ drag: "z", whileDrag: { scale: 1.1 } })
// @ts-expect-error `"z"` is no axis of the page's drag.
export const deepOnThePage = createWard(dragsDeep)
// @ts-expect-error nor is a Stage's `drag: "x"` the page's, its type being a Stage's drag.
export const stageDragOnThePage = createWard(scene.createRune({ drag: "x" }))
export const pageDragInAScene: HookWard = scene.createWard(crate, createRune({ drag: "x" }))
// Not yet: what a target may animate is still the page's on a Stage, an element's `width` among it.
// The value names are split in the step after `ref`, and this line is an error from then.
export const widthInAScene: HookWard = scene.createWard(crate, { animate: { width: 100 } })
// A bare function is still no rune, as it wasn't: a rune is a config, or `createRune(fn)`.
// @ts-expect-error a function isn't a config.
export const bareFunction = createWard(() => ({ animate: { opacity: 1 } }))
export const whyNotBare: "a function isn't a config" = typeOf<Parameters<typeof createWard<[() => { animate: { opacity: number } }]>>[0]>()
// A hook of an app's own passes runes on, taken as `Rune`: one, many, or either of two. (Taken as a
// type parameter, `<P extends Rune>(rune: P)`, it can't: the checker doesn't know that rune's keys yet.)
export const passesOne = (rune: Rune): HookWard => createWard(lifts, rune)
export const passesConfig = (rune: RuneConfig): HookWard => createWard(lifts, rune)
export const passesMany = (...runes: ReadonlyArray<Rune>): HookWard => createWard(lifts, ...runes)
declare const oneOrTheOther: typeof lifts | typeof popsAndFades
export const passesEither: HookWard = createWard(oneOrTheOther)
export const passesNone: ReadonlyArray<HookWard> = [createWard(), createWard({})]
// The page's own runes are taken as they were: a rune with its keys, a function rune, one written there.
export const asBefore: HookWard = createWard(lifts, popsAndFades, dimsOnHover, { layout: true, transition: { type: "spring", stiffness: 300 }, onUpdate: (latest) => void latest })

// T9: a list's runes are checked key by key, as a ward's are: a rune kept in a constant, one written
// in the call, and what a function of the row gives.
// A Stage's rows: one of the page's keys beside keys a Stage takes, which passed while a row's rune was
// one plain type.
declare const tab: Accessor<{ readonly id: string } | undefined>
// @ts-expect-error "pop" isn't a key a ward on a Stage takes.
export const poppedConstantRows = scene.createWards(crates, (row) => ({ subject: row.item }), popsAndFades)
// @ts-expect-error nor `follow`, which compiled beside `animate` and then threw as each row's ward was made.
export const followingRows = scene.createWards(crates, (row) => ({ subject: row.item }), createRune({ follow: shown, animate: { opacity: 1 } }))
// @ts-expect-error nor in what a function of the row gives, beside its Subject.
export const poppedByRow = scene.createWards(crates, (row) => ({ subject: row.item, pop: true }))
// @ts-expect-error and a function rune is still no row's on a Stage, given by a function as it is given as it is.
export const dimmedByRow = scene.createWards(crates, (row) => ({ subject: row.item }), () => dimsOnHover)
// What the error says, read off the hook's own type as a ward's is: the key, and whose ward it isn't.
export const whyNotPoppedRows: '"pop" isn\'t a key a ward on a Stage takes' = typeOf<Required<Parameters<typeof scene.createWards<StageSubject, [typeof popsAndFades]>>[1]>["pop"]>()
// A Stage's presence takes a row's runes, checked the same way.
// @ts-expect-error "pop" again, in a constant.
export const poppedOne = scene.createPresence(() => crate, { subject: crate }, popsAndFades)
// @ts-expect-error and in what a function of the row gives.
export const poppedOneByRow = scene.createPresence(() => crate, (row) => ({ subject: row.item, pop: true }))
// The page's rows: one of a Stage's keys beside keys the page takes.
const groundedAndScaled = scene.createRune({ dragPlane: "ground", whileDrag: { scale: 1.1 } })
// @ts-expect-error "dragPlane" isn't a key a ward on the page takes.
export const groundedRows = createWards(pieces, groundedAndScaled)
// @ts-expect-error nor in what a function of the row gives.
export const groundedByRow = createWards(pieces, (row) => ({ dragPlane: "ground", custom: row.index() }))
// @ts-expect-error nor over one value.
export const groundedValueRows = createWards({ value: tab }, groundedAndScaled)
// @ts-expect-error nor in a list its visitor reorders.
export const groundedReorder = createReorder({ each: pieces, onReorder: (next: ReadonlyArray<{ readonly id: string }>) => void next }, groundedAndScaled)
export const whyNotGroundedRows: '"dragPlane" isn\'t a key a ward on the page takes' = typeOf<Required<Parameters<typeof createWards<{ readonly id: string }, [typeof groundedAndScaled]>>[1]>["dragPlane"]>()
// A misspelt key in what a function of the row gives is an error too, beside keys that are a rune's:
// with one plain type for a row's rune, only a rune with no key of a rune's at all was.
// @ts-expect-error `animte` is no key of a rune's.
export const misspeltByRow = createWards(pieces, (row) => ({ animte: { opacity: 1 }, custom: row.index() }))
// Not caught: a key misspelt inside a key's value, in what a function gives. The checker has no
// error for what's extra inside a returned literal. Written in the call, or in a `createRune`, it is one.
export const misspeltInsideByRow = createWards(pieces, (row) => ({ transition: { type: "spring", stiffnes: 400 }, custom: row.index() }))
// @ts-expect-error `stiffnes` is no key of a spring's.
export const misspeltInsideARow = createWards(pieces, { transition: { type: "spring", stiffnes: 400 } })
// @ts-expect-error and what's no object is still no rune.
export const numberedRows = createWards(pieces, 5)
// What a list takes, it takes as it did: a rune with its keys, a function rune, a function of the row
// that gives either, and one written there. Its rows carry the list's items.
export const pageRows = createWards(pieces, lifts, popsAndFades, dimsOnHover, (row) => ({ custom: row.item.id, layout: true }), () => dimsOnHover, { transition: { type: "spring", stiffness: 300 } })
export const firstRow: { readonly id: string } | undefined = pageRows()[0]?.item
export const keyedRows = createWards({ each: pieces, key: (piece) => piece.id, initial: false }, lifts)
// Over one value its rows carry the value when there is one, and so does what it's matched by.
export const valueRows = createWards({ value: tab, key: (now) => now.id, initial: false }, lifts, (row) => ({ custom: row.item.id }))
export const valueRowItem: { readonly id: string } = typeOf<ReturnType<typeof valueRows>[number]["item"]>()
export const sceneRows = scene.createWards(crates, (row) => ({ subject: row.item, drag: "z" }), lifts, fades, { whileHover: { scale: 1.1 } })
// A hook of an app's own passes a list's runes on, taken as `RowRune`.
export const passesRowsOn = (...runes: ReadonlyArray<RowRune<{ readonly id: string }>>): Accessor<ReadonlyArray<HookWard>> => createWards(pieces, ...runes)

// T10: a rune's `ref`: handed its Subject, which each Environment types as its own, and returning
// nothing or its cleanup.
declare const close: () => void
// On the page a Subject is an element, with no annotation: a rune written in a constant, one written
// in the call, and one a function of the row gives.
const closesOnEscape = createRune({
  ref: (subject) => {
    const onKey = (event: KeyboardEvent): void => void (event.key === "Escape" && close())
    subject.addEventListener("keydown", onKey)
    return () => subject.removeEventListener("keydown", onKey)
  },
})
type RefOf<Subject> = ((subject: Subject) => void | (() => void)) | undefined
export const pageRef: RefOf<HTMLElement> = typeOf<RuneConfig["ref"]>()
export const pageRefBack: RuneConfig["ref"] = typeOf<RefOf<HTMLElement>>()
export const closes: HookWard = createWard(lifts, closesOnEscape, { ref: (subject) => void subject.focus() })
// What a row's `ref` needs of its item is read in the row's function, which a list calls untracked:
// read as the `ref` runs, it's read once all the same, and Solid says so.
export const rowRefs = createWards(pieces, (row) => {
  const id = row.item.id
  return { ref: (subject) => void subject.setAttribute("data-piece", id) }
})
// A function rune's config has one too: its body is the setup, once for its ward, and its `ref` the
// half for each Subject.
export const marksItsSubjects = createRune(() => {
  const marked: Array<HTMLElement> = []
  return { ref: (subject) => void marked.push(subject) }
})
// On a Stage it's the Stage's Subject.
declare const spin: (subject: StageSubject) => void
export const stageRef: RefOf<StageSubject> = typeOf<StageRune["ref"]>()
export const stageRefBack: StageRune["ref"] = typeOf<RefOf<StageSubject>>()
const spins = scene.createRune({ ref: (subject) => spin(subject) })
export const spinsInAScene: HookWard = scene.createWard(crate, spins, fades, { ref: (subject) => spin(subject) })
export const sceneRowRefs = scene.createWards(crates, (row) => ({ subject: row.item, ref: (subject) => spin(subject) }))
// A rune's `ref` is its Environment's: one written for an element isn't a Stage's, nor a Stage's the page's.
// @ts-expect-error a Stage's Subject is no element.
export const closesInAScene = scene.createWard(crate, closesOnEscape)
// @ts-expect-error nor in a Stage's row.
export const closesInASceneRow = scene.createWards(crates, (row) => ({ subject: row.item }), closesOnEscape)
// @ts-expect-error and an element is no Subject of a Stage's.
export const spinsOnThePage = createWard(spins)
// What it returns is nothing, or the function that undoes it.
// @ts-expect-error a number is neither.
export const returnsANumber = createRune({ ref: () => 5 })
// @ts-expect-error nor is a promise: a `ref` isn't waited for.
export const returnsAPromise = createRune({ ref: async () => undefined })
// And `ref` is a key as any other: misspelt, it's an error where the rune is written.
// @ts-expect-error `rf` is no key of a rune's.
export const misspeltRef = createRune({ rf: (subject: HTMLElement) => void subject })
