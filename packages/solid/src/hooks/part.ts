/**
 * Parts (probe: hooks-first): the pieces `createWard(...parts)` is made of, and how they join into the one
 * config a ward reads.
 *
 * - **A part** is a config object, or `createPart((ward) => config)` for one that listens to the ward
 *   it's part of. A bare function isn't a part: the ward's own error for a whole config given as an
 *   accessor still catches it (ADR-0045 *Amendment (#259)*). `createPart(config)` is the config itself,
 *   checked where it's written.
 * - **Its keys are Wardic's, and its Environment's.** Wardic's own say motion, whatever is moved
 *   ({@link WardicKeys}); each Environment takes those its ward carries and adds its own, the page
 *   here ({@link PageKeys}) and a Stage in `stage.ts`. A part's type is the keys it has and no
 *   others ({@link MadePart}), so one of Wardic's keys alone fits both, and a key a ward doesn't take
 *   is an error at the `createWard` that's given it, which names the key ({@link GivenPart}).
 * - **They join key by key**, a later part winning: `initial`, `animate`, `exit` and the `while*`
 *   targets, `transition` and `style` merge their keys when both are objects; `variants` merge by
 *   name, then key by key; anything else is the later part's. But a `ref`: every part's runs, and
 *   none wins ({@link PartRef}).
 * - **`followers`** (`{ stagger, delay, from, order }`), on a ward or inside one variant, is its
 *   followers' timing: read into `transition`'s `staggerChildren`, `delayChildren`,
 *   `staggerDirection` and `when`.
 * - **A follower's own names are resolved here** (`follow` given): `whileTap: "pressed"` becomes its
 *   `variants.pressed`, so it stays a Variant child, following its leader for every prop it doesn't
 *   set itself and keeping its stagger slot. Its own name no longer passes to followers of its own.
 *
 * Throwaway code: quick where it isn't on a frame's path. Nothing here runs per frame.
 *
 * @module
 */
import type * as Config from "@wardic/core/unstable/Config"
import * as Predicate from "effect/Predicate"
import type { Accessor } from "solid-js"
import type { AnyWard, Ward, WardConfig } from "../ward.tsx"
import type { WardReads } from "./reads.ts"

/** How a leader times its followers: `followers` on a ward, or inside one of its variants. */
export interface Followers {
  /** Seconds between one follower's start and the next's (`staggerChildren`). */
  readonly stagger?: number | undefined
  /** Seconds before the first follower starts, or a `stagger()` function for each one's whole delay (`delayChildren`). */
  readonly delay?: Config.WardicVariantTransition["delayChildren"] | undefined
  /** Which follower starts first: `"last"` runs them back to front (`staggerDirection: -1`). */
  readonly from?: "first" | "last" | undefined
  /** Who goes first (`when`): the leader, its followers, or all together (the default). */
  readonly order?: "together" | "leader-first" | "followers-first" | undefined
}

/** The corner a popped ward is pinned by. */
export type PopCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right"

