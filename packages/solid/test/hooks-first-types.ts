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
import { createDragControls } from "@wardic/dom/unstable/DragControls"
import { createConfigScope, createGrip, createLayoutGroup, createPresence, createPresenceScope, createReorder, createWard, createWards, type HookWard, type PresenceProps, type PresenceScope, type PresenceScopeOptions, type RowRune } from "../src/hooks/index.ts"
import type { JSX } from "@solidjs/web"
import * as CoreRune from "@wardic/core/unstable/Rune"
import { createRune, createRuneWith, type Followers, type GivenRune, type OnThePage, type AnyRune, type RuneConfig, type RuneWard } from "../src/hooks/rune.ts"
import type { SceneRuneOf, SceneRuneWithOf, SceneWard, SceneWardOf, WardFor } from "../src/hooks/scene.ts"
import type { SceneAttachOf, ScenePresenceOf, SceneWardsOf } from "../src/hooks/scene-lists.ts"
import type { StageHookWard, StageRune } from "../src/hooks/stage.ts"
import type { StageSubject } from "../src/stage.ts"
import type { AnyWard, Ward, WardConfig, WardRead } from "../src/ward.tsx"
import type { WardicMotion } from "../src/element.tsx"
import type { WardKey, WardValueOf } from "../src/ward-keys.ts"

