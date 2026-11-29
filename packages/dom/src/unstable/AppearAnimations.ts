/**
 * Appear animations as a DOM binding runs them (#48, ADR-0044): a server-rendered mount animation played
 * in CSS from first paint, and taken over at mount (the **Handoff**).
 *
 * - **Both sides** describe an element's mount animation the same way ({@link AppearHandoff.MountAnimation}): its
 *   starting values, its targets, its own transition and whether motion is reduced. The rule's name
 *   is the hash of that description ({@link keyOf}), so the client tells a Handoff it can continue
 *   from one it can't.
 * - **On a server** the provider holds one render's {@link ServerAppear}. Each element that
 *   qualifies takes a slot (its inline `animation: var(--wardic-aN)`); a Variant child joins its
 *   parent's group, in render order. Once the render is done, `css()` works out each one's timing
 *   (its stagger, its `when`) and writes the head's `<style>`.
 * - **At mount** the spine finds the element's animation ({@link handoffOf}), starts its first legs
 *   that far in, and removes it in its first commit.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672 (PR5-Q2): solid's `appear.ts` but what the spine reads (core's
// `AppearHandoff`), moved to dom for every DOM binding: its server sampler, the key that matches a
// server's to a client's, and the DOM's Handoff reads.
import type * as DefaultTransition from "@wardic/core/DefaultTransition"
import * as Easing from "@wardic/core/Easing"
import type * as Frame from "@wardic/core/Frame"
import * as Machine from "@wardic/core/Machine"
import type * as InterpolatorRegistry from "@wardic/core/InterpolatorRegistry"
import type * as ReducedMotion from "@wardic/core/ReducedMotion"
import type * as Values from "@wardic/core/Values"
import * as Appear from "../Appear.ts"
import type * as DomRenderer from "../DomRenderer.ts"
import * as DomDefaultTransition from "../DomDefaultTransition.ts"
import * as DomPositionalKeys from "../DomPositionalKeys.ts"
import * as OwnValues from "../OwnValues.ts"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Match from "effect/Match"
import * as Option from "effect/Option"
import * as Order from "effect/Order"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import * as Result from "effect/Result"
import * as UndefinedOr from "effect/UndefinedOr"
import * as AppearHandoff from "@wardic/core/unstable/AppearHandoff"
import type * as WardConfig from "./WardConfig.ts"
import * as RetargetLegs from "@wardic/core/unstable/RetargetLegs"
import * as ServerInterpolators from "./ServerInterpolators.ts"
import { DEPTH_MOVES_REASON } from "../internal/appear.ts"
import * as TransformKeys from "../internal/transform-keys.ts"
import type * as VariantTarget from "@wardic/core/unstable/VariantTarget"
import * as VariantTree from "@wardic/core/unstable/VariantTree"

// --- The mount animation, on both sides -------------------------------------------------------

/** What stands in for a function with no easing name: canonical text holding it is no key. */
const UNNAMED = "\u0000unnamed"

/**
 * A value as canonical text: JSON with each object's keys in order, `undefined`s left out, and a
 * function by its easing name (`Easing.nameOf`), else {@link UNNAMED}. Written directly, its cases
 * built once at module load: it runs per element (#69's PR 2).
 */
const textOf: (value: unknown) => string = /*#__PURE__*/ Match.type<unknown>().pipe(
  Match.when(Predicate.isFunction, (fn) => Option.match(Easing.nameOf(fn as Easing.Easing), { onNone: () => UNNAMED, onSome: (easing) => `{"easing":${JSON.stringify(easing)}}` })),
  Match.when(Arr.isArray, (items) => `[${Arr.map(items as ReadonlyArray<unknown>, (item) => textOf(item)).join(",")}]`),
  Match.when(Predicate.isObject, (record) => {
    const keys = Arr.sort(Arr.filter(Object.keys(record), (key) => Predicate.isNotUndefined((record as Record<string, unknown>)[key])), Order.String)
    return `{${Arr.map(keys, (key) => `${JSON.stringify(key)}:${textOf((record as Record<string, unknown>)[key])}`).join(",")}}`
  }),
  Match.orElse((v) => String(JSON.stringify(v))),
)

/** Where a Path's key samples it (#438): nine points, its ends among them. */
const PATH_SAMPLES = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1] as const

/** An axis's number in `values`, its identity 0 when it has none (#438), as the leg reads it on a server. */
const axisIn = (values: Values.Values, key: "x" | "y"): number => UndefinedOr.match(values[key], { onUndefined: () => 0, onDefined: (v) => Number(v) })

/**
 * A mount animation's transition as its key holds it: a Path (#438), a function, as its samples
 * between the mount's ends, so two paths key apart and one path keys the same each time. Sampling it
 * again is safe: an arc's memory of its side changes only with the way it travels.
 */
const keyedTransitionOf = (m: AppearHandoff.MountAnimation): unknown =>
  UndefinedOr.match(m.transition, {
    onUndefined: () => null,
    onDefined: (t: WardConfig.WardicTransition) =>
      UndefinedOr.match(t.path, {
        onUndefined: () => t,
        onDefined: (path) => {
          const from = { x: axisIn(m.from, "x"), y: axisIn(m.from, "y") }
          const at = path(from, { x: UndefinedOr.match(m.to.x, { onUndefined: () => from.x, onDefined: Number }), y: UndefinedOr.match(m.to.y, { onUndefined: () => from.y, onDefined: Number }) })
          return { ...t, path: Arr.map(PATH_SAMPLES, (p) => at(p)) }
        },
      }),
  })

/** A value as canonical text; `None` when a function in it has no easing name. */
const canonical = (value: unknown): Option.Option<string> => Option.filter(Option.some(textOf(value)), (text) => Bool.not(text.includes(UNNAMED)))

/** Each mount animation's canonical starts, targets and transition, by its `from`: both its plays share one. */
// Module state (#460, Q7): a cache held weakly by the object it's for, so it goes with it.
const baseKeys = /*#__PURE__*/ new WeakMap<Values.Values, Option.Option<string>>()

/**
 * The mount animation's key: its starts, targets and transition as one canonical text, and whether
 * motion is reduced. `None` when the transition holds a function with no easing name
 * (`Easing.nameOf`): the server can't tell it from another, so the element keeps its Starting style.
 */