/**
 * A part's `ref` (probe: hooks-first): a function handed its ward's Subject, for what a part does to
 * it that isn't motion. Listening to it, giving it the focus, measuring it.
 *
 * - **Handed its Subject, and nothing else,** once it's on the page: there to be measured and
 *   focused, where Solid's own `ref` has it before it's in the page. On the page a ward's `ref`s
 *   begin once it has settled, where Solid has such work begin (`onSettled`).
 * - **Its life is the time its Subject is on show** (the ward's `mounted()`). What it returns undoes
 *   it: called once a `show` ward's or a row's exit has landed, hidden or taken away alike, when the
 *   ward moves to another Subject, and when the ward ends. Shown again, it runs again.
 * - **Every part's runs,** in the order the parts were given, and each one's undoing in the reverse.
 *   None replaces another, nor a `ref` written on the element itself.
 * - **It isn't tracked and owns nothing,** as Solid's isn't. A signal read as it runs is read once
 *   and never followed, and Solid reports the read, as it reports one in a `ref` of its own: what's
 *   to follow a signal is an effect, made in a function part's body, once for its ward. A value
 *   meant to be read once is read outside the `ref`: a row's `item` in the row's function, which a
 *   list calls untracked. And a signal it writes is best written from a listener it adds: written
 *   as the `ref` itself runs, it costs its ward's own effect a second run, which Solid reports too.
 *
 * **A listener it adds** with `addEventListener` hears a click, a key or a pointer's event before
 * any handler written in the page's markup does, the Subject's own and those inside it: Solid hears
 * those, the twenty-two events it delegates, from the root, once they've passed every element. So:
 *
 * - it takes an event with `preventDefault()`, which those handlers then see;
 * - never with `stopPropagation()`, which would keep the event from every one of them;
 * - and it leaves alone an event that began in a child which should keep it, a field's key say
 *   (`event.target !== subject`).
 *
 * A handler for an event Solid doesn't delegate (`onScroll`, `onFocus`, `onPointerEnter`) is on its
 * element from the start, and hears it first there.
 *
 * **Where its ward's life isn't a `show`'s,** it's told less:
 *
 * - A ward with no `show`, whose Subject a `<Show>` of the app's own takes away, isn't told: Solid
 *   tells a `ref` nothing of a removal. Its undoing waits for the ward's next Subject, or its end.
 * - A ward made inside what a `<Presence>` takes away ends as its exit starts, as a framework ends
 *   it, so its `ref` is undone then, its Subject still leaving.
 * - Under `<Presence wait>` the next child is built while the last one leaves, and its `ref` runs
 *   then, before the boundary has put its Subject on the page.
 */
export type PartRef<Subject> = (subject: Subject) => void | (() => void)

/** One variant of a part: a target that may carry its followers' timing, or a function of `custom`. */
export type PartVariant = (Config.WardicVariant & { readonly followers?: Followers | undefined }) | Config.WardicVariantResolver

/** Wardic's keys a ward's config already has. */
type WardicConfigKey = "initial" | "animate" | "exit" | "transition" | "custom" | "inherit" | "whileHover" | "whileTap" | "whileFocus" | "whileInView" | "whileDrag"

/**
 * Wardic's keys (probe: hooks-first): what a part says of motion, whatever it moves. Every
 * Environment's part is some of these with its own beside them: the page's takes them all
 * ({@link PartConfig}), a Stage's those its ward carries (`StagePart`, `stage.ts`). So a part of these
 * alone fits any ward that takes each key it has.
 *
 * What each is given is still the page's: a target's value names are an element's, on a Stage too,
 * until they're split as the keys are here.
 */
export interface WardicKeys extends Pick<WardConfig, WardicConfigKey> {
  readonly variants?: Readonly<Record<string, PartVariant>> | undefined
  /** The ward this one follows: it takes that ward's variant names for every prop it doesn't set itself. */
  readonly follow?: AnyWard | undefined
  /** Whether it's shown: it enters from `initial` when true; when false it leaves by `exit`, then hides. */
  readonly show?: Accessor<boolean> | undefined
  /** Its followers' timing, for every variant that sets none of its own. */
  readonly followers?: Followers | undefined
  /**
   * `false` starts it at its `animate`, with no entrance, while its `initial` is still where it enters
   * from later and where it leaves to. What `createWards` gives the rows of its first list, with `initial: false`.
   */
  readonly enter?: false | undefined
}

/**
 * The page's own keys, beside Wardic's: the rest of a ward's config on an element. Its `style`, its
 * layout and `layoutId`, its `viewport`, `appear`, and an element's drag and how that's set. A Stage
 * has a drag and a `subject` by the same names, typed as its own (`StageKeys`, `stage.ts`).
 */