// A scene's own key, for T8, as an Environment adds its own: `@wardic/solid/three`'s is this one, a plane.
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
type CheckedRune<R, Names> = R extends { readonly variants: infer V } ? Omit<R, "variants"> & { readonly variants: CheckedVariants<V, Names> } : R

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
// A rune `createRune` made is one a ward takes, whatever its keys: one typed by the ward's own config
// (`viewport`, `custom`, `layoutId`, `dragElastic`) as well as one that keeps what it's written as.
const views = createRune({ viewport: { once: true, amount: 0.5 } })
const keyed = createRune({ custom: 3, layoutId: "card" })
const springsBack = createRune({ dragElastic: 0.2, dragSnapToOrigin: true })
export const madeRunesTaken = createWard(views, keyed, springsBack, springy)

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
const reordered = createReorder({ each: pieces, onReorder: (next: ReadonlyArray<{ readonly id: string }>) => void next })
// Its rows the app's (probe: behaviour-runes, Q10): `createWards` of each item's behaviour.
export const firstPiece: { readonly id: string } | undefined = createWards(pieces, (row) => reordered.item(row.item), { whileDrag: { scale: 1.03 } })()[0]?.item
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
// A rune's type is the keys it has and no others, a literal still with no `as const`. A key that
// names values keeps what was written, so a ward it's given to later knows each value it names;
// every other key is as a rune types it. (The whole of it was the literal's own type at first, which
// lost the check inside a key's value, below; then every key as a rune types it, which lost the names.)
const lifts = createRune({ whileHover: { y: -4 }, transition: { type: "spring", stiffness: 400, damping: 28 }, custom: 2 })
// Its keys and no others, beside a rune's own members (`pipe`), which a ward never reads (#1124: one of core's).
export const liftsKeys: "whileHover" | "transition" | "custom" = "whileHover" as keyof CoreRune.KeysOf<typeof lifts>
export const liftsPipes: CoreRune.Rune<object> = lifts
// A spread of runes `createRune` made is a config: their own members (`pipe`), which a spread types and never
// copies, are no keys of it (#1124's PR 2; the storefront's `modal` spreads two).
export const spreadRunes: object = createRune({ ...lifts, ...createRune({ whileTap: { scale: 0.9 } }) })
// @ts-expect-error a key no ward takes is still refused beside them.
export const spreadStray: object = createRune({ ...lifts, whileHovr: { y: 1 } })
export const liftsType: Pick<RuneConfig, "whileHover" | "transition" | "custom"> = lifts
export const liftsHover: typeof lifts.whileHover = typeOf<{ y: number }>()
export const liftsHoverBack: { y: number } = lifts.whileHover
export const liftsSpring: "spring" = lifts.transition.type
export const liftsCustom: typeof lifts.custom = typeOf<RuneConfig["custom"]>()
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
// A made-up Environment's scene, wards first (the Stage API rethink): its hooks typed by its Stage, as
// `@wardic/solid/three` types its own by three's, and its Stage's `attach`, where a ward meets its Subject.
interface PropStage {
  readonly attach: SceneAttachOf<PropStage, undefined>
}
declare const scene: {
  readonly createRune: SceneRuneOf<PropStage>
  readonly createRuneWith: SceneRuneWithOf<PropStage>
  readonly createWard: SceneWardOf<PropStage>
  readonly createWards: SceneWardsOf<PropStage>
  readonly createPresence: ScenePresenceOf
}
declare const stage: PropStage
declare const crate: StageSubject
const fades = scene.createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })
export const fadesOnThePage: HookWard = createWard(fades, lifts)
export const fadesInAScene: StageHookWard = scene.createWard(fades, lifts)
stage.attach(scene.createWard(fades, lifts), crate)
// A key that's only the page's is an error at the scene's `createWard` that takes it, and the error
// names the key: alone, beside keys a scene's ward does take, and written in the call.
const popsOut = createRune({ pop: true })
const popsAndFades = createRune({ pop: "bottom-right", exit: { opacity: 0 } })
// @ts-expect-error "pop" isn't a key a ward on a Stage takes.
scene.createWard(popsOut)
// @ts-expect-error nor beside `exit`, which is one.
scene.createWard(fades, popsAndFades)
// @ts-expect-error nor in a rune written there.
scene.createWard({ pop: true, exit: { opacity: 0 } })
// A rune core joined fits as its keys do (#1124): the page takes it, and a scene refuses a page key in it.
export const joinedOnThePage: HookWard = createWard(CoreRune.join(fades, lifts))
// @ts-expect-error "pop" isn't a key a scene's ward takes, in a rune core joined either.
scene.createWard(CoreRune.join(fades, popsOut))
// @ts-expect-error a key no ward on the page takes, in a rune core made, is refused where the ward is given it.
export const strayCore = createWard(CoreRune.make({ whileHovr: { y: 1 } }))
// The page's own settings for a ward, a config scope's rune keys (the scopes round's Q23): none a Stage's.
// @ts-expect-error "skipAnimations" isn't a key a ward on a Stage takes.
scene.createWard({ skipAnimations: true })
// @ts-expect-error nor "reducedMotion".
scene.createWard({ reducedMotion: "always" })
// @ts-expect-error nor "transformPagePoint".
scene.createWard({ transformPagePoint: (point: { readonly x: number; readonly y: number }) => point })
// On the page, each is a ward's key.
export const skipsOnThePage: HookWard = createWard({ skipAnimations: true, reducedMotion: "always", transformPagePoint: (point: { readonly x: number; readonly y: number }) => point })
// A config scope and a layout group are the page's too, given as runes (the scopes round's Q23): a
// Stage's ward takes neither, though a carried rune is taken as it is.
const calm = createConfigScope({ skipAnimations: true })
const tabs = createLayoutGroup("tabs")
// @ts-expect-error a config scope is the page's.
scene.createWard(calm)
// @ts-expect-error and a layout group.
scene.createWard(fades, tabs)
export const scopedOnThePage: HookWard = createWard(calm, tabs, fades)
// @ts-expect-error nor does a scene's ward take a `subject`: its Stage gives it one, where it's attached.
scene.createWard({ subject: crate }, fades)
// @ts-expect-error and a scene's own `createRune` says so where the rune is written.
export const popsAsASceneRune = scene.createRune({ pop: true, exit: { opacity: 0 } })
// @ts-expect-error as it does for a key misspelt inside a key's value.
export const misspeltInASceneRune = scene.createRune({ transition: { type: "spring", stiffnes: 400 } })
// The keys a scene's ward has nothing for are errors where they're given, each one.
// @ts-expect-error a scene tells of no focus.
scene.createWard(createRune({ whileFocus: { scale: 1.1 }, animate: { opacity: 1 } }))
// @ts-expect-error nor of what's in view.
scene.createWard(createRune({ whileInView: { opacity: 1 }, animate: { opacity: 1 } }))
// @ts-expect-error its variants pass down its graph, so it follows no ward.
scene.createWard(createRune({ follow: shown, animate: { opacity: 1 } }))
// @ts-expect-error and times no followers.
scene.createWard(createRune({ followers: { stagger: 0.1 }, animate: { opacity: 1 } }))
// A scene's ward of no runes is a ward, as the page's is: its Stage gives it its Subject.
export const nothingInAScene: StageHookWard = scene.createWard()
// A rune with no keys fits both, as one of Wardic's keys does.
const saysNothing = createRune({})
export const nothingFits: ReadonlyArray<HookWard | StageHookWard> = [createWard(saysNothing), scene.createWard(saysNothing)]
// What the error says, read off the hook's own type for that rune: the key, and whose ward it isn't.
export const whyNotPop: '"pop" isn\'t a key a ward on a Stage takes' = typeOf<Required<Parameters<typeof scene.createWard<[typeof popsOut]>>[0]>["pop"]>()
// What a scene's ward does take still checks, beside a rune written there.
export const fadesAndSprings: StageHookWard = scene.createWard(fades, { transition: { type: "spring", stiffness: 300 } })
// Its Subject is its attach's: itself, or an accessor of it.
stage.attach(scene.createWard(fades), crate)
stage.attach(scene.createWard(fades), () => crate)
// @ts-expect-error what's attached comes first: a Subject there is neither a ward nor a list's rows.
stage.attach(crate, scene.createWard(fades))
// A function rune is made for the wards it's handed (the Stage round's Q14): the page's isn't a Stage's,
// whose `ward.drag` has `onSample` and `onPress` alone, and its types say so where one is given.
// @ts-expect-error the page's function rune isn't a Stage's.
scene.createWard(dimsOnHover)
export const whyNotDims: "a ward on a Stage takes no function rune made for a ward on the page" = typeOf<Parameters<typeof scene.createWard<[typeof dimsOnHover]>>[0]>()
// A scene's `createRune` makes a Stage's, handed a Stage's ward, which its ward and its rows take.
const dimsInSceneRune = scene.createRune((ward) => ({ animate: () => ({ opacity: [1, 0.5][Number(ward.hovering())] as number }) }))
export const sceneDims: StageHookWard = scene.createWard(dimsInSceneRune)
export const dragsInSceneRune = scene.createRune((ward) => {
  ward.drag.onSample((sample) => void sample.offset)
  ward.drag.onPress(() => undefined)
  return { drag: "z" }
})
export const keysInSceneRune = scene.createRune((ward) => {
  // @ts-expect-error its `ward.drag` has no `onKey`, which the page's has.
  ward.drag.onKey(() => undefined)
  return {}
})
// @ts-expect-error the page takes no Stage's function rune.
export const sceneDimsOnThePage = createWard(dimsInSceneRune)
export const whyNotSceneDims: "a ward on the page takes no function rune made for a ward on a Stage" = typeOf<Parameters<typeof createWard<[typeof dimsInSceneRune]>>[0]>()
// @ts-expect-error a misspelt key in what it gives is told, as a config's is.
export const misspeltInSceneRune = scene.createRune(() => ({ animat: { opacity: 1 } }))
// A scene's rows are a scene's runes too: its list takes what its ward takes, each row given its Subject
// where the rows are attached; and its presence is one ward's, a value at a time.
declare const crates: Accessor<ReadonlyArray<StageSubject>>
export const deepRows = scene.createWards(crates, { drag: "z" }, fades)
stage.attach(deepRows, (row) => row.item)
export const deepOne = scene.createPresence(scene.createWard({ drag: "z" }, fades), () => crate)
// @ts-expect-error `pop` is no key of a scene's row.
export const poppedRows = scene.createWards(crates, { pop: true })
// @ts-expect-error and a row carries no function rune of the page's.
export const dimmedRows = scene.createWards(crates, dimsOnHover)
// A Stage's own, each does.
export const sceneDimmedRows = scene.createWards(crates, dimsInSceneRune)
export const sceneDimmedOne = scene.createPresence(scene.createWard(dimsInSceneRune), () => crate)
// @ts-expect-error a list's rows are each given a Subject by a function of the row, not one Subject.
stage.attach(deepRows, crate)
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
export const pageDragInAScene: StageHookWard = scene.createWard(createRune({ drag: "x" }))
// What a target may animate is a Stage's own there (T11): an element's `width` is no value of one's.
// It was taken until the values' names were split as the keys had been.
// @ts-expect-error "width" isn't a value a ward on a Stage animates.
scene.createWard({ animate: { width: 100 } })
// A bare function is still no rune, as it wasn't: a rune is a config, or `createRune(fn)`.
// @ts-expect-error a function isn't a config.
export const bareFunction = createWard(() => ({ animate: { opacity: 1 } }))
export const whyNotBare: "a function isn't a config" = typeOf<Parameters<typeof createWard<[() => { animate: { opacity: number } }]>>[0]>()
// A hook of an app's own passes runes on, taken as `Rune`: one, many, or either of two. (Taken as a
// type parameter, `<P extends Rune>(rune: P)`, it can't: the checker doesn't know that rune's keys yet.)
export const passesOne = (rune: AnyRune): HookWard => createWard(lifts, rune)
export const passesConfig = (rune: RuneConfig): HookWard => createWard(lifts, rune)
export const passesMany = (...runes: ReadonlyArray<AnyRune>): HookWard => createWard(lifts, ...runes)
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
export const poppedConstantRows = scene.createWards(crates, popsAndFades)
// @ts-expect-error nor `follow`, which compiled beside `animate` and then threw as each row's ward was made.
export const followingRows = scene.createWards(crates, createRune({ follow: shown, animate: { opacity: 1 } }))
// @ts-expect-error nor in what a function of the row gives.
export const poppedByRow = scene.createWards(crates, (row) => ({ custom: row.index(), pop: true }))
// @ts-expect-error and a function rune is still no row's on a Stage, given by a function as it is given as it is.
export const dimmedByRow = scene.createWards(crates, () => dimsOnHover)
// What the error says, read off the hook's own type as a ward's is: the key, and whose ward it isn't.
export const whyNotPoppedRows: '"pop" isn\'t a key a ward on a Stage takes' = typeOf<Required<Parameters<typeof scene.createWards<StageSubject, [typeof popsAndFades]>>[1]>["pop"]>()
// A scene's presence is one ward's, a value at a time: what it's made of is checked as a ward's is, above.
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
// And one misspelt inside a transition, in what a function gives: a transition's keys are checked by
// name, as a target's values are, where the checker itself has no error for what's extra inside a
// returned literal. (It wasn't caught before the values' names were checked.)
// @ts-expect-error `stiffnes` is no key of a transition's, nor a value's name for its entry.
export const misspeltInsideByRow = createWards(pieces, (row) => ({ transition: { type: "spring", stiffnes: 400 }, custom: row.index() }))
// One misspelt inside another key's value there is the checker's own error, as it was.
// @ts-expect-error `staggr` is no key of `followers`.
export const misspeltFollowersByRow = createWards(pieces, (row) => ({ followers: { staggr: 2 }, custom: row.index() }))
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
export const sceneRows = scene.createWards(crates, (row) => ({ custom: row.index(), drag: "z" }), lifts, fades, { whileHover: { scale: 1.1 } })
stage.attach(sceneRows, (row) => row.item)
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
export const spinsInAScene: StageHookWard = scene.createWard(spins, fades, { ref: (subject) => spin(subject) })
export const sceneRowRefs = scene.createWards(crates, (row) => ({ custom: row.index(), ref: (subject) => spin(subject) }))
// In a scene it's handed its Stage after its Subject (the rethink's Q4).
export const reachesItsStage = scene.createRune({
  ref: (subject, given) => {
    const its: PropStage = given
    void its
    spin(subject)
  },
})
// A rune's `ref` is its Environment's: one written for an element isn't a Stage's, nor a Stage's the page's.
// @ts-expect-error a Stage's Subject is no element.
scene.createWard(closesOnEscape)
// @ts-expect-error nor in a Stage's row.
export const closesInASceneRow = scene.createWards(crates, closesOnEscape)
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