export const keyOf = (m: AppearHandoff.MountAnimation): Option.Option<string> => {
  const base = Option.getOrElse(Option.fromUndefinedOr(baseKeys.get(m.from)), () => {
    // Its held keys (#1004) only when it holds any, so every other key's text is as it was.
    const computed = canonical({ from: m.from, to: m.to, transition: keyedTransitionOf(m), stops: m.stops, ...UndefinedOr.match(heldOf(m), { onUndefined: () => ({}), onDefined: (held) => ({ held }) }) })
    baseKeys.set(m.from, computed)
    return computed
  })
  // A skipped one's (#468) named apart: an unskipped one's name is as it was.
  return Option.map(base, (text) => Bool.match(m.skipped === true, { onTrue: () => `${text}|skipped`, onFalse: () => `${text}|reduced:${m.reduced}` }))
}

/**
 * A Batch's entrance's key (#706, Q9): its keys and each one's transition as a member's change runs them,
 * as canonical text, and whether motion is reduced, or the change is skipped (#468). The server's rule
 * group's, and what a client checks a member's Appear animation against. `None` when a transition holds
 * a function with no easing name: the Batch waits for the JavaScript (Q4).
 */
export const batchKeyOf = (keys: ReadonlyArray<string>, transitions: ReadonlyArray<unknown>, reduced: boolean, skipped: boolean): Option.Option<string> =>
  Option.map(canonical({ keys, transitions }), (text) => Bool.match(skipped, { onTrue: () => `${text}|skipped`, onFalse: () => `${text}|reduced:${reduced}` }))

/** Whether a mount animation plays for ever: its transition repeats for ever, and it isn't skipped (#468), which lands it. */
const playsForever = (m: AppearHandoff.MountAnimation): boolean => Bool.and(m.skipped !== true, AppearHandoff.repeatsForever(m.transition))

/**
 * The transition a server samples: as given, but for one that repeats for ever, two runs and the
 * delay that follows them, with no delay before (one cycle of the CSS, played `infinite`). Two
 * runs, so a cycle is exact for every `repeatType`, `reverse` and `mirror` included.
 */
const sampledTransition = (transition: WardConfig.WardicTransition | undefined): WardConfig.WardicTransition | undefined =>
  Bool.match(AppearHandoff.repeatsForever(transition), {
    onTrue: () => ({ ...transition, delay: 0, repeat: 1 }) as WardConfig.WardicTransition,
    onFalse: () => transition,
  })

/**
 * One machine of a Retarget's legs, run together: each step steps every leg not yet settled, and
 * merges their values over `held`, the keys it holds where they are; it settles with the last. What a
 * server samples. Built with the DOM's
 * Interpolators (a server projects with the DOM's `project`, ADR-0021 decision 2).
 */
const together = (legs: ReadonlyArray<RetargetLegs.Leg>, held: Values.Values | undefined): Machine.Machine<Frame.Frame<Values.Values>> => {
  const machines = Effect.runSync(
    ServerInterpolators.withServerInterpolators(Effect.all(Arr.map(legs, (leg): Effect.Effect<Machine.Machine<Frame.Frame<unknown>>, never, InterpolatorRegistry.InterpolatorRegistry> => machineOfLeg(leg)))),
  )
  return Machine.make({
    settles: true,
    span: { name: "wardic.appear", attributes: { legs: legs.length } },
    start: () => {
      const runs = Arr.map(machines, (machine, i) => ({ step: machine.start(), key: keyOfLeg(legs[i] as RetargetLegs.Leg), last: Option.none<Frame.Frame<unknown>>() }))
      return (dt) => {
        const value: Record<string, number | string> = { ...held }
        const done = Arr.reduce(runs, true, (all, run) => {
          const frame = Option.getOrElse(Option.filter(run.last, (last) => last.done), () => run.step(dt))
          run.last = Option.some(frame)
          Option.match(run.key, {
            onNone: () => Object.assign(value, frame.value as Values.Values),
            onSome: (key) => Object.assign(value, { [key]: frame.value as number }),
          })
          return Bool.and(all, frame.done)
        })
        return { value, done }
      }
    },
  })
}

/** A leg's machine, built: a Blend's through the Interpolators `together` provides. */
const machineOfLeg = (leg: RetargetLegs.Leg): Effect.Effect<Machine.Machine<Frame.Frame<unknown>>, never, InterpolatorRegistry.InterpolatorRegistry> =>
  Bool.match(leg._tag === "Blend", {
    onTrue: () => (leg as Extract<RetargetLegs.Leg, { _tag: "Blend" }>).machine(),
    onFalse: () => Effect.sync(() => (leg as Exclude<RetargetLegs.Leg, { _tag: "Blend" }>).machine() as Machine.Machine<Frame.Frame<unknown>>),
  })

/** The key a Follow leg's single value is: its own. */
const keyOfLeg = (leg: RetargetLegs.Leg): Option.Option<string> =>
  Bool.match(leg._tag === "Follow", { onTrue: () => Option.some((leg as Extract<RetargetLegs.Leg, { _tag: "Follow" }>).key), onFalse: () => Option.none() })

/** The DOM's Positional keys, which a server's reduced rule snaps (ADR-0029, ADR-0036). */
const DOM_POSITIONAL: ReducedMotion.PositionalKeys["Service"] = { isPositional: DomPositionalKeys.isPositional }

/** The DOM's Default transition, which a key with no transition defined samples as the client runs it (ADR-0051). */
const DOM_DEFAULTS: DefaultTransition.DefaultTransition["Service"] = { transitionFor: DomDefaultTransition.transitionFor, keyframes: DomDefaultTransition.keyframes }

/**
 * Whether a value's own transition drives one of its keys while anything repeats for ever (#301): one
 * CSS cycle can't hold a key that stops beside one that repeats, nor two cycles' lengths. With every
 * key on the transition's own fields (a `layout` entry alone), it plays as before.
 */
const foreverByValue = (m: AppearHandoff.MountAnimation): boolean => {
  const entries = RetargetLegs.entriesOf(m.transition)
  if (Predicate.isUndefined(entries)) return false
  const runsOn = Arr.map(Rec.keys(m.to), (key) => RetargetLegs.transitionForKey(m.transition, key))
  if (Arr.every(runsOn, (transition) => transition === entries.own)) return false
  return Bool.or(AppearHandoff.repeatsForever(m.transition), Arr.some(runsOn, AppearHandoff.repeatsForever))
}

/**
 * The keys a mount animation's rule holds in every stop: its transform keys left where they are, when its
 * rule writes a `transform`, which replaces the element's whole: beside a moving transform key, and in
 * every stop of a layout node's, drawn through its projection, and of a templated element's. `undefined`
 * with none, and when the rule writes no `transform`, the element's own style holding them.
 */