export interface PageKeys extends Omit<WardConfig, keyof WardicKeys> {
  /**
   * A `show` ward popped as it leaves: taken out of the flow where it is as it starts to go
   * (`position: absolute`, its size kept), so what's after it takes its place at once. `true` pins it
   * by its top left; a corner's name pins it by that corner, for a container that resizes as it goes
   * and keeps another corner still, as a stack in the bottom right does.
   */
  readonly pop?: boolean | PopCorner | undefined
  /**
   * The Subject it moves, or an accessor of it: an element another renders, a router's page for its
   * layout, in place of a spread. With none, its element comes by its `ref`, as a spread gives it.
   */
  readonly subject?: unknown
  /** What this part does to its Subject beside moving it ({@link PartRef}): on the page, an element. */
  readonly ref?: PartRef<HTMLElement> | undefined
}

/**
 * A part's config on the page: Wardic's keys, and the page's own. `popBox` is left out of the type:
 * where a popped ward was before the change that made it leave, which `createWards` gives each of its
 * rows as a part of its own and the hooks read by its name, so it's no key for an app to write.
 */
export interface PartConfig extends WardicKeys, PageKeys {}

/**
 * The ward a function part is handed: what it listens to and reads, its gestures and its motion among
 * them (`ward.hovering()`, `reads.ts`). They're the finished ward's own: the two share one lifecycle.
 */
export type PartWard = Ward & WardReads

const PART: unique symbol = Symbol("wardic.part")

/** A part made of a function of its ward. */
export interface FunctionPart {
  readonly [PART]: (ward: PartWard) => PartConfig
}

/** A part of a ward: a config, or `createPart(fn)`. */
export type Part = PartConfig | FunctionPart

/**
 * What a ward takes where it is, which the hooks' types check its parts by: the page's here
 * ({@link OnThePage}), a Stage's in `stage.ts`. One for each place a ward can be, so a check is
 * written once and holds in both: a ward's parts ({@link PartsGiven}) and a list's rows'
 * (`RowPartsGiven`, `wards.ts`).
 */
export interface PartsTaken {
  /** A part's config there: the keys of Wardic's its ward carries, and its own. */
  readonly config: object
  /** Whose ward it is, as an error names it: "a ward on the page". */
  readonly whose: string
  /** `true` where its ward carries a function part (`createPart(fn)`); else what one is told where it's given. */
  readonly functionPart: true | string
}

/** What a ward on the page takes: every key of a part's, and a function part. */
export interface OnThePage extends PartsTaken {
  readonly config: PartConfig
  readonly whose: "a ward on the page"
  readonly functionPart: true
}

/** What a key is told where a ward that doesn't take it is given it: the key, and `Whose` ward that is. Where the key's value was. */
export type NotAKey<Key, Whose extends string> = `"${Key & string}" isn't a key ${Whose} takes`

/**
 * A part as a `createPart` gives it back: the keys it was given, those of `P`'s that are a part's
 * where `Taken` is, and no others, each typed as a part there types it. Its keys are in its type, so
 * a ward can check them ({@link GivenPart}); their values are that part's, not the literal's.
 *
 * Two other shapes were tried, and each lost one of the two things a part written in a constant is
 * for. The literal's own type lost the check inside a key's value: a key a transition doesn't have
 * (`stiffnes`) was part of the type being inferred, so nothing called it extra. The keys alone,
 * inferred as a union, lost an editor's completions: with a part's keys taken from those written so
 * far, there were no others to offer.
 */
export type MadePart<P, Taken extends PartsTaken> = Pick<Taken["config"], keyof P & keyof Taken["config"]>

/**
 * A config as a `createWard` takes it given, and a `createPart` written: a part's where `Taken` is,
 * each key `P` has typed by it, and a key that isn't one of its keys the error's text. A part is
 * checked by the ward that takes it, since a part's own type holds only the keys it has: one written
 * for another place fits wherever every key it has is taken. A function has no keys, so it's told
 * apart first ({@link NotAConfig}): with none to check, it passed. `& P` there is what `P` is
 * inferred from: by its keys alone, a function was inferred as an empty part.
 */
export type GivenPart<P, Taken extends PartsTaken> = P extends (...args: never) => unknown
  ? NotAConfig & P
  : Taken["config"] & { readonly [K in keyof P]: K extends keyof Taken["config"] ? Taken["config"][K] : NotAKey<K, Taken["whose"]> }