// T11: a target's values, by Environment (the value names' grill, 2026-11-26).
//
// A made-up Environment, declared as an Environment's package declares its own: a bare base type and
// two kinds of Subject over it, what each takes in a target, and every name at once. A Subject no
// Environment gives a name is beside them.
interface Prop {
  readonly isProp: true
}
interface Lamp extends Prop {
  readonly isLamp: true
}
interface Weight extends Prop {
  readonly isWeight: true
}
interface Bare {
  readonly isBare: true
}
interface PropValues {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly scale: number
  readonly opacity: number
}
interface LampValues extends PropValues {
  readonly brightness: number
  readonly tint: string | number
  /** Named as one of a transition's own keys, an inertia's, as a three.js light's is. */
  readonly power: number
}
interface WeightValues extends PropValues {
  readonly heft: number
  /** A lamp's takes a colour's name too: a weight's is a number alone. */
  readonly tint: number
}
/** Every prop's values at once, each with what any kind takes for it. */
interface EveryPropValue extends LampValues {
  readonly heft: number
}
/** A prop's values by its kind; every kind's for a bare prop, whose type doesn't say which it is; none for what's no prop. */
type PropTargetValues<S> = S extends Lamp ? LampValues : S extends Weight ? WeightValues : S extends Prop ? EveryPropValue : {}
declare module "@wardic/solid" {
  interface StageSubjects {
    readonly props: Prop
    readonly bare: Bare
  }
  interface StageValues extends EveryPropValue {}
  interface StageTargetValues<S> {
    readonly props: PropTargetValues<S>
  }
}
declare const lamp: Lamp
declare const weight: Weight
declare const prop: Prop
declare const bare: Bare
declare const either: Lamp | Weight
/** What a ward's own check says of one name under one of a rune's keys: the error's text, where its value was. */
type ToldUnder<Given, Key extends string, Name extends string> = Given extends { readonly [K in Key]: infer Under } ? (Under extends { readonly [N in Name]: infer Told } ? Told : never) : never
/** Of one value a rune's `animate` names. */
type ToldOf<Given, Name extends string> = ToldUnder<Given, "animate", Name>