// #1004 (ADR-0044, *Amendment (#1004)*): one left out jumped while the CSS played, and back at the Handoff.
const heldOf = (m: AppearHandoff.MountAnimation): Values.Values | undefined => {
  if (Predicate.isUndefined(m.held)) return undefined
  if (Bool.not(writesTransform(m))) return undefined
  const held = Rec.filter(m.held, (_, key) => TransformKeys.isTransformKey(key))
  if (Rec.isEmptyRecord(held)) return undefined
  return held
}

/** Whether a mount animation's rule writes a `transform` in its stops: a transform key moves, or it's a layout node's or a templated element's. */
const writesTransform = (m: AppearHandoff.MountAnimation): boolean =>
  Bool.or(Bool.or(m.layout, Predicate.isNotUndefined(m.template)), Arr.some(Rec.keys(m.to), TransformKeys.isTransformKey))

/** A mount animation's spec for the DOM's sampler, or why it has none. */
export const specOf = (m: AppearHandoff.MountAnimation): Result.Result<Appear.Spec, string> =>
  Option.match(keyOf(m), {
    onNone: () => Result.fail("its transition holds a function with no easing name"),
    onSome: (key) => {
      const skipped = m.skipped === true
      if (Bool.and(Bool.not(skipped), foreverByValue(m))) return Result.fail("a value's own transition repeats for ever beside another")
      const forever = playsForever(m)
      const transition = Bool.match(skipped, { onTrue: () => m.transition, onFalse: () => sampledTransition(m.transition) })
      const repeatDelay = UndefinedOr.match(m.transition, { onUndefined: () => 0, onDefined: (t) => Option.getOrElse(Option.fromUndefinedOr((t as Machine.AnimateOptions).repeatDelay), () => 0) })
      return Result.succeed({
        key,
        tag: m.tag,
        infinite: forever,
        projected: m.layout,
        template: m.template,
        // Skipped (#468): every key's snap, landing on its first frame, a rule of 0 s.
        machine: () => {
          // Its held keys as where the element is now, the client's snapshot (#1019): a Path's axis that isn't a
          // number, there, takes it no path, as on the client.
          const legs = together(RetargetLegs.legsOf(m.from, m.to, transition, m.reduced, skipped, DOM_POSITIONAL, DOM_DEFAULTS, RetargetLegs.NO_VELOCITY, undefined, m.stops, undefined, m.held), heldOf(m))
          return Bool.match(forever, { onTrue: () => Machine.holdAfter(legs, repeatDelay), onFalse: () => legs })
        },
      })
    },
  })

/**
 * Why a mount animation can't play before hydration, or `None` when it can (decision 4): a key
 * starting from anything but `initial`, a value the DOM reads from the element (`auto`, `var()`),
 * a start that can't take its target's shape (a length pair in two units), or the element's own
 * depth, `transformPerspective`, which CSS blends unlike Wardic. `to` holds the keys that move.
 */
// #887 (ADR-0073, *Amendment (#887)*, Q13): the depth, as a Batch's rule leaves it (`appear.ts`'s `DEPTH_MOVES_REASON`).
export const unplayable = (initial: Values.Values, to: Values.Values): Option.Option<string> =>
  Arr.findFirst(Rec.toEntries(to), ([key, target]) =>
    Option.match(Option.fromUndefinedOr(initial[key]), {
      onNone: () => Option.some(`${key} starts from the element's own value (no initial)`),
      onSome: (start) =>
        Bool.match(Bool.or(readsElement(start), readsElement(target)), {
          onTrue: () => Option.some(`${key} is a value the DOM reads from the element`),
          onFalse: () =>
            // A start that can't take its target's shape, a length in another unit among them (ADR-0024).
            Bool.match(Option.isNone(OwnValues.valueLike(start, target)), {
              onTrue: () => Option.some(`${key}'s start and target don't take one shape`),
              onFalse: () => Bool.match(key === TransformKeys.PERSPECTIVE, { onTrue: () => Option.some(DEPTH_MOVES_REASON), onFalse: () => Option.none() }),
            }),
        }),
    }))