/**
 * What a bare function is told where a config is taken: by a ward, whose part is a config or
 * `createPart(fn)`, and by `createPart(config)`, where it's what a function part reads as once its own
 * config has an error.
 */
export type NotAConfig = "a function isn't a config"

/**
 * One part as a ward is given it: a config, checked key by key ({@link GivenPart}); a function part
 * as it is where `Taken`'s ward carries one, and what it's told there where it doesn't. Anything
 * that's no object is no part: it's told the part it should have been.
 */
export type FitPart<X, Taken extends PartsTaken> = X extends FunctionPart
  ? Taken["functionPart"] extends true
    ? X
    : Taken["functionPart"]
  : X extends object
    ? GivenPart<X, Taken>
    : PartIn<Taken>

/**
 * The parts a ward is given, each checked as {@link FitPart}. A part's type is the keys it has, so
 * one written for another place with a key that's only that place's is an error here that names it.
 */
export type PartsGiven<A extends ReadonlyArray<unknown>, Taken extends PartsTaken> = { readonly [I in keyof A]: FitPart<A[I], Taken> }

/** A part where `Taken` is, before any check: its config, or a function part where its ward carries one. */
export type PartIn<Taken extends PartsTaken> = Taken["config"] | (Taken["functionPart"] extends true ? FunctionPart : never)

type Make = (ward: PartWard) => PartConfig

const isMake = (given: PartConfig | Make): given is Make => Predicate.isFunction(given)

/**
 * A part, written apart from the wards that take it.
 *
 * **Given a function of its ward,** it's a part that listens to the ward it's part of. `make` is a
 * hook's body: it's called once for each ward the part is given to, as that ward is made and under its
 * owner, with a ward whose events and reads are the finished ward's. So the part is written once and
 * every ward that takes it has its own run.
 *
 *     const dragToClose = (close: () => void) =>
 *       createPart((sheet) => {
 *         createEffect(sheet.when("dragEnd"), (release) => {
 *           if (release.offset.y > 120) close()
 *         })
 *         return { drag: "y", dragSnapToOrigin: true }
 *       })
 *
 * **Given a config,** it's that config and nothing more, checked where it's written: its keys complete
 * there, a misspelt one is an error there, and a literal needs no `as const`. Its type is the keys it
 * has and no others ({@link MadePart}). It's how a part kept in a constant is written, since nothing
 * else checks one there. A part written in a ward's own call is checked by that call, and a plain
 * object is still a part.
 *
 *     const lift = createPart({ whileHover: { y: -4 } })
 *     const spring = (stiffness: number) => createPart({ transition: { type: "spring", stiffness, damping: 28 } })
 */
export function createPart(make: (ward: PartWard) => PartConfig): FunctionPart
export function createPart<P extends object>(config: GivenPart<P, OnThePage>): MadePart<P, OnThePage>
export function createPart(given: PartConfig | Make): Part {
  if (isMake(given)) return { [PART]: given }
  return given
}

/** Whether `value` is a `createPart(fn)`. */
export const isFunctionPart = (value: unknown): value is FunctionPart => Predicate.hasProperty(value, PART)

/** `value`'s function: what `createPart(fn)` holds. */
export const functionOf = (value: FunctionPart): ((ward: PartWard) => PartConfig) => value[PART]

type Loose = Readonly<Record<string, unknown>>

/** The keys whose values are targets: two objects merge their keys. */
const TARGET_KEYS: ReadonlySet<string> = new Set(["initial", "animate", "exit", "whileHover", "whileTap", "whileFocus", "whileInView", "whileDrag"])
/** The keys whose objects merge their keys. */
const OBJECT_KEYS: ReadonlySet<string> = new Set([...TARGET_KEYS, "transition", "style", "viewport", "followers"])
/** The keys a function is the value of, never an accessor: the ward's callbacks, and the hooks' own. */
const AS_GIVEN: ReadonlySet<string> = new Set(["onUpdate", "dragConstraints", "onMeasureDragConstraints", "transformTemplate", "onBeforeLayoutMeasure", "onLayoutMeasure", "follow", "show", "popBox", "subject", "ref"])
/** The keys the hooks read themselves, which the ward's config never carries. A `ref` is every part's own: none wins (`refs.ts`). */
const OWN_KEYS: ReadonlySet<string> = new Set(["follow", "show", "followers", "pop", "enter", "popBox", "subject", "ref"])