// A scene's ward names what a Stage's Subjects animate, and nothing of the page's; what its own Subject
// takes is checked on the line that attaches it, where its Subject is first known (the rethink's Q9).
stage.attach(scene.createWard({ initial: { brightness: 0 }, animate: { brightness: 2, tint: "#fff", x: 1 }, exit: { opacity: 0 } }), lamp)
// @ts-expect-error "border-radius" isn't a value a ward on a Stage animates.
scene.createWard({ animate: { "border-radius": 8 } })
export const whyNotRounds: '"border-radius" isn\'t a value a ward on a Stage animates' = typeOf<ToldOf<Parameters<typeof scene.createWard<[{ animate: { "border-radius": number } }]>>[0], "border-radius">>()
// Checked against its own Subject: a weight has a heft and no brightness.
stage.attach(scene.createWard({ animate: { heft: 4, y: -1 } }), weight)
// @ts-expect-error "brightness" isn't a value this Subject animates.
stage.attach(scene.createWard({ animate: { brightness: 2 } }), weight)
/** What the attach's line says of a ward its Subject refuses: the ward, and the text of why in its place. */
type Refused<Runes extends ReadonlyArray<unknown>, Why extends string> = SceneWard<Runes, PropStage> & Why
export const whyNotGlows: Refused<[{ animate: { brightness: number } }], '"brightness" isn\'t a value this Subject animates'> = typeOf<WardFor<[{ animate: { brightness: number } }], Weight, PropStage>>()
// Its Subject given by an accessor is checked the same.
stage.attach(scene.createWard({ animate: { brightness: 1 } }), () => lamp)
// @ts-expect-error a weight an accessor gives has no brightness either.
stage.attach(scene.createWard({ animate: { brightness: 1 } }), () => weight)
// A Subject whose type doesn't say which kind it is takes any name its Environment has.
stage.attach(scene.createWard({ animate: { brightness: 2, heft: 1 } }), prop)
// @ts-expect-error but still none of the page's.
stage.attach(scene.createWard({ animate: { width: 100 } }), prop)
// One that may be either kind takes only what both do.
stage.attach(scene.createWard({ animate: { y: 1, opacity: 0.5 } }), either)
// @ts-expect-error it may be the weight, which has no brightness.
stage.attach(scene.createWard({ animate: { brightness: 2 } }), either)
// Each value is typed, and takes its Keyframes.
stage.attach(scene.createWard({ animate: { tint: ["#fff", null, 0xff0000], brightness: [0, 1] } }), lamp)
// @ts-expect-error a brightness is a number.
stage.attach(scene.createWard({ animate: { brightness: "high" } }), lamp)
// The same rule wherever a value is named.
stage.attach(
  scene.createWard({
    initial: { brightness: 0 },
    animate: () => ({ brightness: 1 }),
    exit: { brightness: 0 },
    whileHover: { brightness: 2 },
    whileTap: { tint: "red" },
    whileDrag: { x: 1 },
    variants: { lit: { brightness: 2, transitionEnd: { tint: "white" }, transition: { brightness: { duration: 0.2 } } }, dim: (level: number) => ({ brightness: level }) },
    transition: { type: "spring", brightness: { duration: 0.2 }, default: { duration: 0.1 } },
  }),
  lamp,
)
// @ts-expect-error in `initial`.
stage.attach(scene.createWard({ initial: { heft: 1 } }), lamp)
// @ts-expect-error in what an accessor gives.
stage.attach(scene.createWard({ animate: () => ({ heft: 1 }) }), lamp)
// @ts-expect-error in a gesture's target.
stage.attach(scene.createWard({ whileHover: { heft: 1 } }), lamp)
// @ts-expect-error in a variant.
stage.attach(scene.createWard({ variants: { lit: { heft: 1 } } }), lamp)
// @ts-expect-error in what a dynamic variant gives.
stage.attach(scene.createWard({ variants: { lit: (level: number) => ({ heft: level }) } }), lamp)
// @ts-expect-error in a Transition end.
stage.attach(scene.createWard({ animate: { brightness: 1, transitionEnd: { heft: 1 } } }), lamp)
// @ts-expect-error in a transition's entry for one value.
stage.attach(scene.createWard({ transition: { heft: { duration: 1 } } }), lamp)
// @ts-expect-error and in a target's own transition's.
stage.attach(scene.createWard({ animate: { brightness: 1, transition: { heft: { duration: 1 } } } }), lamp)
// A rune written alone by a Stage's `createRune` may name what any Stage's Subject takes, and nothing of the page's.
const glows = scene.createRune({ animate: { brightness: 2 } })
const sinks = scene.createRune({ animate: { heft: 4 } })
const eases = scene.createRune({ transition: { heft: { duration: 0.2 }, y: { duration: 0.1 } } })
// @ts-expect-error "width" isn't a value a ward on a Stage animates.
export const widensInAScene = scene.createRune({ animate: { width: 100 } })
// It's checked again where its ward is attached, by that ward's Subject.
stage.attach(scene.createWard(glows), lamp)
stage.attach(scene.createWard(sinks), weight)
// @ts-expect-error a weight has no brightness, so the rune that names it doesn't fit.
stage.attach(scene.createWard(glows), weight)
// @ts-expect-error nor does a lamp take one that names a heft.
stage.attach(scene.createWard(sinks), lamp)
// A transition's entries are checked the same in a rune kept in a constant.
stage.attach(scene.createWard(eases), weight)
// @ts-expect-error a lamp has no heft to give an entry.
stage.attach(scene.createWard(eases), lamp)
// A value named as one of a transition's own keys stays the transition's there, and has no entry: a
// lamp's `power` animates, and an inertia's `power` is still the inertia's. (A spring's `mass` is
// why the made-up value above is a `heft`.)
stage.attach(scene.createWard({ animate: { power: 2 }, transition: { type: "inertia", power: 0.8 } }), lamp)
export const anyPowers = scene.createRune({ whileHover: { power: 2 }, transition: { type: "inertia", power: 0.8 } })
// What only the names' check can tell, where nothing is written in place for the checker's own
// "may only specify known properties": a name its Subject hasn't, beside one it has.
const movesAndSinks = scene.createRune({ animate: { y: 1, heft: 4 } })
// @ts-expect-error in a rune kept in a constant.
stage.attach(scene.createWard(movesAndSinks), lamp)
// @ts-expect-error in what an accessor gives.
stage.attach(scene.createWard({ animate: () => ({ y: 1, heft: 4 }) }), lamp)
// @ts-expect-error in what a dynamic variant gives.
stage.attach(scene.createWard({ variants: { lit: (level: number) => ({ y: level, heft: 4 }) } }), lamp)
const fadesAndRounds = createRune({ animate: { opacity: 1, "border-radius": 8 } })
// @ts-expect-error and in one the page's `createRune` wrote, given to a Stage's ward.
scene.createWard(fadesAndRounds)
// A rune typed as wide as a Stage's rune itself, with no literal behind it, says nothing of which
// values it names: it fits by its types alone, as one typed `Rune` does on the page.
declare const anyStageRune: Omit<StageRune, "ref" | "subject">
stage.attach(scene.createWard(anyStageRune), lamp)
// A ward whose type has forgotten its runes attaches unchecked, as one typed `HookWard` is taken on the page.
declare const anyWardInAScene: SceneWard<ReadonlyArray<unknown>, PropStage>
stage.attach(anyWardInAScene, lamp)
// A Subject no Environment gives a name isn't checked: whatever a scene's ward names goes on it.
stage.attach(scene.createWard({ animate: { brightness: 1, heft: 1 }, transition: { heft: { duration: 0.2 } } }), bare)
// A limit, not a rule (found at the rethink's step 8, the owner's to settle): a rune is written with no
// Subject known, so a name no Environment declares is refused where it's written. A member's ward, its
// Subject given as it was made, took any name on a Subject no Environment gave one.
// @ts-expect-error `anything` is no value any Stage's Subject declares.
scene.createWard({ animate: { anything: 1 } })
// One that may be either kind takes, for a name both have, only what both take for it.
stage.attach(scene.createWard({ animate: { tint: 0xff0000 } }), either)
// @ts-expect-error a weight's tint is a number, and it may be the weight.
stage.attach(scene.createWard({ animate: { tint: "red" } }), either)
// A variant's `followers` is no more a Stage's than a ward's own: its variants pass down its scene's graph.
// @ts-expect-error written in place.
scene.createWard({ variants: { lit: { brightness: 1, followers: { stagger: 0.1 } } } })
const litWithFollowers = createRune({ variants: { lit: { opacity: 1, followers: { stagger: 0.1 } } } })
// @ts-expect-error or in a rune the page's `createRune` wrote.
scene.createWard(litWithFollowers)
// The page's `createRune` takes the page's names alone, as a ward's own call does.
// @ts-expect-error "brightness" isn't a value a ward on the page animates.
export const glowsOnThePage = createRune({ animate: { brightness: 2 } })
// @ts-expect-error nor written in the call.
export const glowsInACall = createWard({ animate: { brightness: 2 } })
export const whyNotOnThePage: '"brightness" isn\'t a value a ward on the page animates' = typeOf<ToldOf<Parameters<typeof createWard<[{ animate: { brightness: number } }]>>[0], "brightness">>()
// A rune for both names what both animate, whichever `createRune` wrote it.
const fadesAndRises = createRune({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 } })
const fadesInAScene2 = scene.createRune({ initial: { opacity: 0 }, animate: { opacity: 1 } })
export const risesOnBoth: ReadonlyArray<HookWard | StageHookWard> = [createWard(fadesAndRises), scene.createWard(fadesAndRises), createWard(fadesInAScene2), scene.createWard(fadesInAScene2)]
stage.attach(scene.createWard(fadesAndRises), lamp)
stage.attach(scene.createWard(fadesInAScene2), weight)
// One that names a value of the page's alone doesn't fit a Stage's ward, and the other way round.
const rounds = createRune({ animate: { "border-radius": 8 } })
// @ts-expect-error "border-radius" isn't a value a ward on a Stage animates.
scene.createWard(rounds)
// @ts-expect-error "brightness" isn't a value a ward on the page animates.
export const glowsGivenToThePage = createWard(glows)
// Nor one whose value isn't what the other takes: the page's `x` may be a string, a Stage's is a number.
const halfway = createRune({ animate: { x: "50%" } })
// @ts-expect-error a Stage's `x` is a number.
scene.createWard(halfway)
// A list's rows are checked by their Subject too, on the line that attaches them: what a function of the
// row gives, and a rune beside it.
declare const lamps: Accessor<ReadonlyArray<Lamp>>
export const lampRows = scene.createWards(lamps, (row) => ({ custom: row.index(), animate: { brightness: 1 } }), glows)
stage.attach(lampRows, (row) => row.item)
const lampRowsSink = scene.createWards(lamps, (row) => ({ custom: row.index(), animate: { heft: 1 } }))
// @ts-expect-error a lamp has no heft, in what a function of the row gives.
stage.attach(lampRowsSink, (row) => row.item)
const lampRowsTakeSinks = scene.createWards(lamps, sinks)
// @ts-expect-error nor in a rune beside it.
stage.attach(lampRowsTakeSinks, (row) => row.item)
// A presence is one ward's, a value at a time, checked by the Subject its attach gives it.
const lampSwaps = scene.createWard({ animate: { brightness: 1 } }, glows)
export const lampPresence = scene.createPresence(lampSwaps, () => lamp)
stage.attach(lampSwaps, () => lamp)
const lampSwapsSink = scene.createWard(sinks)
export const lampPresenceSinks = scene.createPresence(lampSwapsSink, () => lamp)
// @ts-expect-error nor does a presence's ward.
stage.attach(lampSwapsSink, () => lamp)
// With no Subject in their types, rows take what any Stage's Subject does, as a rune written alone.
export const anyRows = scene.createWards(lamps, glows, sinks)
// What the attach's line says of a transition's entry for a value its Subject hasn't.
export const whyNotAnEntry: Refused<[{ transition: { heft: { duration: number } } }], '"heft" isn\'t a transition\'s key, nor a value this Subject animates'> = typeOf<WardFor<[{ transition: { heft: { duration: number } } }], Lamp, PropStage>>()