/** Whether a value is one the DOM reads from the element: `auto`, or a custom property. */
const readsElement = (value: number | string): boolean => Predicate.isString(value) && /\bauto\b|var\(/.test(value)

/** Whether an `initial` value, coerced to its target's shape, is that target: its key starts no leg (#448). */
const atTarget = (start: number | string | undefined, target: number | string): boolean =>
  Option.exists(OwnValues.valueLike(start, target), (like) => like === target)

// --- The server --------------------------------------------------------------------------------

/** A variant parent's orchestration, on a server: its children in render order, its stagger and `when`. */
export interface AppearGroup {
  readonly leader: Entry
  readonly stagger: VariantTree.WardicStaggerConfig
  readonly when: "beforeChildren" | "afterChildren" | undefined
  readonly children: Array<Entry>
}

/** One element's place in a server render's Appear animations. */
export interface Entry {
  /** Its mount animation per motion setting, or why it has none; `None` when nothing animates. */
  readonly plays: { readonly normal: Option.Option<Result.Result<AppearHandoff.MountAnimation, string>>; readonly reduced: Option.Option<Result.Result<AppearHandoff.MountAnimation, string>> }
  readonly slot: Option.Option<Appear.Slot>
  /** The group it staggers in, as a Variant child. */
  readonly group: Option.Option<AppearGroup>
  /** Why it was ruled out after it rendered: its user style, read when `ward()` is called (ADR-0044, decision 4). */
  readonly vetoes: Array<string>
  /**
   * Whether it follows the user's preference (`"user"`, #434): its reduced play goes under the head's
   * media query. With `"always"` or `"never"` its plays are already that setting's.
   */
  readonly user: boolean
  /** Whether it's skipped (#468): its rule lands on first paint, and its own stagger holds it back no more than its client does. */
  readonly skipped: boolean
  /** Its tag, and the keys its mount animates: what names it when the provider explains (#585). */
  readonly tag: string | undefined
  readonly to: Option.Option<Values.Values>
}

/** One server render's Appear animations: the provider's (ADR-0044, decisions 3 and 5). */
export interface ServerAppear {
  /** The provider's reduced motion: an element's, unless its nearest `WardicConfig` sets its own (#434). */
  readonly reducedMotion: ReducedMotion.Config
  /**
   * An element's entry, and its inline `animation` when it plays: its plays as its reduced motion has
   * them, `setting` (its nearest `WardicConfig`'s, #434) else the provider's. A skipped one's (#468)
   * are one play in both slots, whatever its reduced motion.
   */
  readonly enter: (
    animation: { readonly normal: Option.Option<Result.Result<AppearHandoff.MountAnimation, string>>; readonly reduced: Option.Option<Result.Result<AppearHandoff.MountAnimation, string>> },
    group: Option.Option<AppearGroup>,
    setting: ReducedMotion.Config | undefined,
    skipped: boolean,
    /** Its tag and its targets at mount, which name it when the provider explains (#585). */
    tag: string | undefined,
    to: Option.Option<Values.Values>,
    /** Its slot's name under `--wardic-a`, when the binding names it ({@link Appear.Sheet.slot}; #794); the sheet's count without. */
    slot?: string | undefined,
  ) => {
    readonly entry: Entry
    readonly animation: Option.Option<string>
    /**
     * Entered after the shell was flushed, so in a chunk a stream sends later (#245), and no late
     * element around it: the chunk's root, which puts the chunk's `<style>` after itself.
     */
    readonly chunkRoot: boolean
    readonly late: boolean
  }
  /** A variant parent's group, its children to come. */
  readonly group: (leader: Entry, transition: WardConfig.WardicTransition | undefined) => AppearGroup
  /**
   * The head's CSS, once the shell is done: every element entered so far, its timing worked out,
   * and the rules. Called once, by the provider's `useAssets`: what enters after is late (#245).
   */
  readonly css: () => string
  /** Render a late element's subtree: an element inside it isn't a chunk's root (#245). */
  readonly within: <A>(late: boolean, render: () => A) => A
  /**
   * A late chunk's CSS (#245): the rules and timings of every element entered since the last
   * write, those the head sent left out; "" for none. The Solid 2 binding hands it to `useHead`,
   * which streams it with the chunk as a head patch (#209 PR 4a).
   */
  readonly chunkCss: () => string
  /**
   * A late chunk's `<style>` (#245), as server text: {@link chunkCss} in a `<style>`. The Solid 1
   * binding's chunk root's thunk asks for it once the chunk has rendered.
   */
  readonly chunk: () => string
  /** The nonce the page's Content Security Policy gives inline styles, which each `<style>` carries (#618, P1). */
  readonly nonce: string | undefined
  /**
   * A Batch's rule group's slot (#706): `play`'s rule, and `reduced`'s under the media query when given;
   * each member's style its own values, the slot and its delay. In the head's CSS, or a late chunk's.
   */
  readonly batch: (play: Appear.BatchKeyframes, reduced?: Appear.BatchKeyframes | undefined) => Appear.BatchSlot
  /** Says why a Batch, or one of its members, named by `name`, waits for the JavaScript, when the provider explains (#585, #706). */
  readonly waits: (name: string, reason: string) => void
}

/** No transition: no orchestration. */
const NO_TRANSITION: WardConfig.WardicTransition = {}

/** An element's reduced motion (#434): its nearest config's, else the provider's. */
const settingOr = (setting: ReducedMotion.Config | undefined, provider: ReducedMotion.Config): ReducedMotion.Config => {
  if (Predicate.isNotUndefined(setting)) return setting
  return provider
}

/**
 * An element's plays under its reduced motion (#434): `"always"` plays its reduced one in both
 * settings, `"never"` its normal one, and `"user"` each in its own, the reduced under the media query.
 */
const playsUnder = (plays: Entry["plays"], setting: ReducedMotion.Config): Entry["plays"] => {
  if (setting === "always") return { normal: plays.reduced, reduced: plays.reduced }
  if (setting === "never") return { normal: plays.normal, reduced: plays.normal }
  return plays
}

/** Whether an entry follows the user's preference (#434). */
const isUser = (entry: Entry): boolean => entry.user

/**
 * What a provider's `appear` explains with (#585): with `"explain"`, a Warning for each element that
 * waits for the JavaScript, logged as the render finds it with Effect's own logger, since a server
 * builds no runtime from the app's `env`; nothing otherwise.
 */
export const explainerOf = (appear: boolean | "explain" | undefined): ((message: string) => void) | undefined => {
  if (appear !== "explain") return undefined
  return (message) => Effect.runSync(Effect.logWarning(message))
}

/** Why an element's own `animation` in its style rules its Appear animation out (decision 4): the one CSS animation it has would be taken. What each binding's veto says. */
export const OWN_ANIMATION = "its own style sets an animation"

/**
 * A render's Appear animations from a provider's settings (decisions 3 and 5): none with `appear:
 * false`; else {@link serverAppear} under `reducedMotion`, the user's preference with none set, the
 * explainer `appear` asks for (#585) and the `nonce` (#618). Each binding's provider makes its own
 * through it, Foldkit's walk too (#794).
 */
export const serverAppearUnder = (appear: boolean | "explain" | undefined, reducedMotion: ReducedMotion.Config | undefined, nonce: string | undefined): ServerAppear | undefined => {
  if (appear === false) return undefined
  return serverAppear(UndefinedOr.match(reducedMotion, { onUndefined: (): ReducedMotion.Config => "user", onDefined: identity }), explainerOf(appear), nonce)
}

/** An element as the provider's explanation names it (#585): its tag and the keys its mount animates. */
const nameOf = (entry: Entry): string => {
  const element = UndefinedOr.match(entry.tag, { onUndefined: () => "an element", onDefined: (tag) => `<${tag}>` })
  return Option.match(entry.to, { onNone: () => element, onSome: (to) => `${element} (${Rec.keys(to).join(", ")})` })
}

/**
 * A server render's Appear animations, for a provider whose reduced motion is `reducedMotion`. With
 * `explain` (the provider's `appear="explain"`, #585), it says why each element that doesn't play
 * waits for the JavaScript, as it finds out; without it, nothing is kept or said.
 */
export const serverAppear = (reducedMotion: ReducedMotion.Config, explain?: (message: string) => void, nonce?: string): ServerAppear => {
  const sheet = Appear.sheet()
  const entries: Array<Entry> = []
  /** Says why what `name` names waits for the JavaScript, when the provider explains. */
  const waitsNamed = (name: string, reason: string): void => {
    if (Predicate.isNotUndefined(explain)) explain(`wardic.appear: ${name} waits for the JavaScript: ${reason}`)
  }
  /** Says why `entry` waits for the JavaScript, when the provider explains. */
  const waits = (entry: Entry, reason: string): void => waitsNamed(nameOf(entry), reason)
  // The shell is flushed once the head's CSS is asked for: what enters after is late (#245).
  let flushed = false
  // The entries written so far, and how deep the render is in late elements.
  let written = 0
  let lateDepth = 0
  /** The entries since the last write, now written. */
  const nextBatch = (): ReadonlyArray<Entry> => {
    const batch = entries.slice(written)
    written = entries.length
    return batch
  }
  /** A batch's timing, each slot defined, and the sheet's CSS for them (decision 5). */
  const write = (batch: ReadonlyArray<Entry>): string => {
    // Each entry's plays are its own setting's (#434): the normal ones always, the reduced ones under
    // the media query when an entry follows the user.
    // A `delayChildren` function that throws, reported once a write (#979).
    const delays = VariantTree.eventDelayFailuresOf(VariantTree.ON_SERVER)
    const resolve = (pick: "normal" | "reduced") => timings(batch, pick, delays)
    const normal = resolve("normal")
    const reduced = Bool.match(Arr.some(batch, isUser), { onTrue: () => Option.some(resolve("reduced")), onFalse: () => Option.none<Timings>() })
    const settings = Arr.prepend(Option.toArray(reduced), normal)
    // Most renders write no SVG geometry: no group pass.
    const supports = Bool.match(Arr.some(settings, (byEntry) => byEntry.geometry), {
      onTrue: () => groupSupports(batch, settings),
      onFalse: () => () => NO_SUPPORTS,
    })
    Arr.forEach(batch, (entry) =>
      Option.map(entry.slot, (slot) => {
        const play = UndefinedOr.getOrThrow(normal.get(entry))
        const reducedPlay = Option.map(Option.filter(reduced, () => entry.user), (byEntry) => UndefinedOr.getOrThrow(byEntry.get(entry)))
        const defined = Result.flatMap(play, (p) =>
          Option.match(reducedPlay, {
            onNone: () => slot.define(p, undefined, supports(entry)),
            onSome: (r) => Result.flatMap(r, (rp) => slot.define(p, rp, supports(entry))),
          }))
        Result.match(defined, { onFailure: (reason) => waits(entry, reason), onSuccess: () => undefined })
      }))
    return sheet.css()
  }
  const plays = (animation: Entry["plays"]): boolean =>
    Bool.or(Option.exists(animation.normal, Result.isSuccess), Option.exists(animation.reduced, Result.isSuccess))
  const chunkCss = (): string => write(nextBatch())
  return {
    reducedMotion,
    enter: (given, group, setting, skipped, tag, to, name) => {
      // Skipped (#468): its one play in both slots, under no media query.
      const own = Bool.match(skipped, { onTrue: (): ReducedMotion.Config => "never", onFalse: () => settingOr(setting, reducedMotion) })
      const animation = playsUnder(given, own)
      const slot = Option.liftPredicate(animation, plays).pipe(Option.map(() => sheet.slot(name)))
      const entry: Entry = { plays: animation, slot, group, vetoes: [], user: own === "user", skipped, tag, to }
      // Why it plays neither: its normal play's reason, its reduced one's when that differs (#585).
      if (Predicate.isNotUndefined(explain)) {
        const reasons = Arr.dedupe(Arr.flatMap([animation.normal, animation.reduced], (play) => Option.toArray(Option.flatMap(play, (p) => Result.getFailure(p)))))
        Arr.forEach(reasons, (reason) => waits(entry, reason))
      }
      entries.push(entry)
      Option.map(group, (g) => g.children.push(entry))
      return { entry, animation: Option.map(slot, (s) => s.animation), late: flushed, chunkRoot: Bool.and(flushed, lateDepth === 0) }
    },
    within: (late, render) => {
      // Per element on a server: a guard, no allocation.
      if (Bool.not(late)) return render()
      lateDepth++
      try {
        return render()
      } finally {
        lateDepth--
      }
    },
    chunkCss,
    chunk: () => Appear.chunkStyle(chunkCss(), nonce),
    nonce,
    batch: (play, reduced) => sheet.batch(play, reduced),
    waits: waitsNamed,
    group: (leader, transition) => {
      const { staggerChildren = 0, delayChildren = 0, from = "first", staggerDirection = 1, when } = UndefinedOr.match(transition, {
        onUndefined: () => NO_TRANSITION,
        onDefined: (t: WardConfig.WardicTransition) => t,
      })
      return { leader, stagger: { amount: staggerChildren, delayChildren, from, direction: staggerDirection }, when, children: [] }
    },
    css: () => {
      flushed = true
      return write(nextBatch())
    },
  }
}

/**
 * Each entry's play for one motion setting: its spec and its delay, or why it has none. A Variant
 * child starts after its stagger (`delayChildren` plus its place, ADR-0007), and after its parent
 * settles under `when: "beforeChildren"`; a parent under `"afterChildren"` starts once its last
 * child settles. A start that depends on an element with no rule has none.
 *
 * Timed a batch at a time (#245): the shell's, then each late chunk's, whose CSS starts when the
 * chunk lands. A late Variant child of a group led earlier is a fresh mount from then: its stagger
 * is among that group's children in its batch, and it doesn't wait on the leader (decision 5 of
 * *Amendment (#245)*). The shell's batch is every entry, so nothing changes for it.
 */
const timings = (entries: ReadonlyArray<Entry>, pick: "normal" | "reduced", delays: VariantTree.DelayFailures): Timings => {
  const memo = new Map<Entry, Result.Result<{ readonly play: TimedPlay; readonly settled: number }, string>>()
  let geometry = false
  const inBatch = new Set(entries)
  // Each group's children in this batch, once a group.
  const batchChildren = new Map<AppearGroup, ReadonlyArray<Entry>>()
  const childrenOf = (g: AppearGroup): ReadonlyArray<Entry> =>
    Option.getOrElse(Option.fromUndefinedOr(batchChildren.get(g)), () => {
      const children = Arr.filter(g.children, (child) => inBatch.has(child))
      batchChildren.set(g, children)
      return children
    })
  /** An entry's spec and rule, or why it has none; a missing play (nothing animates) is a rule of 0 s. */
  const ruleOf = (entry: Entry): Result.Result<Option.Option<{ readonly spec: Appear.Spec; readonly rule: Appear.Keyframes }>, string> =>
    Arr.match(entry.vetoes, {
      onNonEmpty: (vetoes) => Result.fail(vetoes.join("; ")),
      onEmpty: () => playOf(entry),
    })
  const playOf = (entry: Entry): Result.Result<Option.Option<{ readonly spec: Appear.Spec; readonly rule: Appear.Keyframes }>, string> =>
    Option.match(entry.plays[pick], {
      onNone: () => Result.succeed(Option.none()),
      onSome: (animation) =>
        Result.flatMap(Result.flatMap(animation, specOf), (spec) => Result.map(Appear.keyframes(spec), (rule) => Option.some({ spec, rule }))),
    })
  /** The seconds from first paint to when `entry` starts, and its play. */
  const timingOf = (entry: Entry): Result.Result<{ readonly play: TimedPlay; readonly settled: number }, string> =>
    Option.getOrElse(Option.fromUndefinedOr(memo.get(entry)), () => {
      const computed = Result.flatMap(ruleOf(entry), (rule) =>
        Result.map(startOf(entry), (start) => {
          const spec = Option.match(rule, { onNone: () => undefined, onSome: (r) => r.spec })
          // A forever-repeating rule is a cycle: its own delay plays before it, and it never settles.
          const mount = Option.match(entry.plays[pick], { onNone: () => undefined, onSome: (p) => Result.match(p, { onFailure: () => undefined, onSuccess: identity }) })
          const transition = UndefinedOr.map(mount, (m) => m.transition)
          const forever = UndefinedOr.match(mount, { onUndefined: () => false, onDefined: playsForever })
          const before = Bool.match(forever, { onTrue: () => AppearHandoff.ownDelayOf(transition), onFalse: () => 0 })
          const settled = Option.match(rule, { onNone: () => 0, onSome: (r) => Bool.match(forever, { onTrue: () => Number.POSITIVE_INFINITY, onFalse: () => r.rule.settled }) })
          const supports = Option.match(rule, { onNone: () => NO_SUPPORTS, onSome: (r) => r.rule.supports })
          geometry = Bool.or(geometry, Arr.isReadonlyArrayNonEmpty(supports))
          return { play: { spec: spec as Appear.Spec, delay: start + before, supports }, settled: start + before + settled }
        }))
      memo.set(entry, computed)
      return computed
    })
  /** When `entry` starts: its stagger, after its parent under `beforeChildren`, after its children under `afterChildren`. */
  const startOf = (entry: Entry): Result.Result<number, string> =>
    Result.flatMap(afterParent(entry), (afterLeader) => Result.map(afterChildren(entry), (afterKids) => Math.max(afterLeader, afterKids) + ownStaggerOf(entry, childrenOf, delays)))
  // A leader written earlier started at first paint: a late child doesn't wait on it.
  const afterParent = (entry: Entry): Result.Result<number, string> =>
    Option.match(Option.filter(entry.group, (g) => Bool.and(g.when === "beforeChildren", inBatch.has(g.leader))), {
      onNone: () => Result.succeed(0),
      onSome: (g) =>
        Result.flatMap(
          Result.mapError(Result.map(timingOf(g.leader), (t) => t.settled), (reason) => `its parent has no rule (${reason})`),
          (settled) => Bool.match(Number.isFinite(settled), { onTrue: () => Result.succeed(settled), onFalse: () => Result.fail("its parent never settles") }),
        ),
    })
  const afterChildren = (entry: Entry): Result.Result<number, string> =>
    Option.match(Option.fromUndefinedOr(groupsLed.get(entry)), {
      onNone: () => Result.succeed(0),
      onSome: (g) =>
        Bool.match(g.when === "afterChildren", {
          onFalse: () => Result.succeed(0),
          onTrue: () =>
            Result.mapError(
              Result.map(Result.all(Arr.map(childrenOf(g), timingOf)), (kids) => Arr.reduce(kids, 0, (latest, t) => Math.max(latest, t.settled))),
              (reason) => `a child has no rule (${reason})`,
            ),
        }),
    })
  const groupsLed = new Map<Entry, AppearGroup>()
  Arr.forEach(entries, (entry) => Option.map(entry.group, (g) => groupsLed.set(g.leader, g)))
  const plays = new Map(Arr.map(entries, (entry) => [entry, Result.flatMap(timingOf(entry), (t) => Bool.match(Predicate.isUndefined(t.play.spec), {
    onTrue: () => Result.fail("nothing animates"),
    onFalse: () => Result.succeed(t.play),
  }))] as const))
  return Object.assign(plays, { geometry })
}

/** Each entry's play for one motion setting, and whether any of their rules writes SVG geometry. */
type Timings = Map<Entry, Result.Result<TimedPlay, string>> & { readonly geometry: boolean }

/** An element's play, with the SVG geometry properties its rule writes (#245, `Appear.Keyframes.supports`). */
interface TimedPlay extends Appear.Play {
  readonly supports: ReadonlyArray<string>
}

const NO_SUPPORTS: ReadonlyArray<string> = []

/**
 * The SVG geometry properties each entry's orchestrated group writes, over every play (#245,
 * `Appear.Keyframes.supports`): the whole tree a top leader orchestrates is defined under one
 * `@supports`, so a browser without them keeps all of it at its Starting style, not part of it
 * (decision 4: an element qualifies whole, and so does what it orchestrates). Per element on a
 * server: a render whose rules write none (most) pays a look at each play.
 */
const groupSupports = (
  entries: ReadonlyArray<Entry>,
  settings: ReadonlyArray<Map<Entry, Result.Result<TimedPlay, string>>>,
): ((entry: Entry) => ReadonlyArray<string>) => {
  /** The leader at the top of an entry's orchestration: itself, outside any group. */
  const topOf = (entry: Entry): Entry => Option.match(entry.group, { onNone: () => entry, onSome: (g) => topOf(g.leader) })
  /** What an entry's own rules write, over every play. */
  const own = (entry: Entry): ReadonlyArray<string> =>
    Arr.flatMap(settings, (byEntry) =>
      Option.match(Option.fromUndefinedOr(byEntry.get(entry)), {
        onNone: () => NO_SUPPORTS,
        onSome: (play) => Result.match(play, { onFailure: () => NO_SUPPORTS, onSuccess: (p) => p.supports }),
      }))
  const byTop = new Map<Entry, ReadonlyArray<string>>()
  Arr.forEach(entries, (entry) =>
    Arr.match(own(entry), {
      onEmpty: () => undefined,
      onNonEmpty: (mine) => {
        const top = topOf(entry)
        byTop.set(top, Arr.appendAll(Option.getOrElse(Option.fromUndefinedOr(byTop.get(top)), () => NO_SUPPORTS), mine))
      },
    }))
  return (entry) =>
    Bool.match(byTop.size === 0, {
      onTrue: () => NO_SUPPORTS,
      onFalse: () => Option.getOrElse(Option.fromUndefinedOr(byTop.get(topOf(entry))), () => NO_SUPPORTS),
    })
}

/** An entry's own stagger: none when it's skipped (#468), as its client's snap has no delay; its `when` waits still hold. */
const ownStaggerOf = (entry: Entry, childrenOf: (g: AppearGroup) => ReadonlyArray<Entry>, delays: VariantTree.DelayFailures): number => {
  if (entry.skipped) return 0
  return staggerOf(entry, childrenOf, delays)
}

/**
 * A Variant child's stagger: its parent's `delayChildren` plus its place (ADR-0007), as the client
 * works it out, among the group's children in its batch (`childrenOf`, #245).
 */
const staggerOf = (entry: Entry, childrenOf: (g: AppearGroup) => ReadonlyArray<Entry>, delays: VariantTree.DelayFailures): number =>
  Option.match(entry.group, {
    onNone: () => 0,
    onSome: (g) => {
      const children = childrenOf(g)
      const n = children.length
      const i = children.indexOf(entry)
      return VariantTree.childDelayOf(g.stagger, i, n, delays)
    },
  })

/** What the server knows of an element when it renders it. */
export interface ServerElement {
  /** The element's own `appear` (the provider's is the render's {@link ServerAppear}). */
  readonly appear: boolean | undefined
  readonly tag: string | undefined
  /** Its starting values: `initial`, an inherited `initial` name, or `animate` under `initial={false}`. */
  readonly initial: Values.Values
  /** Its targets at mount: `animate`, or an inherited variant name resolved against its `variants`; `None` with neither. */
  readonly to: Option.Option<Values.Values>
  /** Its targets' Keyframes (#429), each such key's value in `to` their last stop; `undefined` with none. */
  readonly keyframes: VariantTarget.Keyframes | undefined
  /** Whether its mount starts at its `animate` (#448, `startsQuiet`): nothing plays, its Keyframes included (#429). */
  readonly quiet: boolean
  /** Its own transition, else the one it inherits (ADR-0007). */
  readonly transition: WardConfig.WardicTransition | undefined
  /** Whether it's a layout node (`layout` or `layoutId`): drawn through its projection at rest (#245). */
  readonly layout: boolean
  /** Its **Transform template** (#443), when it has one. */
  readonly template?: DomRenderer.TransformTemplate | undefined
  /** The group it staggers in, as a Variant child: its parent's (`node.inherited`). */
  readonly group: Option.Option<AppearGroup>
  /** Whether it orchestrates its Variant children: it has variants of its own (ADR-0007). */
  readonly leads: boolean
  /** Its own transition, whose stagger and `when` its Variant children follow. */
  readonly ownTransition: WardConfig.WardicTransition | undefined
  /** Its nearest `WardicConfig`'s reduced motion (#434), over the provider's: `undefined` for none. */
  readonly reducedMotion?: ReducedMotion.Config | undefined
  /** Whether its nearest `WardicConfig` skips its animations (#468). Its transition's own `skipAnimations` counts too. */
  readonly skipAnimations?: boolean | undefined
  /** Its slot's name under `--wardic-a`, when the binding names it by the element's place (#794); the sheet's count without. */
  readonly slot?: string | undefined
}

/**
 * An element's entry in a server render's Appear animations: its inline `animation` when it plays
 * one, and the group its Variant children join when it leads one.
 */
export const enterServer = (
  appear: ServerAppear,
  el: ServerElement,
): {
  readonly animation: Option.Option<string>
  readonly group: Option.Option<AppearGroup>
  readonly veto: (reason: string) => void
  /** Rendered after the shell (#245): in a late chunk, and that chunk's root when no late element is around it. */
  readonly late: boolean
  readonly chunkRoot: boolean
} => {
  // Its starts and targets once, both plays sharing them (and so their key's text, `keyOf`). A key
  // already at its target, coerced to its shape, is left out, as the client's first Retarget starts
  // it no leg (#448), unless its transition kicks it (#1018); a Keyframes key never is, and starts at
  // its first stop, unless the mount starts at its `animate`, when nothing plays (#429, Motion's).
  // The keys left out stay still, held where they are (#1004), as the client writes them beside the moving ones.
  const mount = Option.flatMap(el.to, (to) => {
    // One at its target moves when its transition kicks it, as the client's does (#1018), unless the mount
    // starts at its `animate`, when nothing plays (#475): a quiet mount never asks. A number alone: a string,
    // the element's own `auto` among them, isn't kicked, and is left out, so its element's other keys play.
    const kicked = (target: number | string, key: string): boolean => {
      if (el.quiet) return false
      if (Bool.not(Predicate.isNumber(target))) return false
      return RetargetLegs.givesVelocity(el.transition, key)
    }
    const moves = (target: number | string, key: string): boolean =>
      Bool.match(hasStops(el.keyframes, key), {
        onTrue: () => Bool.not(el.quiet),
        onFalse: () => Bool.match(atTarget(el.initial[key], target), { onTrue: () => kicked(target, key), onFalse: () => true }),
      })
    // A Path couples `x` and `y` (#438): with either moving, the other goes along it from its own value, as the
    // client's spine has it (#1019), a number alone: one that isn't takes no path on the client either. The still
    // keys are `moves`'s, so one it puts back stays held, as the client keeps it among its keys already there:
    // both sides' mount animations match.
    const moving = RetargetLegs.withPathAxes(Rec.filter(to, moves), Rec.filter(to, (target) => Predicate.isNumber(target)), el.transition)
    // With them, the keys only `initial` sets, which stay where it put them (#1022), as the client keeps them.
    const still = { ...Rec.filter(el.initial, (_, key) => Bool.not(Object.hasOwn(to, key))), ...Rec.filter(to, (target, key) => Bool.not(moves(target, key))) }
    return Bool.match(Rec.isEmptyRecord(moving), {
      onTrue: () => Option.none(),
      onFalse: () =>
        Option.some(Result.map(playable(el, moving), (prepared): RetargetLegs.KeyframesStart & { readonly to: Values.Values; readonly still: Values.Values } => ({ ...startedOf(prepared, el.keyframes), still }))),
    })
  })
  // Skipped (#468): its config's, or its whole transition's own, as the client's legs read them.
  const skipped = Bool.or(el.skipAnimations === true, UndefinedOr.match(el.transition, { onUndefined: () => false, onDefined: (t) => t.skipAnimations === true }))
  const play = (reduced: boolean): Option.Option<Result.Result<AppearHandoff.MountAnimation, string>> =>
    Option.map(mount, (prepared) =>
      Result.map(prepared, ({ from, to, stops, still }): AppearHandoff.MountAnimation => ({
        tag: el.tag,
        from,
        to,
        transition: el.transition,
        reduced,
        layout: el.layout,
        stops,
        ...AppearHandoff.skippedField(skipped),
        ...UndefinedOr.match(el.template, { onUndefined: () => ({}), onDefined: (template) => ({ template }) }),
        held: still,
      })))
  const plays = Bool.match(skipped, {
    onTrue: () => {
      const one = play(false)
      return { normal: one, reduced: one }
    },
    onFalse: () => ({ normal: play(false), reduced: play(true) }),
  })
  const { entry, animation: inline, late, chunkRoot } = appear.enter(plays, el.group, el.reducedMotion, skipped, el.tag, el.to, el.slot)
  return {
    late,
    chunkRoot,
    animation: inline,
    group: Option.liftPredicate(entry, () => el.leads).pipe(Option.map((leader) => appear.group(leader, el.ownTransition))),
    veto: (reason) => {
      entry.vetoes.push(reason)
    },
  }
}

/** Whether `key` has Keyframes in `keyframes` (#429). */
const hasStops = (keyframes: VariantTarget.Keyframes | undefined, key: string): boolean => {
  if (Predicate.isUndefined(keyframes)) return false
  return Object.hasOwn(keyframes, key)
}

/** A mount's starts with its Keyframes resolved (#429, `keyframesFrom`), as the client's first Retarget resolves them. */
const startedOf = (prepared: { readonly from: Values.Values; readonly to: Values.Values }, keyframes: VariantTarget.Keyframes | undefined): RetargetLegs.KeyframesStart & { readonly to: Values.Values } =>
  UndefinedOr.match(keyframes, {
    onUndefined: () => ({ from: prepared.from, to: prepared.to, stops: undefined }),
    onDefined: (byKey) => ({ ...RetargetLegs.keyframesFrom(prepared.from, prepared.to, byKey), to: prepared.to }),
  })

/** An element's starts and targets, or why its mount animation can't play before hydration (decision 4). */
const playable = (el: ServerElement, to: Values.Values): Result.Result<{ readonly from: Values.Values; readonly to: Values.Values }, string> => playableMatch({ el, to })

/** {@link playable}'s cases, built once at module load: it runs per element (#69's PR 2). */
const playableMatch: (input: { readonly el: ServerElement; readonly to: Values.Values }) => Result.Result<{ readonly from: Values.Values; readonly to: Values.Values }, string> =
  /*#__PURE__*/ Match.type<{ readonly el: ServerElement; readonly to: Values.Values }>().pipe(
    Match.when({ el: { appear: false } }, () => Result.fail("appear={false}")),
    Match.orElse(({ el, to }) =>
      Option.match(unplayable(el.initial, to), {
        onSome: (reason): Result.Result<{ readonly from: Values.Values; readonly to: Values.Values }, string> => Result.fail(reason),
        onNone: () => Result.succeed({ from: Rec.map(to, (target, key) => Option.getOrThrow(OwnValues.valueLike(el.initial[key] as number | string, target))), to }),
      })),
  )

/** Whether a user style sets an `animation` of its own: the element's one CSS animation would be taken. */
export const setsAnimation: (css: object | string | undefined) => boolean = /*#__PURE__*/ Match.type<object | string | undefined>().pipe(
  Match.when(Predicate.isString, (text) => /(^|;)\s*animation(-name)?\s*:/i.test(text)),
  Match.when(Predicate.isObject, (record) => Bool.or(Object.hasOwn(record, "animation"), Object.hasOwn(record, "animationName"))),
  Match.orElse(() => false),
)

// --- The Handoff -------------------------------------------------------------------------------

/** A Handoff in the DOM: its animation, which development's check matches against the mount animation (`checkHandoff`). */
export interface DomHandoff extends AppearHandoff.Handoff {
  readonly animation: Animation
}

/** Whether `node` is a shadow root: a fragment with a host. */
const isShadowRoot = (node: Node): node is ShadowRoot =>
  Bool.and(node.nodeType === Node.DOCUMENT_FRAGMENT_NODE, Predicate.isNotUndefined((node as Partial<ShadowRoot>).host))

/** What `Appear.findAll` reads: a document, or a shadow root, whose animations a document's read doesn't reach. */
type Root = Document | ShadowRoot

/** A root's Appear animations by element, as `Appear.findAll` reads them. */
type RootRead = ReadonlyMap<Element, Animation>

/**
 * The root `element` is in, as `Appear.findAll` reads it: the shadow root it's in, or its document (#724).
 * A detached element, its root its own tree, reads its document, where it runs no animation.
 */
const rootOf = (element: Element): Root =>
  Option.getOrElse(Option.liftPredicate(element.getRootNode(), isShadowRoot), () => element.ownerDocument)

// Module state (#460, Q7): a cache of the reads one synchronous run took, keyed by the root each read,
// dropped at the next microtask checkpoint.
let readsByRoot: Map<Root, RootRead> | undefined = undefined

/** The reads taken since the last microtask checkpoint, by root: the next checkpoint drops them. */
const readsNow = (): Map<Root, RootRead> => {
  if (Predicate.isNotUndefined(readsByRoot)) return readsByRoot
  const reads = new Map<Root, RootRead>()
  readsByRoot = reads
  queueMicrotask(() => {
    readsByRoot = undefined
  })
  return reads
}

/**
 * The Appear animations on `element`'s page, its document or its shadow root: one `getAnimations()`
 * (`Appear.findAll`), kept until the next microtask checkpoint, for every Handoff until then (#706 Q3,
 * #724). A hydration pass makes all its lookups before one, so it reads once: each element's at mount, and
 * a Batch's at its change's first step.
 */
export const pageAnimationsOf = (element: Element): RootRead => {
  const root = rootOf(element)
  const reads = readsNow()
  const read = reads.get(root)
  if (Predicate.isNotUndefined(read)) return read
  const animations = Appear.findAll(root)
  reads.set(root, animations)
  return animations
}

/** The Handoff of `animation`: what the spine reads of it. */
// #672 (PR2-Q1): the spine reads its Handoff through these, so it reads no Animation, and the Handoff
// needs no port; the DOM's reads of the animation stay with whatever finds it. Development's match
// reads `animation` on the binding's side, so a production build ships none of it (#746, decision 6).
const toHandoff = (animation: Animation): DomHandoff => ({
  elapsed: () => Appear.elapsedOf(animation),
  delay: () => Appear.delayOf(animation),
  animation,
})

/**
 * The element's Appear animation, if a server started one (decision 6). Only an element whose inline style
 * names its slot looks, in its page's read (#724): a page with none reads nothing.
 */
export const handoffOf = (element: Element & ElementCSSInlineStyle): Option.Option<AppearHandoff.Handoff> =>
  Option.map(Option.flatMap(Option.liftPredicate(element, Appear.pending), (el) => Appear.findIn(pageAnimationsOf(el), el)), toHandoff)