const isPlain = (value: unknown): value is Loose => Predicate.isObject(value) && !Array.isArray(value) && !Predicate.isFunction(value)

/** A part's value for `key`: an accessor called, as the ward itself reads one. */
const read = (config: Loose, key: string): unknown => {
  const value = config[key]
  if (AS_GIVEN.has(key)) return value
  if (Predicate.isFunction(value)) return (value as () => unknown)()
  return value
}

const mergeObjects = (earlier: unknown, later: unknown): unknown => {
  if (Predicate.isUndefined(later)) return earlier
  if (isPlain(earlier) && isPlain(later)) return { ...earlier, ...later }
  return later
}

/** A variant as its target: a function of `custom` called with it. */
const variantWith = (variant: unknown, custom: unknown): unknown => {
  if (Predicate.isFunction(variant)) return (variant as (custom: unknown) => unknown)(custom)
  return variant
}

/**
 * One part's variant over another's, under one name. Two targets merge their keys. With a function of
 * `custom` among them the two still join, as a function of it: each is resolved with the `custom` it's
 * called with, and their targets merge. So a part that says where a name puts a ward by its `custom`
 * and a part that says how the name fades it are one variant, where the later one replaced the other.
 */
const mergeVariant = (earlier: unknown, later: unknown): unknown => {
  if (Predicate.isUndefined(later)) return earlier
  if (Predicate.isUndefined(earlier)) return later
  if (!Predicate.isFunction(earlier) && !Predicate.isFunction(later)) return mergeObjects(earlier, later)
  return (custom: unknown): unknown => mergeObjects(variantWith(earlier, custom), variantWith(later, custom))
}

const mergeVariants = (earlier: unknown, later: unknown): unknown => {
  if (Predicate.isUndefined(later)) return earlier
  if (!isPlain(earlier) || !isPlain(later)) return later
  const merged: Record<string, unknown> = { ...earlier }
  for (const name of Object.keys(later)) merged[name] = mergeVariant(earlier[name], later[name])
  return merged
}

/** `followers`' timing as the transition keys core reads. */
const timingOf = (followers: Followers): Loose => {
  const timing: Record<string, unknown> = {}
  if (Predicate.isNotUndefined(followers.stagger)) timing.staggerChildren = followers.stagger
  if (Predicate.isNotUndefined(followers.delay)) timing.delayChildren = followers.delay
  if (followers.from === "last") timing.staggerDirection = -1
  if (followers.order === "leader-first") timing.when = "beforeChildren"
  if (followers.order === "followers-first") timing.when = "afterChildren"
  return timing
}

/** `transition` with `followers`' timing under its own keys. */
const withTiming = (transition: unknown, followers: unknown): unknown => {
  if (!isPlain(followers)) return transition
  if (isPlain(transition)) return { ...timingOf(followers as Followers), ...transition }
  return timingOf(followers as Followers)
}

/** A variant without its `followers`, its timing in its `transition`. */
const variantWithTiming = (variant: unknown): unknown => {
  if (!isPlain(variant)) return variant
  if (!("followers" in variant)) return variant
  const { followers, transition, ...target } = variant
  return { ...target, transition: withTiming(transition, followers) }
}

/** Whether any variant in `variants` carries `followers`. */
const anyTiming = (variants: unknown): boolean => {
  if (!isPlain(variants)) return false
  for (const name of Object.keys(variants)) {
    const variant = variants[name]
    if (isPlain(variant) && "followers" in variant) return true
  }
  return false
}