// T12: a rune's `props`: what it sets on its Subject beside moving it (the `props` grill, 2026-11-26).
//
// An attribute Solid's types don't know yet is declared once, where an app's own markup learns it:
// a rune's `props` read the same declaration.
declare module "@solidjs/web" {
  namespace JSX {
    interface HTMLAttributes<T> {
      readonly commandfor?: string | undefined
    }
  }
}
declare const drawerOpen: Accessor<boolean>
// The page's own key: an element's global attributes, as Solid's own JSX types each. Any `data-*`.
const modal = createRune({ props: { role: "dialog", "aria-modal": "true", tabindex: -1, id: "cart", title: "Your cart", hidden: false, inert: true, "data-kind": "drawer", "data-count": 3 } })
export const modalDrawer: HookWard = createWard({ show: drawerOpen }, modal, closesOnEscape, { props: { "aria-label": "Your cart" } })
export const declaredOnce = createRune({ props: { commandfor: "menu" } })
// A value may follow a signal: itself, or an accessor of it. A function rune hands on its ward's own reads.
export const follows = createRune({ props: { "aria-expanded": () => String(drawerOpen()) as "true" | "false", "data-open": drawerOpen, tabindex: () => [0, -1][Number(drawerOpen())] as number } })
// Each value is typed as Solid types its attribute: an `aria-` state is "true" or "false", not a boolean.
// @ts-expect-error `aria-expanded` takes the words, as it does in the markup.
export const followsABoolean = createRune({ props: { "aria-expanded": drawerOpen } })
export const marksState = createRune((ward) => ({ props: { "data-hovering": ward.hovering, "data-dragging": ward.dragging } }))
// `props` itself is a plain object, so what a ward sets is known as it's made.
// @ts-expect-error an accessor goes on a value, not on `props`.
export const propsAsAccessor = createRune({ props: () => ({ role: "dialog" }) })
/** What a ward's own check says of one name in a rune's `props`. */
type ToldOfProp<Given, Name extends string> = ToldUnder<Given, "props", Name>
// What isn't a prop, each told the way out where there is one. A handler:
// @ts-expect-error "onClick" isn't a prop a rune sets: a rune listens in its ref.
export const listensInProps = createRune({ props: { onClick: () => undefined } })
export const whyNotAHandler: '"onClick" isn\'t a prop a rune sets: a rune listens in its ref' = typeOf<ToldOfProp<Parameters<typeof createWard<[{ props: { onClick: () => void } }]>>[0], "onClick">>()
// A rune's own keys, which stay beside `props`:
// @ts-expect-error "style" isn't a prop a rune sets: it's the rune's own key, beside props.
export const stylesInProps = createRune({ props: { style: { color: "red" } } })
export const whyNotStyle: '"style" isn\'t a prop a rune sets: it\'s the rune\'s own key, beside props' = typeOf<ToldOfProp<Parameters<typeof createWard<[{ props: { style: string } }]>>[0], "style">>()
// @ts-expect-error "ref" isn't a prop a rune sets: it's the rune's own key, beside props.
export const refsInProps = createRune({ props: { ref: (subject: HTMLElement) => void subject } })
export const whyNotRef: '"ref" isn\'t a prop a rune sets: it\'s the rune\'s own key, beside props' = typeOf<ToldOfProp<Parameters<typeof createWard<[{ props: { ref: () => void } }]>>[0], "ref">>()
// A class, which a spread would have replace the element's own:
// @ts-expect-error "class" isn't a prop a rune sets: mark a state with a data- attribute.
export const classInProps = createRune({ props: { class: "lifted" } })
export const whyNotClass: '"class" isn\'t a prop a rune sets: mark a state with a data- attribute' = typeOf<ToldOfProp<Parameters<typeof createWard<[{ props: { class: string } }]>>[0], "class">>()
// And anything else that's no global attribute: a misspelling, an `aria-` name there isn't, an
// element's content, an attribute only some elements have.
// @ts-expect-error "tabindx" isn't a prop a ward on the page sets.
export const misspeltProp = createRune({ props: { tabindx: 0 } })
export const whyNotMisspelt: '"tabindx" isn\'t a prop a ward on the page sets' = typeOf<ToldOfProp<Parameters<typeof createWard<[{ props: { tabindx: number } }]>>[0], "tabindx">>()
// @ts-expect-error "aria-lable" isn't a prop a ward on the page sets.
export const misspeltAria = createRune({ props: { "aria-lable": "Close" } })
// @ts-expect-error nor its content.
export const contentInProps = createRune({ props: { innerHTML: "<b>hi</b>" } })
// @ts-expect-error nor a button's `disabled`: what an element is belongs to the markup.
export const disabledInProps = createRune({ props: { disabled: true } })
// @ts-expect-error nor a link's `href`.
export const hrefInProps = createRune({ props: { href: "/cart" } })
// A wrong value for a right name is the checker's own error.
// @ts-expect-error `aria-modal` is true or false.
export const wrongValue = createRune({ props: { "aria-modal": 3 } })
// Checked by name wherever it's written, where the checker's own rule only looks at an object written
// in place: a `props` kept in a constant, a rune written in a ward's call, what a function rune gives.
const sharedProps = { role: "dialog", tabindx: 0 } as const
// @ts-expect-error in a `props` kept in a constant.
export const misspeltInAConstant = createRune({ props: sharedProps })
// What an untagged config is given as: `createRune`'s last overload (with `tag`, its own overloads came first).
export const whyNotInAConstant: '"tabindx" isn\'t a prop a ward on the page sets' = typeOf<ToldOfProp<GivenRune<{ props: typeof sharedProps }, OnThePage>, "tabindx">>()
// @ts-expect-error in a ward's own call.
export const misspeltInACall = createWard({ props: { role: "dialog", tabindx: 0 } })
// @ts-expect-error in what a function rune gives.
export const misspeltInAFunctionRune = createRune(() => ({ props: { role: "dialog", tabindx: 0 } }))
// A list's rows take them as a ward does: a rune kept in a constant, and what a function of the row gives.
export const rowProps = createWards(pieces, modal, (row) => ({ props: { "data-id": row.item.id, role: "listitem" } }))
// @ts-expect-error a misspelling beside a right name, in what a function of the row gives.
export const misspeltRowProp = createWards(pieces, (row) => ({ props: { "data-id": row.item.id, tabindx: 0 } }))
export const whyNotInARow: '"tabindx" isn\'t a prop a ward on the page sets' = typeOf<
  ToldOfProp<ReturnType<Extract<Parameters<typeof createWards<{ readonly id: string }, [() => { props: { "data-id": string; tabindx: number } }]>>[1], (...args: never) => unknown>>, "tabindx">
>()
// @ts-expect-error and a handler there.
export const listensInARow = createWards(pieces, (row) => ({ props: { "data-id": row.item.id, onClick: () => undefined } }))
// A list its visitor reorders takes a row's own `tabindex` and what describes it.
export const reorderProps = createWards(pieces, (row) => reordered.item(row.item), { props: { tabindex: -1, "aria-describedby": "hint" } })
// A Stage has no `props`: its Subject is the app's own object, with no markup to spread into.
// @ts-expect-error "props" isn't a key a ward on a Stage takes.
export const propsInAScene = scene.createRune({ props: { role: "dialog" } })
// @ts-expect-error nor in a rune the page's `createRune` wrote, given to a Stage's ward.
scene.createWard(modal)
// @ts-expect-error nor in a Stage's row.
export const propsInASceneRow = scene.createWards(crates, (row) => ({ custom: row.index(), props: { "data-id": 1 } }))
export const whyNotInAScene: '"props" isn\'t a key a ward on a Stage takes' = typeOf<Required<Parameters<typeof scene.createWard<[typeof modal]>>[0]>["props"]>()
// No attribute's name is one of a ward's own members: a ward carries its runes' props as keys of its own.
export const noMemberIsAnAttribute: never = typeOf<Extract<keyof NonNullable<RuneConfig["props"]>, keyof HookWard>>()

// T13: the ward a function rune is handed is its ward, by its type too: the finished ward's own (the
// reads' grill, 2026-11-26). So it reads whether it's shown, mounted and leaving, and hears its exits
// and its readiness, beside the six reads and the events it had.
export const handedItsWard: HookWard = typeOf<RuneWard>()
// Its drag beside (probe: behaviour-runes, Q34): `ward.drag` is a function rune's ward's alone, so the
// ward `createWard` hands back isn't one.
// @ts-expect-error a HookWard has no `drag`
export const handedItsWardBack: RuneWard = typeOf<HookWard>()
export const leavesInert = createRune((ward) => ({ props: { inert: ward.exiting, "data-shown": ward.shown, "data-mounted": ward.mounted } }))
export const readsItsState = createRune((ward) => {
  const reads: ReadonlyArray<Accessor<boolean>> = [ward.mounted, ward.shown, ward.exiting, ward.hovering, ward.animating]
  const gone: Promise<undefined> = ward.next("exitComplete")
  // Its exits heard by `on`, which hands back its stop (the callback-form grill, Q13).
  const started: () => void = ward.on("exitStart", (value: undefined) => void value)
  const arrived: Promise<undefined> = ward.next("ready")
  const whenArrived: Accessor<undefined> = ward.when("ready")
  // A ward's other events are still its own, by `on` too.
  const landed = ward.next("settled")
  const tapped: () => void = ward.on("tap", (press) => void press.point)
  void [reads, gone, started, arrived, whenArrived, landed, tapped]
  return {}
})
// A ward's `when` takes no exits (the callback-form grill, Q19): an effect over one would end with its component.
// @ts-expect-error a ward's `when` takes no exits.
export const exitWhen = typeOf<HookWard>().when("exitStart")
// `on` takes `each`'s names, not `"ready"`, a state (Q14).
// @ts-expect-error `on` has no "ready".
export const readyOn = typeOf<HookWard>().on("ready", () => {})
// A row's function rune and a presence's ward's are handed the same.
export const rowsLeaveInert = createWards(pieces, () => leavesInert, (row) => createRune((ward) => ({ custom: row.index(), props: { inert: ward.exiting } })))
// @ts-expect-error `exitng` is no read of a ward's.
export const misspeltRead = createRune((ward) => ({ props: { inert: ward.exitng } }))
// @ts-expect-error "exitComplet" is neither an exit's name nor a ward's event.
export const misspeltRuneExit = createRune((ward) => ({ custom: ward.next("exitComplet") }))
// @ts-expect-error it has no read of its Subject: a rune's `ref` is handed that.
export const readsItsSubject = createRune((ward) => ({ custom: ward.subject }))