const variantsWithTiming = (variants: unknown): unknown => {
  if (!anyTiming(variants)) return variants
  const out: Record<string, unknown> = {}
  for (const name of Object.keys(variants as Loose)) out[name] = variantWithTiming((variants as Loose)[name])
  return out
}

const isLabels = (value: unknown): value is string | ReadonlyArray<string> => Predicate.isString(value) || Array.isArray(value)

/** A follower's own names as targets: each name's variant, a function's called with `custom`, merged in order. */
const targetOf = (labels: string | ReadonlyArray<string>, variants: unknown, custom: unknown): unknown => {
  if (!isPlain(variants)) return undefined
  const names = Predicate.isString(labels) ? [labels] : labels
  let target: unknown
  for (const name of names) {
    let variant = variants[name]
    if (Predicate.isFunction(variant)) variant = (variant as (custom: unknown) => unknown)(custom)
    target = mergeObjects(target, variant)
  }
  return target
}

/**
 * Whether `config` names a variant with no `variants` of its own: a leader that only names, as Motion
 * allows. A ward given as a parent has to carry its variants (#398), so the hooks give it an empty set.
 * Its names as they're written: one behind an accessor isn't seen here.
 */
const namesWithoutVariants = (config: Loose): boolean => {
  if ("variants" in config) return false
  for (const key of TARGET_KEYS) if (isLabels(config[key])) return true
  return false
}

const NO_VARIANTS: Loose = {}

/** Whether one config alone needs none of the hooks' own work: it can be the ward's config as it is. */
export const isPlainConfig = (config: PartConfig): boolean => {
  const loose = config as Loose
  for (const key of OWN_KEYS) if (key in loose) return false
  if (namesWithoutVariants(loose)) return false
  // A getter's variants are read where the ward reads them; a plain object is checked here.
  const descriptor = Object.getOwnPropertyDescriptor(loose, "variants")
  if (Predicate.isUndefined(descriptor)) return true
  if (Predicate.isNotUndefined(descriptor.get)) return false
  return !anyTiming(descriptor.value)
}

/** What {@link joined} gives: the ward's config, and what the hooks read of the parts themselves. */
export interface Joined {
  /** The ward's config: each key a getter over the parts', read where the ward reads it. */
  readonly config: WardConfig
  /** Its `follow`, read once. */
  readonly follow: AnyWard | undefined
  /** Its `show`, read once. */
  readonly show: Accessor<boolean> | undefined
  /** A key's joined value, as the ward would read it now. */
  readonly value: (key: string) => unknown
  /** One of the hooks' own keys (`pop`, `popBox`, `subject`), read once. */
  readonly own: (key: "pop" | "popBox" | "subject") => unknown
  /** Whether any part gives `key`. */
  readonly has: (key: string) => boolean
}

/** What a `show` ward's `animate` and `style` are read through. */
export interface Shown {
  /** `animate`, given what the parts say it is while shown. */
  readonly animate: (shown: unknown) => unknown
  /** `style`, given the parts': how the page hides it. None where there's no style to hide by, on a Stage. */
  readonly style?: ((style: unknown) => unknown) | undefined
  /**
   * Whether an element it's given now enters from its `initial`, whatever `enter: false` said of its
   * first: a presence's ward, once its value came after the page opened or after another. Read where
   * the ward reads its `initial`, as it's made and as an element enters afresh (#414).
   */
  readonly reenters?: (() => boolean) | undefined
  /**
   * `exit` as the ward's own config gives it, given the parts': none, for a ward that comes and goes
   * by a hook. Its exit is that hook's to run; left in its config, a component presence above it ran
   * it too as what's around it left, as a nested presence's child doesn't unless it's told to.
   */
  readonly exit?: ((exit: unknown) => unknown) | undefined
  /**
   * `custom` as the ward reads it, given the parts' own, read when it's called: the one it started to
   * leave with, while it leaves. A presence reads its `custom` as each child leaves (Motion's); a ward
   * that's still there as it leaves would go on reading it, and turn round when the page's changed.
   */
  readonly custom?: ((own: () => unknown) => unknown) | undefined
}