// T14: `hold()`, a ward's hold on its leave (the gap grill's Q15, 2026-11-28): it hands back its
// release, which takes nothing. A function rune's ward has it too, holding the finished ward's leave.
export const holdsItsLeave: () => () => void = typeOf<HookWard["hold"]>()
export const holdsItsLeaveBack: HookWard["hold"] = typeOf<() => () => void>()
export const runeHoldsItsLeave = createRune((ward) => {
  const release: () => void = ward.hold()
  void release
  return {}
})
// @ts-expect-error a release takes nothing.
export const releaseTakesNothing = createRune((ward) => ({ custom: ward.hold()(true) }))

// T15: a presence scope (the gap grill's Q9, 2026-11-28): its options are a `<Presence>`'s, `pop` or
// `wait` and not both; its `within` builds what it's given and is what's rendered; its exits are a
// ward's own words for its own; and a `<Presence>` takes one as its own.
export const scope: PresenceScope = createPresenceScope({ pop: "bottom-right", enter: false, affectsLayout: false })
export const waitingScope: PresenceScope = createPresenceScope({ wait: true })
// @ts-expect-error one or the other, not both.
export const bothScope = createPresenceScope({ pop: true, wait: true })
export const rendered: JSX.Element = scope.within(() => null)
// @ts-expect-error `within` is handed what builds the children, not the children.
export const handedChildren = scope.within(null)
export const leavingNow: boolean = scope.exiting()
export const lastGone: Promise<undefined> = scope.next("exitComplete")
export const heardStarting: Accessor<undefined> = scope.when("exitStart")
export const onStarting: () => void = scope.on("exitStart", () => {})
// @ts-expect-error "exitComplet" is no exit's name.
export const misspeltScopeExit = scope.next("exitComplet")
export const givenTheScope: PresenceProps = { scope }
export const optionsAreProps: PresenceScopeOptions = { pop: true, custom: 1, propagate: true }
// @ts-expect-error a scope's leaving state is `exiting()`, a ward's word: there's no `leaving`.
export const noLeaving = scope.leaving()

// T16: a list's and a presence's own exits (the gap grill's Q13), in a ward's words for its own.
declare const someWard: HookWard
export const listGone: Promise<undefined> = createWards(pieces).next("exitComplete")
export const listStarting: Accessor<undefined> = createWards(pieces).when("exitStart")
export const listOn: () => void = createWards(pieces).on("exitComplete", () => {})
export const presenceGone: Promise<undefined> = createPresence(someWard, () => "a").next("exitComplete")
export const presenceStarting: Accessor<undefined> = createPresence(someWard, () => "a").when("exitStart")
export const presenceOn: () => void = createPresence(someWard, () => "a").on("exitStart", () => {})
// @ts-expect-error "exitComplet" is no exit's name.
export const misspeltListExit = createWards(pieces).when("exitComplet")
// @ts-expect-error nor "settled": a list's events are its exits, not a ward's landings.
export const listSettled = createWards(pieces).next("settled")

// T17: `affectsLayout` (the gap grill's Q14) on the page's list and presence, both of a list's forms;
// a Stage has no layout to move, and its list and presence don't take it.
export const stillList = createWards({ each: pieces, affectsLayout: false })
export const stillValue = createWards({ value: () => "a", affectsLayout: false })
export const stillPresence = createPresence(someWard, { value: () => "a", affectsLayout: false })
// @ts-expect-error a Stage's list doesn't take it.
export const stillOnAStage = scene.createWards({ each: pieces, affectsLayout: false })
// @ts-expect-error nor a Stage's presence.
export const stillPresenceOnAStage = scene.createPresence(scene.createWard(), { value: () => "a", affectsLayout: false })

// T18: `tag` (the gap grill's Q22): a rune's `ref` and `props` typed by the element its own tag names,
// any element's, HTML's too; and a ward's spread typed for the element the last rune to name one
// names, a function rune's included, where one with no tag is an HTML element's, as before. A tag
// types the rune it's in, not the others in the call: TypeScript can't hand a `ref` written in place
// the element another rune names (the owner chose this over positional runes, 2026-11-28).
export const circleRef = createRune({ tag: "circle", ref: (subject) => void subject.r.baseVal })
export const circleProps = createRune({ tag: "circle", props: { fill: "red" } })
export const anchorProps = createRune({ tag: "a", props: { href: "/" } })
// @ts-expect-error with no tag, `ref` is handed an HTML element, which has no `r`.
export const untaggedRef = createRune({ ref: (subject) => void subject.r })
// @ts-expect-error nor does `props` take a circle's `fill`.
export const untaggedProps = createRune({ props: { fill: "red" } })
// @ts-expect-error "circel" is no element's tag.
export const misspeltTag = createRune({ tag: "circel" })
// In a ward: a tagged rune kept in a constant, and one written in the call, its `ref` annotated.
export const taggedConstant = createWard(circleRef, { initial: { opacity: 0 } })
export const taggedInTheCall = createWard({ tag: "circle", props: { fill: "red" }, ref: (subject: SVGCircleElement) => void subject.r.baseVal })
// @ts-expect-error an annotated `ref` is checked against its own rune's tag: a circle's isn't a link's.
export const wrongElement = createWard({ tag: "a", ref: (subject: SVGCircleElement) => void subject.r })
// @ts-expect-error another rune's `ref` isn't typed by this one's tag: it's handed an HTML element.
export const acrossRunes = createWard({ tag: "circle" }, { ref: (subject) => void subject.r })
// A function rune's tag checks its own `ref`, annotated, as a config's does: one for another element is an error.
export const taggedFunctionRef = createRune(() => ({ tag: "circle", ref: (subject: SVGCircleElement) => void subject.r.baseVal }))
// @ts-expect-error a circle's `ref` isn't a link's.
export const wrongFunctionRef = createRune(() => ({ tag: "a", ref: (subject: SVGCircleElement) => void subject.r }))
// The spread's `ref`: a tagged ward's takes its element, a function rune's tag included.
export const spreadOnCircle: (element: SVGCircleElement) => void = createWard({ tag: "circle" }).ref
export const spreadByFunctionRune: (element: SVGCircleElement) => void = createWard(createRune(() => ({ tag: "circle" }))).ref
export const spreadAcross: (element: SVGCircleElement) => void = createWard({ initial: { opacity: 0 } }, circleProps).ref
// @ts-expect-error a ward with no tag spreads on an HTML element alone.
export const untaggedOnCircle: (element: SVGCircleElement) => void = createWard({ initial: { opacity: 0 } }).ref
export const untaggedOnDiv: (element: HTMLDivElement) => void = createWard({ initial: { opacity: 0 } }).ref
// A tagged ward is still a ward: a presence takes it.
export const taggedPresence = createPresence(createWard({ tag: "circle" }), () => "a")
// A list's rows and a Reorder's, by their runes' tag, a row's function's too.
export const circleRows: (element: SVGCircleElement) => void = createWards(pieces, { tag: "circle" })()[0]!.ref
export const circleRowsByFunction: (element: SVGCircleElement) => void = createWards(pieces, (row) => ({ tag: "circle", custom: row.item.id }))()[0]!.ref
export const groupRows: (element: SVGGElement) => void = createWards(pieces, (row) => reordered.item(row.item), { tag: "g" })()[0]!.ref
// @ts-expect-error untagged rows are an HTML element's.
export const untaggedRows: (element: SVGCircleElement) => void = createWards(pieces, { initial: { opacity: 0 } })()[0]!.ref