/** No key left out of a joined config: the page's wards. */
const NONE_OMITTED: ReadonlySet<string> = new Set()

/**
 * `configs` as one ward's config. Each key is a getter that reads the parts' as the ward reads it, so
 * a part's accessor or getter is tracked there, and nothing is read before the ward asks. `omitted`
 * are keys its ward doesn't take, though the hooks still read them: a Stage ward's `exit`.
 */
export const joined = (configs: ReadonlyArray<PartConfig>, shown: (parts: Joined) => Shown | undefined, omitted: ReadonlySet<string> = NONE_OMITTED): Joined => {
  const loose = configs as ReadonlyArray<Loose>
  const keys = new Set<string>()
  for (const config of loose) for (const key of Object.keys(config)) keys.add(key)

  /** `key` across the parts, a later one winning, objects merged where the key takes them. */
  const across = (key: string): unknown => {
    let value: unknown
    for (const config of loose) {
      if (!(key in config)) continue
      const next = read(config, key)
      if (key === "variants") value = mergeVariants(value, next)
      else if (OBJECT_KEYS.has(key)) value = mergeObjects(value, next)
      else if (Predicate.isNotUndefined(next)) value = next
    }
    return value
  }

  const follow = across("follow") as AnyWard | undefined
  const show = across("show") as Accessor<boolean> | undefined
  const following = Predicate.isNotUndefined(follow)

  // A leader that names variants and has none carries an empty set, so a follower can join it (#398).
  const named = !keys.has("variants") && loose.some(namesWithoutVariants)
  if (named) keys.add("variants")
  const variants = (): unknown => {
    if (named) return NO_VARIANTS
    return variantsWithTiming(across("variants"))
  }
  /** A target key's value: a follower's own names resolved against its variants. */
  const target = (key: string): unknown => {
    const value = across(key)
    if (following && isLabels(value)) return targetOf(value, variants(), across("custom"))
    return value
  }

  const value = (key: string): unknown => {
    if (key === "variants") return variants()
    if (key === "transition") return withTiming(across("transition"), across("followers"))
    if (TARGET_KEYS.has(key)) return target(key)
    return across(key)
  }

  const self: Joined = { config: {} as WardConfig, follow, show, value, own: across, has: (key) => keys.has(key) }
  const wiring = shown(self)
  if (keys.has("followers")) keys.add("transition")
  // No entrance: its Starting style is its `animate`, though its `initial` is still read above.
  const unentered = across("enter") === false
  if (unentered) keys.add("initial")
  const styled = wiring?.style
  if (Predicate.isNotUndefined(wiring)) keys.add("animate")
  if (Predicate.isNotUndefined(styled)) keys.add("style")
  /** `initial` with no entrance: none, so it starts at its `animate`; its own for an element that enters afresh later. */
  const unenteredInitial = (): unknown => {
    if (Predicate.isUndefined(wiring)) return false
    if (Predicate.isUndefined(wiring.reenters)) return false
    if (wiring.reenters()) return value("initial")
    return false
  }
  const config: Record<string, unknown> = {}
  for (const key of keys) {
    if (OWN_KEYS.has(key)) continue
    if (omitted.has(key)) continue
    let get = (): unknown => value(key)
    if (unentered && key === "initial") get = unenteredInitial
    if (Predicate.isNotUndefined(wiring)) {
      const hidden = wiring.exit
      if (key === "exit" && Predicate.isNotUndefined(hidden)) get = () => hidden(value("exit"))
      const kept = wiring.custom
      if (key === "custom" && Predicate.isNotUndefined(kept)) get = () => kept(() => value("custom"))
      if (key === "animate") get = () => wiring.animate(value("animate"))
      if (key === "style" && Predicate.isNotUndefined(styled)) get = () => styled(value("style"))
    }
    Object.defineProperty(config, key, { get, enumerable: true })
  }
  return { ...self, config: config as WardConfig }
}