// RL2 (the Reorder round, 2026-11-30; LW2 in its grill, renamed apart from listening-ward's LW tests): a
// Reorder list is a rune as it is, a carried one: what its group
// gives a ward is its `ref` and its style, and the ward takes it unchecked, its keys its maker's. The
// runes beside it are still checked key by key, and alone, the group still spreads.
const fadeIn = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 } })
export const shelf = createWard(fadeIn, reordered)
export const shelfFirst = createWard(reordered, { whileHover: { scale: 1.01 } })
// @ts-expect-error "animat" isn't a key a ward on the page takes, a list beside it or not.
export const misspeltBesideList = createWard({ animat: { opacity: 1 } }, reordered)
// @ts-expect-error nor a transition's `stiffnes`.
export const misspeltTransitionBesideList = createWard(reordered, { transition: { type: "spring", stiffnes: 300 } })
// Alone, the group's spread is its `ref` and its style.
export const listRef: (element: HTMLElement) => void = reordered.ref
export const listStyle: JSX.CSSProperties = reordered.style

// GP5 (probe: behaviour-runes, Q20): a grip takes a ward one of whose runes gives a `drag`, a function
// rune's as its function gives it, and refuses one that has none.
declare const piece: { readonly id: string }
export const gripOfAnItem = createGrip(createWard(reordered.item(piece)))
export const gripOfADrag = createGrip(createWard({ drag: "x" }, { whileDrag: { scale: 1.1 } }))
export const gripOfABehaviour = createGrip(createWard(createRune((ward) => ({ drag: true, lifted: ward.dragging }))))
export const gripOfARow = createWards(pieces, (row) => reordered.item(row.item))().map((row) => createGrip(row))
// @ts-expect-error a ward none of whose runes gives a `drag` has no grip.
export const gripOfAStill = createGrip(createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } }))
// @ts-expect-error nor a row none of whose runes does.
export const gripOfAStillRow = createWards(pieces, (row) => ({ custom: row.item.id }))().map((row) => createGrip(row))
// Q30: `dragListener` and `dragControls` aren't keys the hooks take: a grip is their way.
// @ts-expect-error `dragListener` isn't a hooks key.
export const noListener = createWard({ drag: true, dragListener: false })
// @ts-expect-error nor `dragControls`.
export const noControls = createRune({ drag: "y", dragControls: createDragControls() })

// DW5 (probe: behaviour-runes, the wardRef gap's B): a hooks ward isn't given to a component's `wardRef`
// to drive, where its refs, its props and its element's reads never reached the element: it's spread.
// A ward made with `ward(config)` still is, and a callback.
type ComponentWardRef = NonNullable<WardicMotion["wardRef"]>
declare const hooksWard: HookWard
declare const todaysWard: AnyWard & { readonly read: WardRead<{}> }
// @ts-expect-error a ward createWard made.
export const drivenHooksWard: ComponentWardRef = hooksWard
export const drivenTodaysWard: ComponentWardRef = todaysWard
export const handedTheWard: ComponentWardRef = (ward) => void ward

// T19: `createRuneWith(rune, api)` (the rune-with grill, 2026-12-01): a rune that carries an API, its
// rune's keys checked where it's written (Q6), the value typed as both (Q7), an API member named like a
// rune key refused (Q10), and a Stage's own, checked by a Stage's keys (Q14).
const carousel = createRuneWith({ animate: { x: 0 }, transition: { type: "tween", duration: 0.2 } }, { next: (): void => undefined, index: (): number => 0 })
export const carouselMoves: void = carousel.next()
export const carouselIndex: number = carousel.index()
export const carouselAlone: HookWard = createWard(carousel)
export const carouselBeside: HookWard = createWard(lifts, carousel)
// @ts-expect-error "animat" isn't a key a ward on the page takes, where the rune is written.
export const misspeltWithApi = createRuneWith({ animat: { x: 0 } }, { next: (): void => undefined })
// @ts-expect-error an API member named like a rune's key, `animate`, though this rune has none.
export const clashingApi = createRuneWith({ transition: { type: "tween" } }, { animate: (): void => undefined })
// @ts-expect-error a bare function isn't a rune: a behaviour is `createRune(fn)`.
export const bareFunctionWithApi = createRuneWith((_ward: RuneWard) => ({ drag: "x" as const }), { swiped: (): number => 0 })
// A behaviour carries one too, and is a function rune still where a ward is given it.
const swipe = createRuneWith(
  createRune((ward) => {
    ward.drag.onSample(() => undefined)
    return { drag: "x" as const }
  }),
  { swiped: (): number => 0 },
)
export const swipeRead: number = swipe.swiped()
export const swipeWard: HookWard = createWard(swipe)
// @ts-expect-error a behaviour's API named like a rune's key, `drag`, as a plain rune's is.
export const clashingBehaviour = createRuneWith(createRune(() => ({ drag: "x" as const })), { drag: (): void => undefined })
// A Stage's: checked by a Stage's keys, and given to a Stage's ward.
const spinner = scene.createRuneWith({ animate: { opacity: 1 } }, { spin: (): void => undefined })
export const spinnerSpins: void = spinner.spin()
export const spinnerInAScene: StageHookWard = scene.createWard(spinner)
stage.attach(scene.createWard(spinner), crate)
// @ts-expect-error "pop" isn't a key a ward on a Stage takes, where it's written.
export const popsWithApiInAScene = scene.createRuneWith({ pop: true }, { spin: (): void => undefined })
