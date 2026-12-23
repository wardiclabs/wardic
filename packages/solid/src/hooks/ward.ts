/**
 * `createWard(...runes)` (probe: hooks-first): one element's motion, made of runes, with `follow` and
 * `show` as keys of its config. A new function beside `ward(config, options)`, which it leaves as it is.
 *
 * - **One plain rune** with none of the hooks' keys is today's ward on that config, with nothing
 *   between: what `ward(config)` costs.
 * - **Runes join** into one config (`rune.ts`). A `createRune(fn)` is handed a ward before the finished one
 *   exists: a holder (`holderWard`, the ward split), which the finished ward then drives, as a component
 *   given a `wardRef` does (#349), so the rune's `when`, `next` and `read` are the finished ward's.
 * - **`follow`** is the ward's variant parent (`ward(config, { parent })`).
 * - **`show`** (an accessor): shown, it animates to `animate` from `initial`; not shown, it animates to
 *   its `exit` (its `initial`, with none; `exit: false` leaves at once), then sets `display: none`.
 *   `mounted()` stays true until that exit has landed, and its followers', for a `<Show>` that removes
 *   it instead. It's the ward's own Retarget, run while it lives: no `<AnimatePresence>`.
 * - **`pop`** takes a `show` ward out of the flow as it starts to leave, pinned where it was with the
 *   presence's own measure (dom's `popBoxOf` and `pin`), by its top left or the corner it names, and
 *   puts it back when it's shown again. Whatever its mode, the layout projection is told as it comes, pops and goes, so a `layout`
 *   element beside it animates into or out of the space.
 *
 * - **A presence takes the ward itself** (`createPresence(ward, value)`, `wards.ts`): the one ward leaves
 *   and comes back, on a new element for each value. A ward `createWard` hands out is made ready for
 *   one: its `animate` is read through a wiring that does nothing until a presence takes it, and then
 *   is `show`'s, the presence's word in `show`'s place. One with a `show` of its own, or a row's, isn't.
 *
 * Throwaway code: `show` is wired through the config (`animate` and `style` read through it), where a
 * real one would Retarget its spine itself, as a Scene object's exit does (`stage-ward.tsx`).
 *
 * @module
 */
import { isServer, spread } from "@solidjs/web"
import * as Arr from "effect/Array"
import * as Cause from "effect/Cause"
import * as Bool from "effect/Boolean"
import { constFalse, constUndefined, constVoid, identity } from "effect/Function"
import * as UndefinedOr from "effect/UndefinedOr"
import * as Iter from "effect/Iterable"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import { type Accessor, createEffect, createMemo, createRoot, createSignal, DEV, getOwner, onCleanup, type Owner, runWithOwner, untrack } from "solid-js"
import * as DomWard from "@wardic/dom/unstable/DomWard"
import type * as Feature from "@wardic/dom/unstable/Feature"
import { pin, type PopAnchors, type PopBox, popBoxOf } from "@wardic/dom/unstable/PresenceController"
import * as RefreshFrameSource from "@wardic/core/RefreshFrameSource"
import { failedOn } from "../kept-transform.ts"
import { useBuiltProjection, useElementFeatures, useInstanceFeatures, useProvidedRuntime, useWardicRuntime } from "../provider.tsx"
import { useWardicConfig } from "../wardic-config.tsx"
import { layoutGroupIn } from "./layout-group-of.ts"
import { givesSettings, runeGivesSettings, settingsOver } from "./settings.ts"
import type { PresenceEvent, PresenceEvents } from "../presence-handle.ts"
import { eachOf, onOf as onEvent, Waiters } from "../waiters.ts"
import { CLIENT_ONLY, onSettledClientOnly } from "../solid-reactivity.ts"
import type { Lifecycle, WardElement } from "../lifecycle.ts"
import type * as PresenceRecord from "@wardic/core/unstable/PresenceRecord"
import * as VariantTarget from "@wardic/core/unstable/VariantTarget"
import { misuse, refuseExitWhen, report } from "../diagnostics.ts"
import { isSceneSubject, RUNE_ON_THE_PAGE, SUBJECT_ON_THE_PAGE } from "../stage-on-the-page.ts"
import { fixLater, GESTURE_KEYS, holderFinished, holderWard, internalsOf, keepsState, lifecycleOf, sensedOf, sharedMember, shareMembers, shareOf, SLIM, targetAgain, type Ward, type WardConfig, type WardInternals, wardWith } from "../ward.tsx"
import { type AutoFeature, featureOfEvent } from "./auto.ts"
import { coreAttached, type CoreDrag, coreElementOf, coreEnd, coreExits, coreFresh, coreLeaves, coreLetGo, coreRow, coreServerWardOf, coreTake, coreTakeable, coreTakeInside, coreTakenBy, coreWardOf, type CoreWardOptions, rewatchCoreDrag, HANDED_NOTHING, isCoreHookWard, type Leaving, type TakenState } from "./core-ward.ts"
import { bothHandles, dragAccessorOf, dragAxisAt, dragAxisOf, givesDrag, gripsGiven, isDragOnly, keysRuneOf, liftedOf, makeSite, raiseOf, rewatchesDrags, runeWardOf, siteIfAny, siteInternalsOf, siteKeptFor, siteWork, warnIfUndragged, withDrag, withGrips } from "./drag.ts"
import { asReadOf, type DragsGiven, partsGiven, type ElementOf, fixedRunes, functionOf, hasOwnVariants, isFunctionRune, isPlain, isPlainRune, joined, joinedOver, type Joined, namesNothing, type PageRunesGiven, type ReadByKey, type ReadThrough, readThroughOf, type AnyRune, type RuneConfig, type RuneWard, SEEN, type Shown, type TagGiven, wiredOf } from "./rune.ts"
import { ALWAYS, type Kept, keptFor, keptOf, type Listening } from "./kept.ts"
import { drivenBy, onOf, READS, type WardReads } from "./reads.ts"
import { addedTo, carrying, isOneOf, type PropKeys, propKeysOf, runePropsOf, settingOn, withCarrying } from "./props.ts"
import { type AnyRef, type Attended, attending, refsRun, runeRefsOf } from "./refs.ts"

/**
 * What a ward's exits resolve to, by name, a presence handle's two: `exitStart`, as it starts to
 * leave, and `exitComplete`, once it has gone. Both `undefined`.
 */
export type ExitEvents = PresenceEvents

/** The names of a ward's exits. */
export type ExitEvent = PresenceEvent

/** A ward made of runes: a ward, with `mounted`, its exits, `ready`, and its reads ({@link WardReads}). */
export type HookWard = Ward & WardReads & {
  /**
   * Whether it's leaving: true from the moment it starts to leave until it has gone, or is shown
   * again. Always false for a ward that never leaves: one no hook shows and no presence takes away.
   */
  readonly exiting: Accessor<boolean>
  /**
   * Its own exits, beside a ward's other events, for a ward a hook shows (`show`, a list's row, a
   * `createPresence`'s) or a presence takes away:
   *
   * - `"exitStart"`: it started to leave.
   * - `"exitComplete"`: it has gone, its followers landed and the twins inside it flown home. An exit
   *   it turned round from doesn't complete; one with nowhere to leave to starts and completes at once.
   *
   * Heard by `on`, `next` and `each`, which are told wherever the ward is, its component ended or not:
   * under a `<Presence>`, Solid ends the component as its exit starts, before the leave is told. Its
   * `when` takes no exits (`WARDIC_EXIT_WHEN`): an effect over one would end with that component.
   *
   * ```tsx
   * const frame = createWard({ initial: "closed", animate: "open" })
   * const showing = createPresence(frame, open)
   * frame.on("exitComplete", () => trigger.focus())
   * ```
   */
  next<E extends ExitEvent>(name: E): Promise<ExitEvents[E]>
  /** Every `name` of its exits from the call on, for a `for await`. */
  each<E extends ExitEvent>(name: E): AsyncIterable<ExitEvents[E]>
  /**
   * Every `name` of its exits from the call on, to `fn` as it's told: wherever the ward is, its component
   * ended or not, until the stop it returns or the ward's end. `fn` runs with no owner, as an event
   * handler does, so it can write the app's state. A function it returns is that call's cleanup, run as
   * the next call begins, and once the listener ends.
   *
   * ```tsx
   * const panel = createWard(fades)
   * panel.on("exitComplete", () => setRaised(false))
   * ```
   */
  on<E extends ExitEvent>(name: E, fn: (value: ExitEvents[E]) => void): () => void
  /**
   * `"ready"`: every Feature its own config uses is on the page, so its gestures, its drag and its
   * layout work from here on. Each Feature is loaded the first time a ward asks for it, and a ward
   * made before one has arrived does nothing of that Feature's until it has.
   *
   * ```tsx
   * const piece = createWard({ drag: true })
   * createEffect(piece.when("ready"), () => setHint("Drag a piece to move it."))
   * ```
   *
   * It happens once, so it's kept, where a ward's other events are heard from the call on: asked for
   * after it, `next("ready")` is resolved already, and an effect over `when("ready")` runs at once. A
   * ward that asks for no Feature is ready as it's made. A load that fails is reported, and counts.
   *
   * Nothing is told on a server. Not told for a `createReorder`'s rows or on a Stage in this probe.
   */
  next(name: "ready"): Promise<undefined>
  /** `"ready"`, as a memo for an effect: pending until it is, so the effect runs then and never before. */
  when(name: "ready"): Accessor<undefined>
  /**
   * Whether its element belongs on the page: true while it's shown, and until its exit has landed.
   * Always true for a ward with no `show`. For a `<Show when={card.mounted()}>` around its element.
   */
  readonly mounted: Accessor<boolean>
  /**
   * Whether it's shown: its `show`, false from the moment it starts to leave (Motion's `useIsPresent`).
   * Always true for a ward with no `show`. For what a leaving ward's own content should do meanwhile.
   */
  readonly shown: Accessor<boolean>
  /**
   * Holds the leave under way: the ward stays on the page, its exit landed or not, until the release
   * it hands back is called; then it goes, and its `exitComplete` is told. For what isn't Wardic's to
   * run: a save, a CSS transition, another library's exit (Motion's `usePresence`'s `safeToRemove`).
   *
   * ```tsx
   * card.on("exitStart", () => {
   *   const release = card.hold()
   *   saveDraft().then(release)
   * })
   * ```
   *
   * A hold is the leave's it's taken in: one taken while it isn't leaving holds nothing, and once it's
   * shown again, a release from before does nothing. Releasing twice is releasing once.
   */
  hold(): () => void
}

/**
 * A ward whose Subject is the element `Tag` names (the gap grill's Q22): its spread's `ref` takes that
 * Subject, so it spreads there. Still a {@link HookWard}, which whatever takes a ward takes. Any HTML
 * element where there's no tag, as every ward's was.
 */
export type TaggedWard<Tag> = [Tag] extends [undefined] ? HookWard : HookWard & { readonly ref: (element: ElementOf<Tag>) => void }

/**
 * `createWard(...runes)`: each rune checked as a ward on the page takes one, a function rune as it is
 * and a config key by key, so one written for a Stage with a key that's only a Stage's is an error here.
 * A rune that names its Subject's `tag` has its own `ref` and `props` typed for that element, and the
 * ward's spread is.
 */
export type HookWardOf = <P extends ReadonlyArray<object>>(...runes: PageRunesGiven<P>) => TaggedWard<TagGiven<P>> & DragsGiven<P>

/** What makes a ward of runes, before its type names its tag and its drag: {@link HookWardOf}'s body. */
export type WardMaker = <P extends ReadonlyArray<object>>(...runes: PageRunesGiven<P>) => HookWard

const NO_CONFIG: WardConfig = {}

/**
 * Whether a ward drags, and so has grips (probe: behaviour-runes, Q14): a `drag` given as an accessor,
 * or one that's on. The accessor first: the value is read only where there's none.
 */
const drags = (axisAt: Accessor<unknown> | undefined, dragRead: Accessor<unknown>): boolean => {
  if (Predicate.isNotUndefined(axisAt)) return true
  return dragAxisAt(dragRead)() !== false
}
const NEVER: Accessor<boolean> = () => false
const AT_ONCE = (count: () => void): void => count()
const NO_EXIT = (): undefined => undefined
const NO_TURN = (): number => 0
/** A hold with nothing to hold: a ward no hook shows, or one not leaving. */
const NO_HOLD = (): (() => void) => constVoid
const NAME = "createWard(...runes)"

/**
 * `ward` with `mounted`, `shown` and `exiting`, and its reads (`reads.ts`). A client's ward shares
 * them with every other ({@link SHARED}) and is only told whether it's mounted and shown (`kept.ts`).
 * A ward with no state of its own, a server's or a Stage's, is given each as a property of its
 * own, not enumerable, so a spread never sees them.
 */
export const withMounted = (ward: Ward, mounted: Accessor<boolean>, shown: Accessor<boolean>): HookWard => {
  if (!keepsState(ward)) {
    return Object.defineProperties(ward, { mounted: { value: mounted }, shown: { value: shown }, exiting: { value: () => !shown() && mounted() }, hold: { value: NO_HOLD }, ...READS }) as HookWard
  }
  const kept = keptOf(ward)
  kept.mounted = mounted
  kept.shown = shown
  return ward as HookWard
}

/** A `show` ward's state: what its config reads through, and what the finished ward tells it. */
export interface ShowState {
  /** Whether it's shown, as a memo of its `show`: what changes only when the answer does. */
  shown: Accessor<boolean>
  mounted: Accessor<boolean>
  /**
   * Whether it stays to leave: it has an exit of its own ({@link exits}), or something it waits for
   * ({@link waits}). With neither, it's gone at once, and nothing is popped.
   */
  leaves: Accessor<boolean>
  /** Whether it has an exit of its own to leave by: its `exit`, else its `initial`. */
  exits: Accessor<boolean>
  /**
   * Whether it's leaving now: hidden, with its exit laid over where it was shown, until that lands.
   * Read untracked, as each of its targets is run: a leave's Positional keys hold under reduced motion.
   */
  // #1108, ADR-0029 *Amendment (#1108)*.
  leaving: () => boolean
  /**
   * Whether, with no exit of its own, it waits as it leaves (the code review of the gap grill's work):
   * the wards inside a row's or a presence value's Subject that leave by their own exits (Q20), and a
   * leader's followers with an exit of their own (Q12). It stays, moving nothing itself, until theirs
   * have landed. Asked as it's hidden, of what's on the page then: not reactive.
   */
  waits: () => boolean
  /** Whether its followers have all landed: the finished ward's, once it's made. */
  followersLanded: Accessor<boolean>
  /**
   * How its landing is counted: at once, or a frame on for a ward that hands its variants' names down,
   * whose followers are told to leave in the flush it lands in. The Environment's frame (ADR-0031).
   */
  counted: (count: () => void) => void
  /** Told at each of the ward's landings. */
  landed: () => void
  /**
   * How many things keep it on the page beside its own exit: the handover of the `layoutId` twins it
   * gave back as it started to leave. Not reactive: it's read as a landing or a release is told.
   */
  holds: number
  /** Told as one of those lets go. */
  released: () => void
  /** Which leave it's in: its `show`'s changes so far. A hold is the leave's it was taken in ({@link holdOn}). */
  turn: () => number
  /**
   * Whether the wards inside its element leave with it (the gap grill's Q20): a list's row, or a
   * presence's value, which stays on the page as it leaves with what's inside it still alive. Not a
   * `show` ward's, which hides.
   */
  sweeps: boolean
  /**
   * Whether its coming and going tells the layout projection, so a `layout` element beside it moves
   * into the space by animation, as a presence's `presenceAffectsLayout` has it. False for a list's row
   * or a presence's ward whose list or presence says `affectsLayout: false` (the gap grill's Q14): what's
   * beside it moves at once. Not reactive: read each time the projection would be told.
   */
  affectsLayout: boolean
  /**
   * Whether its element is inert while it leaves: a list's row or a presence's value whose list or presence
   * says `inert: true`. What it was before is given back as its leave turns round. Read as it starts to leave.
   */
  // #1109.
  inert: boolean
  /**
   * Whether its mount pushes what's beside it, and so is told to the layout projection as it goes on
   * the page: a list's row that comes after the list's first rows, as a presence tells it of a child
   * entering. A `layout` element after it moves out of its way by animation. The list's first rows are
   * laid out with the page, as any ward's mount is. Read once, at its mount.
   */
  mountMoves: boolean
  /**
   * Whether this leave can't be turned round: what it held as it left has ended, the wards of the
   * twins it handed home. A presence then has its value wait and come back on a new element. Not
   * reactive: read when its value comes back.
   */
  committed: boolean
  /**
   * Told once it's gone, before {@link gone}: its own exit's end, where it tells it as it lands (a ward taken
   * late, {@link tellingLateExits}), so it's heard before whatever took the ward hears it's gone and ends it.
   */
  ownExitLanded: () => void
  /** Told once it's gone: its exit has landed and nothing holds it. A presence's cue for its next value. */
  gone: () => void
  /**
   * Told that what it handed on holds it no more: a list's row whose item has a row of its own, with
   * twins of its own. The handovers go on, the projection's to draw; it leaves by its own exit alone.
   */
  letGo: () => void
  /**
   * Told once it has gone, its `mounted` false, after its place in the layout and its exits have
   * been seen to, in the one effect they share ({@link popping}). What a list does with a row then
   * ({@link whenLeft}).
   */
  left: () => void
  /**
   * Whether its ward ends as it goes, never to be shown again: a list's row whose item has left the
   * list ({@link whenLeft}). It has nowhere to rest while hidden, then, and isn't hidden. Asked as its
   * `animate` and its `style` are read, after whoever made it has said how: a row hidden with its
   * item still in the list doesn't end, and rests and is hidden as any `show` ward is.
   */
  ends: () => boolean
  /**
   * What's on the page, by identity: another once what was there has gone. Whether it's mounted, for a
   * `show` ward; a presence's value, which one value takes over from another with nothing between.
   * What its exits' ends are told by ({@link tellingExits}).
   */
  onPage: Accessor<unknown>
  /**
   * Whether what says it's shown may still arrive: a `show` a rune hasn't given yet, a presence that
   * hasn't taken it. A read of `shown` or `mounted` made meanwhile is told when it does
   * ({@link hearing}). Not reactive: read as each of those is.
   */
  awaited: boolean
  /** The signal that tells those reads, made at the first of them: none for a ward nothing read early. */
  told: readonly [get: Accessor<number>, set: (turn: (now: number) => number) => void] | undefined
  /** A `show` wired before a function rune ran ({@link showingEarly}): the accessor a plain rune gave, and its memo. */
  early: { readonly given: Accessor<boolean>; readonly shows: Shows } | undefined
}

/** A ward's state before any `show` is wired: always shown, always there. */
export const showState = (): ShowState => {
  const state: ShowState = {
    shown: ALWAYS,
    mounted: ALWAYS,
    leaves: ALWAYS,
    exits: ALWAYS,
    leaving: constFalse,
    waits: constFalse,
    followersLanded: ALWAYS,
    counted: AT_ONCE,
    landed: constVoid,
    holds: 0,
    released: constVoid,
    turn: NO_TURN,
    sweeps: false,
    affectsLayout: true,
    inert: false,
    mountMoves: false,
    committed: false,
    ownExitLanded: constVoid,
    gone: constVoid,
    letGo: constVoid,
    left: constVoid,
    ends: NEVER,
    // Read late: `show`'s wiring gives it its `mounted`.
    onPage: () => state.mounted(),
    awaited: true,
    told: undefined,
    early: undefined,
  }
  return state
}

/**
 * Read with a ward's `shown` and `mounted`, and with what a presence says of it, where they're
 * tracked: has what reads them told once the ward's word arrives, if it hasn't yet ({@link tell}).
 *
 * A ward says whether it's shown by its `show`, or by a presence that takes it, and both can come
 * after something has read it. A function rune's body runs before its ward's config is known, and an
 * effect or a memo made there runs at once; a presence takes a ward after `createWard` has handed it
 * out, and after the ward's own target has read its `animate`. What read then read a ward with
 * nothing wired, always shown, and followed nothing: it never heard the `show` or the presence that
 * came after.
 *
 * So such a read follows one signal of its ward's, made at the first of them, and written at most
 * once: as the page settles after the word has arrived, which is where Solid 2 allows the write (none
 * while a component's body runs). The read runs again and finds what's wired by then. Nothing is
 * made for a ward read only after its word is settled, which is every read made as it's rendered.
 */
const hearing = (state: ShowState): void => {
  // A server reads as it renders, after every ward of the page is made, and nothing settles there.
  if (isServer) return
  if (!state.awaited) return
  if (Predicate.isUndefined(state.told)) state.told = createSignal(0)
  state.told[0]()
}

/**
 * Says `state`'s word has arrived, or that none ever will: reads from here on make nothing more, and
 * whoever read before is told once the page has settled ({@link hearing}). Called under the owner
 * the ward was made under, or the presence's.
 */
const tell = (state: ShowState): void => {
  state.awaited = false
  const told = state.told
  if (isServer) return
  if (Predicate.isUndefined(told)) return
  // Taken by a leaving row or value, nothing is settling: told now, from outside any computation.
  if (takingLate) {
    told[1]((turn) => turn + 1)
    return
  }
  // The one write, where Solid 2 has one made. `void`: what a settle returns is its cleanup.
  onSettledClientOnly(() => void told[1]((turn) => turn + 1))
}

// Module state (#460, Q7): whether a ward is being taken late, by a leaving row or value (`takenInside`),
// with no component being made and nothing settling. Set and reset in one synchronous call.
let takingLate = false

/** A ward's `show` through a memo, with how many times its answer has changed. */
interface Shows {
  readonly show: Accessor<boolean>
  /**
   * The changes of `show` so far: what an exit's landing is checked against, so a later change makes
   * an earlier landing stale with nothing to reset. From the same memo as `show`, where it was a
   * memo of its own over it, a ward.
   */
  readonly turns: Accessor<number>
}

/**
 * A `show` memo's next value from the one before: twice the changes so far, with one added while
 * it's shown. The same value while the answer is the same, so what reads it runs again only when
 * the answer changes. Worked out from the value before and nothing else: nothing is written from
 * inside the memo.
 */
const countedNext = (before: number | undefined, shown: boolean): number => {
  if (Predicate.isUndefined(before)) return Number(shown)
  const was = before % 2
  if (was === Number(shown)) return before
  return before - was + 2 + Number(shown)
}

/** `given` as a ward's `show` is read, through a memo: only a new answer is a change, and each one is counted. */
const shownBy = (given: Accessor<boolean>): Shows => {
  const counted = createMemo<number>((before) => countedNext(before, given() === true))
  return { show: () => counted() % 2 === 1, turns: () => (counted() - (counted() % 2)) / 2 }
}

/**
 * A plain rune's `show` wired before any function rune of the ward runs, so what one reads of its
 * ward in its own body is right from that first read: `shown()` is the memo `show`'s wiring then
 * takes for its own ({@link showing}), and `mounted()` the same until that wiring makes its own, the
 * two agreeing until the ward first leaves. A read made here follows the memo, runs again as `show`
 * changes, and finds the wired `mounted` then.
 */
const showingEarly = (state: ShowState, given: Accessor<boolean>): void => {
  const shows = shownBy(given)
  state.early = { given, shows }
  state.shown = shows.show
  state.mounted = shows.show
}

/** The memo wired early for `given`: none where no `show` was wired early, or another was. */
const wiredEarlyFor = (state: ShowState, given: Accessor<boolean> | undefined): Shows | undefined => {
  const early = state.early
  if (Predicate.isUndefined(early)) return undefined
  if (early.given !== given) return undefined
  return early.shows
}

/** `given` through a memo, as a ward's `show` is read: the one made early for it, where there is one. */
const showMemoOf = (state: ShowState, given: Accessor<boolean>): Shows => {
  const early = wiredEarlyFor(state, given)
  if (Predicate.isUndefined(early)) return shownBy(given)
  return early
}

/** What a ward's exits are told by: whether it's shown, and what's on the page. */
interface Seen {
  readonly shown: boolean
  readonly on: unknown
}

/** Whether `on` is something on the page: a presence's value, or a `show` ward that's mounted. */
const isOn = (on: unknown): boolean => Predicate.isNotUndefined(on) && on !== false

/** Where a ward a hook shows keeps what brings its exits up to date, when it has no state to keep it by. */
const EXITS = Symbol("wardic.hooks.exits")

/**
 * Something the hooks keep of `ward`: `of` what they keep of a client's (`kept.ts`), none where
 * they've kept nothing of it; `own` for a ward with no state of its own, which carries it itself.
 */
const keptElse = <A,>(ward: object, of: (kept: Kept) => A | undefined, own: () => A | undefined): A | undefined => {
  if (!keepsState(ward)) return own()
  const kept = keptFor(ward)
  if (Predicate.isUndefined(kept)) return undefined
  return of(kept)
}

/**
 * Tells `ward` of its own exits, as a hook shows it and takes it away: `exitStart` as it starts to
 * leave, `exitComplete` once what was on the page has gone. They're told to the ward's lifecycle, so
 * its own `next`, `each` and `when` hear them, a `createRune(fn)`'s ward among them, and they end as
 * every other wait of the ward's does.
 *
 * - **It turned round:** shown again, with what was on the page still there. Nothing completes.
 * - **Nowhere to leave to:** it's gone in the flush it left in, so its start and its end are told together.
 * - **One value after another** (a presence): the first has gone as the next takes its place.
 *
 * One effect a ward, over `state` as it's read then: called once its `shown` and `onPage` are the ones
 * it goes by, after a presence has given its own. Throwaway: a real one tells them from the leave it
 * already tracks, with no effect of its own.
 */
export const tellingExits = (ward: Ward, state: ShowState): void => {
  const settle = exitsOf(ward)
  const seen = (): Seen => ({ shown: state.shown(), on: state.onPage() })
  createEffect(seen, settle)
  exitsBy(ward, () => settle(untrack(seen)))
}

/**
 * What tells `ward` of its own exits, given where it is each time it's shown, hidden or gone
 * ({@link tellingExits}'s rules). With no effect of its own: {@link tellingExits} gives it one, and a
 * ward with a `show` of its own has it called from the one its place in the layout has ({@link popping}).
 */
const exitsOf = (ward: Ward): ((now: Seen) => void) => {
  // A client's ward's, or a Stage's (the Stage round's Q9).
  const lifecycle = lifecycleOf(ward)
  let was: Seen | undefined
  let leaving = false
  const tell = (name: ExitEvent): void => {
    // A server's ward has no lifecycle, and nothing leaves there.
    if (Predicate.isUndefined(lifecycle)) return
    lifecycle.exited(name)
    toldWatch(ward, name)
  }
  const settle = (now: Seen): void => {
    const before = was
    was = now
    const leavingNow = !now.shown && isOn(now.on)
    // Its first run: where it starts from, with nothing to tell.
    if (Predicate.isUndefined(before)) {
      leaving = leavingNow
      return
    }
    // What was on the page has gone: its exit is complete, begun just now if it had nowhere to leave to.
    if (now.on !== before.on && isOn(before.on)) {
      if (!leaving) tell("exitStart")
      leaving = false
      tell("exitComplete")
    }
    if (leavingNow && !leaving) tell("exitStart")
    leaving = leavingNow
  }
  return settle
}

/**
 * How a ward taken late tells its own exits: one taken by a leaving row or presence value as what's inside
 * it, or by its leader as one of its followers with an exit of its own. Told from where its `show` is wired,
 * as a `show` ward's are, begun from shown, as it was until it was taken: the first run, which reads it
 * leaving already, tells its start. Its end is told as its own exit lands ({@link ShowState.ownExitLanded}), in that
 * same write, before what took it hears it has gone and ends with it: heard even where it's the last to land.
 */
// #1099: nothing told a ward taken late its exits, so its `next` rejected as what took it ended.
const tellingLateExits = (ward: Ward, state: ShowState): ((now: Seen) => void) => {
  const settle = exitsOf(ward)
  settle({ shown: true, on: true })
  state.ownExitLanded = () => settle({ shown: false, on: false })
  return settle
}

/**
 * How a ward taken late with nowhere to leave to tells its own exits (`takenAtOnce`): one with neither an
 * `animate` nor an `exit`, a hover alone or nothing at all. Begun from shown, as it was until it was taken,
 * so as it's taken, leaving with what took it, its start and its end are told together, now; and each time
 * that's shown again and leaves after, by an effect over its state.
 */
// #1099's code review: it was taken by `takenAtOnce`, with no wiring of its own, and heard neither.
const tellingExitsAtOnce = (ward: Ward, state: ShowState): void => {
  const settle = exitsOf(ward)
  settle({ shown: true, on: true })
  const seen = (): Seen => ({ shown: state.shown(), on: state.onPage() })
  settle(untrack(seen))
  createEffect(seen, settle)
}

/**
 * Tells `name`, one of `ward`'s exits, to its watch as well, where it was made under a presence that one of
 * the hooks' has taken it from since: its `next`, `each` and `when` hear its exits there ({@link watchedExit}),
 * and the presence it was made under no longer tells them ({@link watchedUnder}).
 */
// #1098's code review: a ward `createPresence` took inside a `<Presence>` heard none of its exits, and with #1098
// its function runes' wards, which hear that ward's, heard none either.
const toldWatch = (ward: Ward, name: ExitEvent): void => {
  // A Stage's ward keeps no state of the hooks'.
  if (!keepsState(ward)) return
  const kept = keptFor(ward)
  if (Predicate.isUndefined(kept) || Predicate.isUndefined(kept.watched)) return
  kept.watched.waiters.tell(name, constUndefined)
}

/**
 * Keeps `sync` as what brings `ward`'s exits up to date now ({@link exitsNow}): of a client's ward
 * (`kept.ts`); its own property on one with no state to keep it by, not enumerable, so a spread
 * never sees it, and kept again for a scene's ward each time it's attached (`scene.ts`).
 */
const exitsBy = (ward: Ward, sync: () => void): void => {
  if (keepsState(ward)) {
    keptOf(ward).exits = sync
    return
  }
  Object.defineProperty(ward, EXITS, { value: sync, configurable: true })
}

/**
 * Brings `ward`'s exits up to date now, where it's about to be ended: a list's row is disposed in the
 * flush its exit lands in, and its end is told first. Nothing for a ward whose exits aren't told.
 */
export const exitsNow = (ward: object): void => {
  const sync = keptElse(ward, (kept) => kept.exits, () => (ward as { readonly [EXITS]?: () => void })[EXITS])
  if (Predicate.isUndefined(sync)) return
  sync()
}

/** The leave a `show` ward's exit counts as landed in as it's made: none yet for one shown, the first for one hidden. */
const exitedAtFirst = (shown: boolean): number => {
  if (shown) return -1
  return 0
}

/** The wiring of `show` over `runes`, and its state in `state`; none without a `show`. */
export const showing =
  (state: ShowState) =>
  (runes: Joined): Shown | undefined => {
    const given = runes.show
    if (Predicate.isUndefined(given)) return undefined
    // Its value, through a memo: an accessor such as `() => open().has(id)` runs again whenever what
    // it reads changes, with the same answer most times, and only a new answer is a change here.
    // The memo made early for it, where a function rune ran before this (`showingEarly`).
    const shows = showMemoOf(state, given)
    const show = shows.show
    state.shown = show
    // `show`'s changes so far, and each exit records the count it landed in: a later change of `show`
    // makes an earlier landing stale with nothing to reset (as @solid-primitives/presence does).
    const turnsNow = (): number => untrack(shows.turns)
    // Written as its exit lands: from an effect's callback, or a frame or a handover's end after it.
    const [exitedIn, setExitedIn] = createSignal<number>(exitedAtFirst(untrack(show)))
    /** Where it goes to leave: its `exit`, else its `initial`; none with `exit: false`, or with neither. */
    const exit = (): unknown => {
      const own = runes.value("exit")
      if (own === false) return undefined
      if (Predicate.isNotUndefined(own)) return own
      const initial = runes.value("initial")
      if (initial === false) return undefined
      return initial
    }
    /** Where it rests while hidden, to enter from: its `initial`, at once, when its `exit` went elsewhere. */
    const rest = (leaving: unknown): unknown => {
      if (Predicate.isUndefined(runes.value("exit"))) return leaving
      const initial = runes.value("initial")
      if (isPlain(initial)) return { ...initial, transition: { duration: 0 } }
      if (Predicate.isUndefined(initial) || initial === false) return leaving
      return initial
    }
    const exits = (): boolean => Predicate.isNotUndefined(exit())
    // With no exit of its own, whether what's inside it or following it holds it, asked as it's
    // hidden, of the page as it is then: untracked, a plain walk, with nothing written.
    const waits = (): boolean => untrack(state.waits)
    const mounted = createMemo<boolean>(() => {
      if (show()) return true
      if (!exits() && !waits()) return false
      if (exitedIn() !== shows.turns()) return true
      return !state.followersLanded()
    })
    state.mounted = mounted
    state.turn = turnsNow
    state.exits = exits
    state.leaves = () => exits() || waits()
    // Leaving while `animate` below is its exit laid over where it was shown (#1108).
    state.leaving = () =>
      untrack(() => {
        if (show()) return false
        if (!exits()) return false
        return state.ends() || mounted()
      })
    // The change of `show` its exit last landed in: it's gone once that's this one, and nothing holds it.
    let landedIn = -1
    const finish = (): void => {
      if (untrack(show)) return
      const now = turnsNow()
      if (landedIn !== now) return
      if (state.holds > 0) return
      setExitedIn(now)
      state.ownExitLanded()
      // Read as it's told: a presence that took the ward says what follows, in this same write.
      state.gone()
    }
    state.landed = () => {
      if (untrack(show)) return
      landedIn = turnsNow()
      // A leader's landing counts a frame on. One with nothing of its own to animate lands as it's told
      // to leave, in the flush its followers are told in, before any of them reads as moving: counted
      // then, it was gone with its followers' exits not yet begun, some runs and not others.
      state.counted(finish)
    }
    state.released = finish
    // The change of `show` a mixed exit was last reported in: once a leave.
    let mixedIn = -1
    /**
     * Where it goes as it leaves: its exit laid over the target it was shown at (the hook-exit grill), so a
     * key its exit doesn't name keeps that target, as under `<Presence>` and in Motion. A name under a
     * values map, or the other way round, can't be laid: it leaves by the exit alone, as it did, and in
     * development its own exit is reported, once a leave. One leaving by its `initial` isn't.
     */
    const laidOver = (shown: unknown, leaving: unknown): unknown => {
      // With no `animate`, a key the exit doesn't name was never moved from its base: the exit as it is.
      if (Predicate.isUndefined(shown)) return leaving
      return Option.getOrElse(VariantTarget.exitOver(leaving as VariantTarget.Leave, shown as VariantTarget.Shown), () => {
        if (DEV) warnsOfMixedExit()
        return leaving
      })
    }
    /** In development, a mixed exit of its own, once a leave: one leaving by its `initial` isn't reported. */
    const warnsOfMixedExit = (): void => {
      const now = turnsNow()
      if (mixedIn === now) return
      mixedIn = now
      if (Predicate.isUndefined(runes.value("exit"))) return
      report("WARDIC_EXIT_FORM_MIXED", EXIT_FORM_MIXED)
    }
    return {
      animate: (shown) => {
        if (show()) return shown
        const leaving = exit()
        if (Predicate.isUndefined(leaving)) return shown
        // A ward that ends as it goes has nowhere to rest: it stays where it left to, and whether
        // it's mounted isn't read for it, so nothing is worked out again as it goes.
        if (state.ends()) return laidOver(shown, leaving)
        if (mounted()) return laidOver(shown, leaving)
        return rest(leaving)
      },
      style: (style) => {
        // Nor is it hidden: it's off the page in the flush it goes in.
        if (state.ends()) return style
        if (mounted()) return style
        if (Predicate.isString(style)) return `${style};display:none`
        if (isPlain(style)) return { ...style, display: "none" }
        return { display: "none" }
      },
      // Its exit is this wiring's to run, through `animate` above: none is left in the ward's own config.
      exit: NO_EXIT,
      custom: customAtLeave(runes, show),
    }
  }

/**
 * `custom` as a ward that leaves reads it: the runes' own while it's shown, and the one it started to
 * leave with from then until it's shown again. None for a ward whose runes give no `custom`.
 *
 * A presence reads its `custom` as each child leaves, since a child that has left takes nothing new.
 * A hook's ward is still there as it leaves, and went on reading: a photo sliding off to the left
 * turned back across the stage when the next change went the other way.
 */
const customAtLeave = (runes: Joined, show: Accessor<boolean>): Shown["custom"] => {
  if (!runes.has("custom")) return undefined
  // Made again only as `show` changes: read once as it starts to leave, and not followed after.
  const leftWith = createMemo<unknown>(() => {
    if (show()) return undefined
    return untrack(() => runes.value("custom"))
  })
  return (own) => {
    if (show()) return own()
    return leftWith()
  }
}

/** The layout projection told that what's on the page has changed. */
const notified = (projection: { readonly notify: () => void }): void => projection.notify()

/** Where a list measured a row before the change, asked now. */
const boxNow = (box: () => PopBox | undefined): PopBox | undefined => box()

/** What `pin` sets on a popped element, taken off again when it comes back or has gone. */
const PINNED = ["position", "width", "height", "top", "bottom", "left", "right", "pointer-events"] as const

/** A popped element back in the flow: every property its pin set, removed. */
const unpin = (el: HTMLElement): void => Arr.forEach(PINNED, (property) => void el.style.removeProperty(property))

/** The edges a `pop` pins by, a ward's or a `<Presence>`'s: its top left for `true`, the corner it names, and none without one. */
export const popAnchorsOf = (pop: unknown): PopAnchors | undefined => {
  if (pop === true || pop === "top-left") return { x: "left", y: "top" }
  if (pop === "top-right") return { x: "right", y: "top" }
  if (pop === "bottom-left") return { x: "left", y: "bottom" }
  if (pop === "bottom-right") return { x: "right", y: "bottom" }
  return undefined
}

// Module state (#460, Q7): each popping ward's anchors, held weakly by the ward, for a list to measure it by.
const POPS = new WeakMap<object, PopAnchors>()

/** A hook ward that has a `layoutId`: where its element is, and how to end it while that element stays. */
interface Twin {
  readonly element: () => HTMLElement | undefined
  readonly end: () => void
}

// Module state (#460, Q7): each hook ward that has a `layoutId`, kept while its owner lives. A leaving ward finds the twins inside its own element among them.
const TWINS = new Set<Twin>()

// Module state (#460, Q7): each twin's ward, held weakly. A leaving row leaves it to its own way of
// leaving (Q20): its handback.
const TWIN_WARDS = new WeakSet<object>()
// Module state (#460, Q7): each ward that follows another, held weakly. A leaving row leaves it to its
// own way of leaving (Q20): its leader's.
const FOLLOWING = new WeakSet<object>()

// Module state (#460, Q7; the gap grill's Q20): the ward each element was last handed to, held weakly by
// the element. Kept by the hooks alone (the code review of the gap grill's work): a component's ward isn't told.
const WARD_ON = new WeakMap<Element, Ward>()

// Module state (#460, Q7; the code review of the gap grill's work): the presence each hook ward was made
// under, held weakly by the ward, kept only for one made under a presence.
const PRESENCE_ON = new WeakMap<object, PresenceRecord.PresenceContextValue<Element>>()

/** The ward `el` was last handed to, if the hooks made it: how a leaving row or presence value finds the wards inside its element (Q20). */
const wardOn = (el: Element): Ward | undefined => WARD_ON.get(el)

/** The presence `ward` was made under, if any: what it watches its child's leave by ({@link watchedUnder}). */
const presenceOn = (ward: object): PresenceRecord.PresenceContextValue<Element> | undefined => PRESENCE_ON.get(ward)

// Module state (#460, Q7; the gap grill's Q29): in development, each hook ward whose `style` an element's
// props have read, held weakly. Nothing is added to it in a production build.
const STYLE_READ = new WeakSet<object>()
// Module state (#460, Q7; the gap grill's Q29, DW4): in development, each hook ward its `ref` has handed an
// element, as it's handed it, held weakly: what the warning below goes by. Its element itself is a signal's,
// and a hydration's writes land only after the ward's owner has settled. Nothing is added in a production build.
const HANDED = new WeakSet<object>()

/**
 * What every ward the hooks make tells them, through its internals: each element it's handed, the
 * presence it's made under, and, in development, that an element's props read its `style`. And what it
 * tells the base ward: it carries its variants whatever its runes set (the follow grill's Q1), so a ward
 * that follows it joins it however it names its states. One object, shared by every hook ward's internals.
 */
export const HOOK_TOLD: Pick<WardInternals, "handed" | "madeUnder" | "styled" | "carries"> = {
  handed: (element, ward) => {
    WARD_ON.set(element, ward)
    if (DEV) HANDED.add(ward)
  },
  madeUnder: (ward, presence) => void PRESENCE_ON.set(ward, presence),
  styled: (ward) => void STYLE_READ.add(ward),
  carries: true,
}

/**
 * In development, a warning for a ward spread on a component that never calls its `ref` (the gap
 * grill's Q29): an element's props read its `style`, so it was spread, and its `ref` hasn't been handed
 * an element by the time its owner has settled. Asked of the `ref` itself, not of the element it set: a
 * hydrated page's writes, that one's among them, land after its owners settle (DW4). Today's
 * `create(Component)` fails such a component; a hook ward spread on it would otherwise move nothing, and
 * say nothing. One whose `style` no element has read yet, a closed dialog's, isn't warned of. And the other
 * way round (step 2 of the skill grill's order, Q20): its `ref` handed an element whose props read none of its
 * `style`, a `style` beside the spread having replaced it. Nothing on a server, where no `ref` is called.
 */
const warnsOfItsSpread = (ward: Ward): void => {
  if (Predicate.isNull(getOwner())) return
  onSettledClientOnly(() => {
    const read = STYLE_READ.has(ward)
    const handed = HANDED.has(ward)
    if (Bool.and(read, Bool.not(handed))) report("WARDIC_REF_NOT_CALLED", UNFORWARDED)
    // Its `ref` called and its `style` read by nothing: a `style` beside the spread replaced it (step 2, Q20).
    if (Bool.and(handed, Bool.not(read))) report("WARDIC_STYLE_BESIDE_SPREAD", STYLE_BESIDE)
  })
}

/** `ward`, made, with the warnings above for it in development, in a browser: every hook ward's make path ends here. */
const checked = (ward: Ward): Ward => {
  if (DEV && !isServer) warnsOfItsSpread(ward)
  return ward
}

const EXIT_FORM_MIXED =
  "createWard: the ward's `exit` and its `animate` are written in different forms, a variant name and a values map, so its exit can't be laid over its `animate`: a key the exit doesn't name falls back to its `initial` as it leaves, and its followers are handed no name. Write the exit as its `animate` is: a variant (`exit: \"gone\"`, with `gone` in its variants) under a name, or a values map under a values map."

const STYLE_BESIDE =
  "createWard: the ward was handed an element that never read its `style`: a `style` beside its spread (`<div {...ward} style={…}>`), a component that doesn't pass `props.style` on, or the ward called with the element (`ward(el)`) and not spread. Give the style through the ward, `{...ward.with({ style })}`, or as its own `style`; give an element the app doesn't render, the page's root, with a rune's `subject` (`createWard({ subject: () => el })`)."

const UNFORWARDED =
  "createWard: a ward was spread on a component that never called its `ref`, so no element is its and nothing it says will move. The component must pass `props.ref` to the element it renders (`<div ref={props.ref}>`), or spread its props on that element whole."

/** A ward that follows another, and whether its runes give it an `exit` of its own. */
interface Follower {
  readonly ward: Ward
  readonly exits: boolean
}

// Module state (#460, Q7): each leader's followers, held weakly by the leader, each one dropped as its
// owner ends. What a leader that leaves takes with it (the gap grill's Q12).
const FOLLOWERS = new WeakMap<object, Set<Follower>>()

/** Notes `follower` as one of `leader`'s, until the owner it's made under ends. */
const followsOf = (leader: object, follower: Follower): void => {
  let all = FOLLOWERS.get(leader)
  if (Predicate.isUndefined(all)) {
    all = new Set()
    FOLLOWERS.set(leader, all)
  }
  const kept = all
  kept.add(follower)
  if (Predicate.isNotNull(getOwner())) onCleanup(() => void kept.delete(follower))
}

/** Whether any of a ward's configs gives it a `layoutId`: a twin, which a leaving ward that holds it hands to its other. */
const hasLayoutId = (configs: ReadonlyArray<RuneConfig>): boolean => Arr.some(configs, (config) => "layoutId" in config)

/** The element `ward` is on now, read once and not followed: core's ward's own, for one that runs on it. */
const elementOf = (ward: Ward): HTMLElement | undefined => {
  const onCore = coreElementOf(ward)
  if (Predicate.isNotUndefined(onCore)) return untrack(onCore)
  const sensed = sensedOf(ward)
  if (Predicate.isUndefined(sensed)) return undefined
  return untrack(() => sensed.element())
}

/**
 * The element `ward` is on while it's on show, followed: none while it's hidden or gone, by
 * `mounted`, the same element again once it's shown again, and another as the ward moves to one. What
 * its runes' `ref`s go by (`refs.ts`).
 */
const elementOnShow =
  (ward: Ward, mounted: Accessor<boolean>) =>
  (): HTMLElement | undefined => {
    if (!mounted()) return undefined
    const sensed = sensedOf(ward)
    if (Predicate.isUndefined(sensed)) return undefined
    return sensed.element()
  }

/**
 * `refs` at work on `ward` (`refs.ts`): each handed the element it's on while `mounted` says that's on
 * show. A `show` ward's, a ward's a presence took before it was on the page, and one's a presence takes
 * after ({@link refsTaken}).
 *
 * Begun once the page has settled, where Solid has what needs an element on the page begin
 * (`onSettled`), under the owner the ward was made under. Not as the ward is made: a presence gives a
 * ward a `mounted` of its own after that, later in the same component's body, and what followed the
 * first one had nothing to read the next by. A ward given its element as its `subject` and then
 * taken by a presence was never undone. A signal written as the ward is taken had it read again,
 * and was a write in a component's body, which Solid 2 doesn't allow; begun at the settle, the
 * `mounted` it reads is already the one the ward goes by, and nothing is written.
 */
const refsAtWork = (refs: ReadonlyArray<AnyRef>, ward: Ward, mounted: Accessor<boolean>): void => {
  const owner = getOwner()
  onSettledClientOnly(() => {
    runWithOwner(owner, () => attending(refs, elementOnShow(ward, mounted), Option.none()))
  })
}

/**
 * The cheap `ref` (probe: behaviour-runes): a ward with no `show` has its runes' `ref`s run by its
 * binding, as it mounts an element and as it lets it go (`afterMount`), and nothing of their own made
 * for them. Nothing hides such a ward where it is, so the element it's mounted is its element on show,
 * until a presence takes it: a presence's `createPresence`, or a leaving row that takes what's inside
 * it (the gap grill's Q20). Its refs go by that presence's word from then on ({@link refsTaken}).
 *
 * They run as the binding's mount does, in the flush, where a `show` ward's run once it has settled:
 * in the order their wards are mounted among themselves, before any of those (the owner's yes, 2026-11-30).
 */
interface MountedRefs {
  readonly refs: ReadonlyArray<AnyRef>
  readonly mounted: Accessor<boolean>
  /** The owner its binding was made under, set as it's made: a `layoutId` twin's root, else its ward's. */
  owner: Owner | null
  /** The element its refs are on, and what undoes them: none while they're on none. */
  attended: Attended<HTMLElement> | undefined
  /** Whether a presence has taken its ward, whose word they go by from then on. */
  taken: boolean
}

/** Its runes' `ref`s, where it has any: none on a server, where nothing is on show. */
const refsIn = (seen: number | undefined, configs: ReadonlyArray<RuneConfig>): ReadonlyArray<AnyRef> | undefined => {
  if (isServer) return undefined
  if (!sawOf(seen, SEEN.ref)) return undefined
  const refs = runeRefsOf(configs)
  if (Arr.isReadonlyArrayEmpty(refs)) return undefined
  return refs
}

/**
 * `refs` for its binding to run, none run yet: a ward's with no `show` (the cheap `ref`). None for a
 * ward with none, or with a `show`, whose `refs` go by it ({@link refsAtWork}).
 */
const mountedRefsFor = (refs: ReadonlyArray<AnyRef> | undefined, show: unknown, mounted: Accessor<boolean>): MountedRefs | undefined => {
  if (Predicate.isUndefined(refs)) return undefined
  if (Predicate.isNotUndefined(show)) return undefined
  return { refs, mounted, owner: null, attended: undefined, taken: false }
}

/** What the binding tells of each element it mounts (`afterMount`): `at`'s refs run on it, and undone as it goes. */
const afterMountOf =
  (at: MountedRefs) =>
  (element: HTMLElement): (() => void) => {
    if (at.taken) return constVoid
    const attended: Attended<HTMLElement> = { subject: element, undo: refsRun(at.refs, element) }
    at.attended = attended
    return () => {
      // Handed to a presence's word since: that undoes them now.
      if (at.attended !== attended) return
      at.attended = undefined
      attended.undo()
    }
  }

/**
 * `ward`, whose refs `at` are, taken by a presence: they go by that presence's word from now, as a
 * `show` ward's do. Once: a presence takes a ward once (`takenOf`, `takenLate`).
 */
const refsTaken = (at: MountedRefs, ward: Ward): void => {
  at.taken = true
  const attended = at.attended
  at.attended = undefined
  runWithOwner(at.owner, () => refsByPresence(at, ward, attended))
}

/**
 * Where `at`'s refs go by its presence's word from: on an element already, they're handed over as they
 * are, not run again there, and undone once it says the element has gone. On none, taken before its
 * binding mounted anything (`createPresence` in the body that made it), they begin at the settle, as a
 * `show` ward's; taken late, as nothing settles (a leaving row's, held as its mount was), at once.
 */
const refsByPresence = (at: MountedRefs, ward: Ward, attended: Attended<HTMLElement> | undefined): void =>
  UndefinedOr.match(attended, {
    onDefined: (already) => attending(at.refs, elementOnShow(ward, at.mounted), Option.some(already)),
    onUndefined: () =>
      Bool.match(takingLate, {
        onTrue: () => attending(at.refs, elementOnShow(ward, at.mounted), Option.none()),
        onFalse: () => refsAtWork(at.refs, ward, at.mounted),
      }),
  })

/**
 * A twin's ward, made by `make` under a root of its own, so a leaving ward that holds it can end it
 * while its element stays: what a framework does to a presence's leaving child, before the presence
 * hands that child's twins back. Its root ends with the owner it's made under, if not sooner.
 *
 * The root is made on a server as in a browser, so both count the same hydration ids; only a browser
 * keeps it among the twins, since nothing leaves on a server.
 */
const twinOf = (make: () => Ward): Ward => {
  let dispose: () => void = constVoid
  const ward = createRoot((end) => {
    dispose = end
    return make()
  })
  return twinFor(ward, () => dispose())
}

/**
 * `ward` kept among the twins, a leaving ward that holds it ending it by `end` while its element stays, and
 * dropped as the owner it's made under ends, if not sooner. Kept in a browser alone: nothing leaves on a server.
 */
const twinFor = (ward: Ward, end: () => void): Ward => {
  // Handed home as a leaving ward starts to leave: not one a leaving row takes as well (Q20).
  TWIN_WARDS.add(ward)
  let ended = false
  const twin: Twin = {
    element: () => elementOf(ward),
    end: () => {
      if (ended) return
      ended = true
      TWINS.delete(twin)
      end()
    },
  }
  if (!isServer) TWINS.add(twin)
  onCleanup(twin.end)
  return ward
}

const NOT_ONE_ELEMENT = "createWard(...runes): its `subject` on the page is one element, or what resolves to one. Give it an element of its own, or spread the ward on one."

const isHtmlElement = (node: unknown): node is HTMLElement => node instanceof HTMLElement
const isSvgElement = (node: unknown): node is SVGElement => node instanceof SVGElement

/** Whether `node` is an element a ward moves: an HTML element, or an SVG one (the gap grill's Q23). */
const isWardElement: Predicate.Refinement<unknown, WardElement> = /*#__PURE__*/ Predicate.or(isHtmlElement, isSvgElement)

/** The one element `subject` is: itself, an accessor's, or the only one among a resolved child's nodes. */
const elementIn = (subject: unknown): WardElement | undefined => {
  if (isWardElement(subject)) return subject
  if (Predicate.isFunction(subject)) return elementIn(untrack(subject as () => unknown))
  if (!Array.isArray(subject)) return undefined
  const elements = Arr.filter(subject as ReadonlyArray<unknown>, isWardElement)
  if (elements.length !== 1) return undefined
  return elements[0]
}

/**
 * The Subject a ward is given (a rune's `subject`), as the one element it is, found as the ward is made,
 * before the base ward is: so an SVG element's own tag routes its keys from its first frame (Q23). In a
 * browser alone: a server's markup is whoever rendered it.
 */
const subjectElementOf = (subject: unknown): WardElement => {
  const el = elementIn(subject)
  if (Predicate.isUndefined(el)) throw misuse("WARDIC_SUBJECT_NOT_ONE_ELEMENT", NOT_ONE_ELEMENT)
  return el
}

/** `internal` with `el`'s own tag where it's an SVG element, whose attribute keys render as attributes: as it is for an HTML one. */
const elementTagged = (internal: WardInternals, el: WardElement): WardInternals => {
  if (!(el instanceof SVGElement)) return internal
  return { ...internal, tag: el.localName }
}

/**
 * `ward` put on the Subject it's given (a rune's `subject`): an element the hooks' caller didn't spread
 * it on, another's to render, as a router's page is its layout's to move. What a spread of the ward on
 * that element does, its `ref`, its `style` and its attributes, is done here.
 *
 * In a browser alone. A server's markup is whoever rendered the element's, so a ward given its Subject
 * has no Starting style there: what's on the page as it opens should have no entrance (`enter: false`,
 * or a list's `initial: false`).
 *
 * But for `propKeys`, the names its runes' `props` set there: those the hooks write themselves
 * (`settingOn`, `props.ts`), a spread writing no attribute on a server's element as the page
 * hydrates, and the element getting back what it had under each once the ward's owner ends.
 */
const putOn = (ward: Ward, el: WardElement, propKeys: PropKeys): void => {
  settingOn(el, propKeys)
  spread(el, ward, true, isOneOf(propKeys))
}

/**
 * Whether a pass over a ward's runes saw `what` among them (`SEEN`, `rune.ts`). Yes where there was
 * no such pass, for runes that are joined: it's to be looked for then, as it was.
 */
const sawOf = (seen: number | undefined, what: number): boolean => {
  if (Predicate.isUndefined(seen)) return true
  return (seen & what) !== 0
}

/** No rune's `props`: most wards'. */
const NO_PROP_KEYS: PropKeys = {}

/** `make`'s ward: a twin's under its own root, when any of `configs` gives it a `layoutId`, which `seen` says where it's known. */
const wardFor = (configs: ReadonlyArray<RuneConfig>, make: () => Ward, seen?: number): Ward => {
  if (!sawOf(seen, SEEN.layoutId)) return make()
  if (hasLayoutId(configs)) return twinOf(make)
  return make()
}

/** Whether `twin`'s element is inside `el`, and not `el` itself. */
const within =
  (el: HTMLElement) =>
  (twin: Twin): boolean => {
    const other = twin.element()
    if (Predicate.isUndefined(other)) return false
    if (other === el) return false
    return el.contains(other)
  }

/** The edges `ward` is pinned by as it leaves, when it pops: what `createWards` measures a leaving row with. */
export const popAnchorsFor = (ward: object): PopAnchors | undefined => POPS.get(ward)

/** One ward to pop: its element, its anchors, and what pins it and tells the projection once it's measured. */
interface Pop {
  readonly el: HTMLElement
  readonly anchors: PopAnchors
  readonly pinAt: (box: PopBox | undefined) => void
  readonly told: () => void
}

// Module state (#460, Q7): the wards leaving in this flush, popped together once its effects have run.
const leavingNow: Array<Pop> = []

/**
 * Pops every ward that asked in this flush, in two passes: each one measured where it is, then each
 * one pinned. One at a time, a pin takes its ward out of the flow before the next is measured, which
 * then reads as having moved into its place: several leaving together all ended where the first was.
 */
const popAll = (): void => {
  const pops = leavingNow.splice(0)
  const boxes = pops.map((pop) => popBoxOf(pop.el, pop.anchors, undefined))
  pops.forEach((pop, at) => {
    pop.pinAt(boxes[at])
    pop.told()
  })
}

/** `pop`, with whatever else leaves in this flush: after its effects, before the browser paints. */
const popTogether = (pop: Pop): void => {
  if (leavingNow.length === 0) queueMicrotask(popAll)
  leavingNow.push(pop)
}

/**
 * A `show` ward's place in the layout: popped out of the flow as it starts to leave, when its `pop`
 * says so, and the layout projection told as it comes, pops and goes (a presence tells it the same,
 * `PresenceController`'s `projection.notify()`). Nothing with no `layout` Feature built, or on a server.
 */
// Deleted with PR 4's switch (#1124), with `poppedOf`: `DomWard`'s pop (`@wardic/dom`) is their copy, which stays.
const popping = (ward: Ward, made: Joined, state: ShowState, exits: ((now: Seen) => void) | undefined): void => {
  if (Predicate.isUndefined(made.show)) return
  const show = state.shown
  const mounted = state.mounted
  const projection = useBuiltProjection()
  const anchors = popAnchorsOf(made.own("pop"))
  if (Predicate.isNotUndefined(anchors)) POPS.set(ward, anchors)
  state.waits = () => waitsAsItLeaves(ward, state)
  // What it does as it's hidden, shown again, gone or let go, made the first time one of those
  // happens: a ward that only ever mounts makes none of it. Every `show` ward made all of it as it
  // was wired, a dozen closures a ward, a list's row among them.
  let done: Popped | undefined
  const popped = (): Popped => {
    if (Predicate.isNotUndefined(done)) return done
    const now = poppedOf(ward, made, state, show, projection, anchors)
    done = now
    return now
  }
  onCleanup(() => {
    if (Predicate.isNotUndefined(done)) done.ended()
  })
  state.letGo = () => popped().letGo()
  let wasShown: boolean | undefined
  // A ward taken late, by a row or a presence value already leaving (Q20, Q12), was on the page and
  // shown as it was taken: its first run, which reads it hidden already, is its leave, not its mount.
  if (takingLate) wasShown = true
  const shownIs = (shown: boolean): void => {
    const before = wasShown
    wasShown = shown
    // Its first run is its mount, which a `layout` node of its own measures as it registers. A row that
    // comes after its list's first pushes what's after it, which nothing else would tell the projection.
    if (Predicate.isUndefined(before)) {
      if (shown && state.mountMoves && state.affectsLayout) {
        const system = projection()
        if (Predicate.isNotUndefined(system)) system.notify()
      }
      return
    }
    if (before === shown) return
    popped().shown(shown)
  }
  let wasMounted = untrack(mounted)
  /** Whether it has just gone. */
  const mountedIs = (now: boolean): boolean => {
    if (now === wasMounted) return false
    wasMounted = now
    if (now) return false
    popped().gone()
    return true
  }
  // One effect for whether it's shown and whether it's mounted, where there were two, and its exits
  // told from it too where they go by the same two (`exits`: a ward with a `show` of its own, a
  // list's row), where that was a third. In the order the three ran in: shown, mounted, its exits.
  createEffect(
    () => Number(show()) + 2 * Number(mounted()),
    (now) => {
      const shown = now % 2 === 1
      const on = now >= 2
      shownIs(shown)
      const went = mountedIs(on)
      if (Predicate.isNotUndefined(exits)) exits({ shown, on })
      // Last, as a list's own effect over its row came last: its row is dropped, and its ward ended.
      if (went) state.left()
    },
  )
}

/** What a `show` ward's place in the layout does, as each thing happens to it ({@link popping}). */
interface Popped {
  /** It's shown again, or hidden: after its mount. */
  readonly shown: (shown: boolean) => void
  /** It's gone: hidden by its `style`. */
  readonly gone: () => void
  /** What it handed on holds it no more ({@link ShowState.letGo}). */
  readonly letGo: () => void
  /** Its ward has ended. */
  readonly ended: () => void
}

/**
 * What a `show` ward's place in the layout does ({@link Popped}), made the first time something
 * happens to it past its mount: it's hidden, shown again, let go of or ended. A ward that's shown
 * from its mount to its end makes none of it.
 */
const poppedOf = (
  ward: Ward,
  made: Joined,
  state: ShowState,
  show: Accessor<boolean>,
  projection: ReturnType<typeof useBuiltProjection>,
  anchors: PopAnchors | undefined,
): Popped => {
  const sensed = sensedOf(ward)
  const told = (): void => {
    if (!state.affectsLayout) return
    UndefinedOr.map(projection(), notified)
  }
  let pinned: HTMLElement | undefined
  const back = (): void => {
    if (Predicate.isUndefined(pinned)) return
    unpin(pinned)
    pinned = undefined
  }
  // The `layoutId` twins inside its element, handed to their other twins as it starts to leave, in a
  // presence's own order (ADR-0010 *Amendment (#181)*): each twin's ward ends, its element kept, as a
  // framework disposes a presence's leaving child; then the projection brings them back as leaving
  // Followers of their Leads (`handBackWithin`), which fly home. It stays on the page until every
  // handover has ended, as until its own exit lands.
  //
  // Telling the projection of each twin while its ward lived (`handleLeave`'s live branch) was tried
  // first: a twin still flying to its place as the leave began kept that flight running underneath,
  // and as it ended the element was drawn at rest for a frame, the view flashing open as it closed.
  let leaves = 0
  const handBack = (el: HTMLElement): void => {
    const system = projection()
    if (Predicate.isUndefined(system)) return
    const inside = Arr.filter(Arr.fromIterable(TWINS), within(el))
    leaves += 1
    const leave = leaves
    Arr.forEach(inside, (twin) => twin.end())
    // With twins of its own ended, there's no turning round: a presence has its value come back afresh.
    if (!Arr.isArrayEmpty(inside)) state.committed = true
    // Asked whether it ended any or none: a page its router has just disposed holds twins the same
    // way, their wards ended by the navigation and not by it.
    const ask = (): void => {
      if (leave !== leaves) return
      // Its own layout node, if it has one, lives on while it leaves (`live`): a row that lays out.
      const drop = system.handBackWithin(
        el,
        () => {
          // A handover from a leave it has since turned round from: nothing of this one to let go.
          if (leave !== leaves) return
          state.holds -= 1
          state.released()
        },
        true,
      )
      if (Option.isSome(drop)) {
        state.holds += 1
        dropHeld = drop.value
      }
      // What it still holds with no other to take it stays a later twin's to take while it's on the
      // page (ADR-0010 *Amendment (#402)*), and one that does holds it for that handover. Kept this way
      // so it can be ended as the element goes: left to a task's end, a twin nobody took kept its record
      // for as long as nothing asked, and a card made much later flew in from where it had been.
      forget = system.keepLeaving(el, () => {
        // Taken after it let go, or turned round: not this leave's to hold for.
        if (leave !== leaves) return constVoid
        state.holds += 1
        return () => {
          if (leave !== leaves) return
          state.holds -= 1
          state.released()
        }
      })
    }
    // A twin it holds with no other on the page yet: that one may come later in this update, a page
    // the router is still mounting, so it's asked at the task's end, as a presence decides (#482).
    if (system.awaitsTwin(el)) {
      queueMicrotask(ask)
      return
    }
    ask()
  }
  // What the projection keeps of it while it leaves, ended as it goes or comes back.
  let forget: (() => void) | undefined
  const forgetKept = (): void => {
    const end = forget
    if (Predicate.isUndefined(end)) return
    forget = undefined
    end()
  }
  // The handovers of what it handed back, dropped at once: as its ward ends with any still running.
  let dropHeld: (() => void) | undefined
  const ended = (): void => {
    // A leave still to be asked about at its task's end is nobody's once its ward has ended.
    leaves += 1
    const drop = dropHeld
    dropHeld = undefined
    if (Predicate.isNotUndefined(drop)) drop()
    forgetKept()
  }
  // What it handed on holds it no more (a list's row whose item has a row of its own): the handovers
  // run on, hidden or drawn by the projection, until its ward ends; a twin that comes later isn't its
  // to wait for; and it's gone as its own exit lands, or now if that has.
  const letGo = (): void => {
    leaves += 1
    state.holds = 0
    forgetKept()
    state.released()
  }
  // Inert while it leaves (#1109), where its list or presence says so: the element made inert, and whether it
  // was before, given back as its leave turns round, so an app's own `inert` stays.
  let inertOn: HTMLElement | undefined
  let inertWas = false
  const inertLeaving = (el: HTMLElement): void => {
    if (!state.inert) return
    if (inertOn === el) return
    inertOn = el
    inertWas = el.hasAttribute("inert")
    el.toggleAttribute("inert", true)
  }
  /**
   * It's shown again: what still held it lets go, and an element made inert as it left is as it was. A
   * presence's ward that handed twins home is shown again only on a new element, with twins of its own; a
   * `show` ward's turns round where it is, its twins' wards ended and not coming back.
   */
  const takeBack = (): void => {
    leaves += 1
    state.holds = 0
    state.committed = false
    forgetKept()
    const inert = inertOn
    if (Predicate.isUndefined(inert)) return
    inertOn = undefined
    inert.toggleAttribute("inert", inertWas)
  }
  /** The element it's on now, read where it's used and not followed: an effect's callback doesn't track. */
  const elementNow = (): HTMLElement | undefined => {
    if (Predicate.isUndefined(sensed)) return undefined
    return untrack(() => sensed.element())
  }
  // What it has taken to leave with it, held for at each of its leaves until their exits land. The
  // wards inside a row's or a presence value's element (Q20), of the element they were taken from: a
  // presence's ward is on a new element for every value, and what was inside the old one went with
  // it. Its followers with an exit of their own (Q12), each taken once, as they're followers still.
  const inside: Array<ShowState> = []
  let insideOf: HTMLElement | undefined
  const tookFollowers = new WeakMap<Ward, ShowState>()
  /**
   * Its leave, for what leaves with it. A row's or a presence value's element: the wards inside it,
   * still alive as it stays to leave (Q20). Any leader's followers with an `exit` of their own, which
   * they'd never run by its variant names alone (Q12). Taken a microtask on, out of the effect phase,
   * where Solid makes nothing even under an owner given it; it stays until each one's exit has landed.
   */
  const leaveWithIt = (el: HTMLElement): void => {
    queueMicrotask(() => {
      if (untrack(state.shown)) return
      // On the element it left from before, a leave turned round and begun again: what it took inside
      // it is taken already, and holds this leave as it held that one.
      if (insideOf !== el) {
        inside.length = 0
        insideOf = el
      }
      if (state.sweeps) sweepInside(el, ward, state.shown, inside)
      const swept = [...inside]
      followersLeaving(ward, state.shown, tookFollowers, swept)
      Arr.forEach(swept, (inner) => {
        if (!untrack(inner.leaves)) return
        inner.gone = holdOn(state)()
      })
      // With no exit of its own, it has nothing to land: its leave is landed now, and it's gone once
      // what it took has let it go, or at once if it took nothing that leaves.
      if (!untrack(state.exits)) state.landed()
    })
  }
  const shownTo = (shown: boolean): void => {
    if (shown) takeBack()
    if (!shown && untrack(state.leaves)) {
      const leaving = elementNow()
      // The projection reads each twin's options as it hands it over, once, as at a mount: untracked, so said.
      if (Predicate.isNotUndefined(leaving)) {
        inertLeaving(leaving)
        untrack(() => handBack(leaving))
        leaveWithIt(leaving)
      }
    }
    if (shown) {
      back()
      told()
      return
    }
    if (Predicate.isNotUndefined(anchors) && untrack(state.leaves)) popOut(anchors)
    told()
  }
  /** It pops as it leaves (`pop`), by `anchors`: its element, where it's on one, pinned where it is. */
  const popOut = (anchors: PopAnchors): void => {
    const el = elementNow()
    if (Predicate.isUndefined(el)) return
    // Where it was before the change, when a list measured it then (`createWards`); else where it is,
    // measured with every other ward leaving in this flush, before any of them is pinned.
    const ahead = UndefinedOr.map(made.own("popBox") as (() => PopBox | undefined) | undefined, boxNow)
    const pinAt = (box: PopBox | undefined): void => {
      if (Predicate.isUndefined(box)) return
      if (untrack(show)) return
      pin(box)
      pinned = el
    }
    UndefinedOr.match(ahead, { onDefined: pinAt, onUndefined: () => popTogether({ el, anchors, pinAt, told }) })
  }
  // Gone: hidden by its `style`, so its pin comes off, and what's beside it closes up if it wasn't popped.
  const gone = (): void => {
    back()
    forgetKept()
    told()
  }
  return { shown: shownTo, gone, letGo, ended }
}

/** A rune that's a config as it's written: not a `createRune(fn)`, whose config isn't known until it has run. */
const isWrittenConfig = (rune: AnyRune): rune is RuneConfig => !isFunctionRune(rune)

/**
 * `key` as the runes written as configs give it, the last of them that gives one, as a later rune's
 * wins when they join: what's known of it before a `createRune(fn)` among them has run, whose ward is
 * made before its config is known.
 */
const knownBeforeFunctionRunes = <K extends "follow" | "show">(runes: ReadonlyArray<AnyRune>, key: K): RuneConfig[K] | undefined =>
  // Found from the last rune back, with no list made on the way. Read untracked, as the ward's made:
  // a getter's is read for what it is now, not followed.
  untrack(() =>
    Option.getOrUndefined(
      Option.map(
        Arr.findLast(runes, (rune): rune is RuneConfig => isWrittenConfig(rune) && Predicate.isNotUndefined(rune[key])),
        (rune) => rune[key],
      ),
    ),
  )

/**
 * `internal` with the tag the last of `configs` to name one gives (a function rune's among them, run
 * by now), so an SVG element's attribute keys render as attributes: as it is where none names one.
 * Read untracked, as the ward's made.
 */
const taggedOf = (internal: WardInternals, configs: ReadonlyArray<RuneConfig>): WardInternals => {
  const tag = lastGiven(configs, "tag")
  if (Predicate.isUndefined(tag)) return internal
  return { ...internal, tag }
}

/**
 * `internal`, told its ward can never want a gesture where `has` gives none of `GESTURE_KEYS` (#525's
 * `gestureless`, as today's elements tell it). A ward's keys are fixed as it's made, so one that names
 * no gesture watches for one only from a first want through its lifecycle (a `when("hover")`), and
 * makes no computation for gestures until then: a hook ward made one every time (the gap grill's
 * Q27, the utility `w.div`'s computation more than today's). Its factory's `kind` told so is kept, so a
 * ward made with it as it is makes no internals of its own.
 */
const gesturesTold = (internal: WardInternals, kind: WardInternals, has: (key: string) => boolean): WardInternals => {
  if (internal.gestureless === true) return internal
  // One sharing another's lifecycle, a function rune's (`share`), is told its wants through that
  // one's: what reads `hovering` there wants its gesture, and only its own watch would start it here.
  if (Predicate.isNotUndefined(internal.share)) return internal
  if (Arr.some(GESTURE_KEYS, (key) => has(key))) return internal
  if (internal === kind) return gesturelessKind(kind)
  return { ...internal, gestureless: true }
}

/**
 * Each factory's internals, told gestureless: made as a factory's are first asked for, by `gesturelessKind`.
 *
 * Module state (#460, Q7): held weakly by the internals it's for, so it goes with them.
 */
const GESTURELESS = new WeakMap<WardInternals, WardInternals>()

/** `kind`, a factory's internals, told gestureless, kept for the next ward it makes. */
const gesturelessKind = (kind: WardInternals): WardInternals => {
  const kept = GESTURELESS.get(kind)
  if (Predicate.isNotUndefined(kept)) return kept
  const told: WardInternals = { ...kind, gestureless: true }
  GESTURELESS.set(kind, told)
  return told
}

/** The ward's `follow`, as the runes written as configs give it: a function rune's ward is made under it. */
const followOf = (runes: ReadonlyArray<AnyRune>): RuneConfig["follow"] => knownBeforeFunctionRunes(runes, "follow")

/** A follower's options: the ward it follows, its variant parent. */
const parentOptions = <P>(parent: P): { readonly parent: P } => ({ parent })

/**
 * Where one ward's Features come from: its internals, what's told its config before it's made, and
 * what's done to each ward made with them.
 */
export interface Begun {
  readonly kind: WardInternals
  /** Told its config before it's made, as its keys read then: asked for only by one whose Features are found by it. */
  readonly config: (config: () => ReadByKey) => void
  readonly made: (ward: Ward) => Ward
  /**
   * What makes the binding's ward of a config, where it isn't a plain ward: a Reorder group's item
   * (`reorder.ts`). Left out, `wardWith`. Handed the names its runes' `props` set too (`props.ts`),
   * for one whose binding sets some of them itself and takes its own config's for those.
   */
  readonly make?: ((config: WardConfig, internal: WardInternals, propKeys: PropKeys) => Ward) | undefined
  /**
   * The loads a ward of it on core's ward brings a Feature its runes use by, where the page doesn't give it:
   * {@link auto}'s. Left out, as a `makeWard`'s, it has the Features it's given alone.
   */
  // #1124's PR 4, Q16 (b).
  readonly loads?: DomWard.Loads | undefined
}

/** The binding's ward of `config`: `begun`'s own maker's, else a plain ward. */
const bindingWardOf = (begun: Begun, config: WardConfig, internal: WardInternals, propKeys: PropKeys): Ward => {
  const make = begun.make
  if (Predicate.isUndefined(make)) return wardWith(config, internal)
  return make(config, internal, propKeys)
}

/** A ward's readiness, as its `next` and its `when` give it. */
export interface Ready {
  readonly next: () => Promise<undefined>
  readonly when: () => Accessor<undefined>
}

/**
 * `"ready"` for a ward whose Features are `instance`'s (probe: hooks-first): one promise, made the
 * first time it's asked for and kept, resolved once none of them is still on its way. So it can't be
 * missed: asked for after the last has arrived, it's resolved already.
 *
 * Nothing is made for a ward nobody asks: what follows its Features is one effect, under the owner the
 * ward was made under, started at the first ask.
 */
const readyOf = (instance: Feature.InstanceFeatures, owner: Owner | null): Ready => {
  let arrived: Promise<undefined> | undefined
  const next = (): Promise<undefined> => {
    if (Predicate.isNotUndefined(arrived)) return arrived
    const landing = new Promise<undefined>((resolve) => {
      runWithOwner(owner, () => {
        // The ward's own Features on this page: the loads its elements started, or start now.
        const own = useInstanceFeatures(instance)
        createEffect(
          () => own.pending(),
          (pending) => {
            if (!pending) resolve(undefined)
          },
          CLIENT_ONLY,
        )
      })
    })
    arrived = landing
    return landing
  }
  return {
    next,
    // Its promise is made here, where it's asked for, and only read in the memo: a promise made
    // inside a computation while the page hydrates is one that never settles.
    when: () => {
      const landing = next()
      return createMemo<undefined>(() => landing, { equals: false })
    },
  }
}

const READY = "ready"

/**
 * A ward's own `when`, `next` and `each`, over the ones every ward shares. A gesture's event asks for
 * its Feature as it's first listened to (`ask`), and `"ready"` is the hooks' to tell ({@link readyOf}),
 * of the Features `instance` brings.
 */
const withOwnEvents = (ward: Ward, ask: (name: AutoFeature) => void, instance: Feature.InstanceFeatures): Ward => {
  // Told what they go by, and no more: its `when`, `next` and `each` are every ward's ({@link SHARED}),
  // each made for this ward the first time it's read. What its reads go by too (`reads.ts`).
  const kept = keptOf(ward)
  kept.ask = ask
  kept.instance = instance
  kept.owner = getOwner()
  return ward
}

/** `kept`'s ward's readiness, made the first time it's asked for. */
const readinessOf = (kept: Kept, instance: Feature.InstanceFeatures): Ready => {
  const known = kept.ready
  if (Predicate.isNotUndefined(known)) return known
  const made = readyOf(instance, kept.owner)
  kept.ready = made
  return made
}

/** A ward's members that listen for its events, by name. */
type ListeningMember = "when" | "next" | "each" | "on"

/** Whether `member` takes `"ready"`: `when` and `next`, not `each` or `on`, which hear what happens, and readiness is a state. */
const takesReady = (member: ListeningMember): member is "when" | "next" => Bool.or(member === "when", member === "next")

/** The members every ward shares as they were, before the hooks' own took their place: what a ward the hooks didn't make still reads, and what theirs listen through. */
type SharedBefore = Readonly<Record<ListeningMember, ReturnType<typeof sharedMember>>>

// Module state (#460, Q7): the members every ward shares as they were, read as the hooks' take their place
// ({@link wardWithWards}), once. Not as this module loads (#1124's PR 4, Q50): an app with no `wardWith` ward reads none.
let sharedBefore: SharedBefore | undefined

/**
 * One of a hooks ward's `when`, `next`, `each` and `on`, for `kept`'s ward: `shared` with a gesture's
 * Feature asked for as its event is first listened to, and `"ready"` told by the hooks. `each` and `on`
 * have no `"ready"`: it's a moment, not a stream.
 */
const listening = (member: ListeningMember, kept: Kept, ask: (name: AutoFeature) => void, instance: Feature.InstanceFeatures, shared: Listening): Listening => {
  const through = (event: string, fn?: (value: unknown) => void): unknown => {
    const feature = featureOfEvent(event)
    if (Predicate.isNotUndefined(feature)) ask(feature)
    return shared(event, fn)
  }
  if (!takesReady(member)) return through
  return (event) => {
    if (event === READY) return readinessOf(kept, instance)[member]()
    return through(event)
  }
}

/** A ward's own exits: what one made under a presence hears of its own waiters ({@link Watched}). */
const EXIT_NAMES: ReadonlySet<string> = new Set<string>(["exitStart", "exitComplete"])

/** `member` of `watched`'s exits, for one of their names: `on`'s calling `fn`. Not `when`'s, which takes no exits ({@link refusingExits}). */
const watchedExit = (member: ListeningMember, watched: Watched, event: PresenceEvent, fn: ((value: unknown) => void) | undefined): unknown => {
  if (member === "next") return watched.waiters.wait(event)
  if (member === "each") return eachOf<PresenceEvents, PresenceEvent>(watched.waiters, event)
  return onEvent<PresenceEvents, PresenceEvent>(watched.waiters, event, UndefinedOr.getOrThrow(fn))
}

/**
 * A ward's `when`, which takes no exits: an effect over one runs only while the component that made it
 * lives, and a ward's leave often outlasts it (under a `<Presence>`, the last ward in a leaving row or
 * value). Asked for one, it throws, naming `on`, which hears it wherever the ward is.
 */
// The callback-form grill (Q19, Q20, Q23): it was a development warning under a `<Presence>` alone, and
// nothing said where the last ward to land in a row or value lost its end.
const refusingExits =
  (own: Listening): Listening =>
  (event) => {
    refuseExitWhen(event)
    return own(event)
  }

/**
 * `base`, its exits heard of `watched` where the ward was made under a presence, until a presence of the
 * hooks' takes it: from then on that one says when it leaves, told to its own lifecycle while its
 * component lives, every value's leave in turn.
 */
// #1098's code review: a ward `createPresence` took inside a `<Presence>` heard its first value's leave on
// its watch, which the boundary ended as that value's element went: every leave after rejected.
const watchedListening = (member: ListeningMember, kept: Kept, watched: Watched, base: Listening): Listening => (event, fn) => {
  if (EXIT_NAMES.has(event) && !takenNow(kept)) return watchedExit(member, watched, event as PresenceEvent, fn)
  return base(event, fn)
}

// Module state (#460, Q7; #1098): each function rune's ward whose finished ward isn't made yet, held weakly,
// from its rune's body until `createWard` hands that ward back: with the exit waits asked of it so far, which
// start on that ward then ({@link finishing}).
const UNFINISHED = new WeakMap<object, Array<() => void>>()

/** A ward's `when`, `next`, `each` and `on`, as one reads them by name. */
type Listens = Readonly<Record<ListeningMember, Listening>>

/** The ward a function rune's ward is part of, its members read by name. */
const finishedOf = (holder: object): Listens => onOf(holder as Ward) as unknown as Listens

/**
 * A wait for `event`, an exit, of the ward `holder` is part of: at once where that's made, else as
 * `createWard` hands it back, in the same task, so an exit that begins before the next one is heard.
 */
// Where `createWard` throws before then, it's never started, and never settles.
const exitWait = (holder: object, event: string): Promise<unknown> => {
  const starts = UNFINISHED.get(holder)
  if (Predicate.isUndefined(starts)) return finishedOf(holder).next(event) as Promise<unknown>
  return new Promise((resolve, reject) => {
    starts.push(() => void (finishedOf(holder).next(event) as Promise<unknown>).then(resolve, reject))
  })
}

/**
 * An `on` of `event`, an exit, of the ward `holder` is part of: at once where that's made, else as
 * `createWard` hands it back, in the same task, as an exit's wait is ({@link exitWait}).
 */
const exitOn = (holder: object, event: string, fn: (value: unknown) => void): (() => void) => {
  const starts = UNFINISHED.get(holder)
  if (Predicate.isUndefined(starts)) return finishedOf(holder).on(event, fn) as () => void
  let stop: () => void = constVoid
  let stopped = false
  starts.push(() => {
    if (stopped) return
    stop = finishedOf(holder).on(event, fn) as () => void
  })
  return () => {
    stopped = true
    stop()
  }
}

/**
 * `member` of a function rune's ward read in its rune's body, before the ward it's part of is made: that
 * ward's, as it's called, once it's made. Before then, `own` hears every event but the exits, the two
 * sharing a lifecycle. A `next`, `each` or `on` of an exit listens on the finished ward, which under a
 * presence hears its exits as its component has ended ({@link exitWait}, {@link exitOn}). Its `when` takes
 * no exits ({@link refusingExits}).
 */
// #1098: they were the function rune's ward's own, whose exits end with the component under a `<Presence>`.
const earlyListening = (member: ListeningMember, holder: object, own: Listening): Listening => (event, fn) => {
  if (!UNFINISHED.has(holder)) return finishedOf(holder)[member](event, fn)
  if (!EXIT_NAMES.has(event)) return own(event, fn)
  if (member === "next") return exitWait(holder, event)
  if (member === "each") return eachOf<Record<string, unknown>, string>({ wait: (name) => exitWait(holder, name) }, event)
  return exitOn(holder, event, UndefinedOr.getOrThrow(fn))
}

/**
 * `member` as every ward shares it: the hooks' own for a ward with Features of its own, and its exits
 * its own waiters' for one made under a presence, made at its first read and kept; as it was for any other.
 * A function rune's ward's is the ward it's part of's ({@link earlyListening} in its rune's body).
 */
const sharedListening = (member: ListeningMember): PropertyDescriptor => ({
  configurable: true,
  get(this: object): Listening {
    // Read before the hooks' own took their place (`wardWithWards`), which put this getter there.
    const shared = UndefinedOr.getOrThrow(sharedBefore)[member].call(this)
    // #1098: a function rune's ward listens as the ward it's part of, which under a presence hears its exits.
    const on = onOf(this as Ward)
    const kept = keptFor(on)
    if (Predicate.isUndefined(kept)) return shared
    const made = kept[member]
    if (Predicate.isNotUndefined(made)) return made
    const ask = kept.ask
    const instance = kept.instance
    let base = shared
    if (Predicate.isNotUndefined(ask) && Predicate.isNotUndefined(instance)) base = listening(member, kept, ask, instance, shared)
    const watched = kept.watched
    let own = base
    if (Predicate.isNotUndefined(watched)) own = watchedListening(member, kept, watched, base)
    if (UNFINISHED.has(on)) own = earlyListening(member, on, own)
    if (member === "when") own = refusingExits(own)
    kept[member] = own
    return own
  },
})

/**
 * `hold` of a function rune's ward read in its rune's body, before the ward it's part of is made: that
 * ward's, as it's called. Called before then, it holds nothing: nothing is leaving.
 */
const holdLater =
  (holder: object) =>
  (): (() => void) => {
    if (UNFINISHED.has(holder)) return constVoid
    return (onOf(holder as Ward) as HookWard).hold()
  }

/**
 * `made`, the ward `holder`'s function runes are part of, as `createWard` hands it back: what was asked of
 * `holder` in their bodies is that ward's from now on: its exit waits and listeners start on it, made under its
 * presence's watch where it has one.
 */
const finishing = (holder: object | undefined, made: HookWard): HookWard => {
  if (Predicate.isUndefined(holder)) return made
  const starts = UNFINISHED.get(holder)
  UNFINISHED.delete(holder)
  UndefinedOr.map(starts, (all) => Arr.forEach(all, (start) => start()))
  return made
}

/**
 * What the hooks give every client ward to share (`shareMembers`, `ward.tsx`), once, as a maker of
 * `wardWith`'s wards is made ({@link wardWithWards}): whether it's mounted, shown and leaving, its six
 * reads, and their own `when`, `next` and `each`.
 * Each reads what the hooks keep of the ward it's read on (`kept.ts`), so a ward carries nothing
 * for them. A ward the hooks didn't make reads as one with no `show`: on the page, shown, not leaving.
 */
const SHARED: PropertyDescriptorMap = {
  mounted: {
    configurable: true,
    get(this: object): Accessor<boolean> {
      const kept = keptFor(this)
      if (Predicate.isUndefined(kept)) return ALWAYS
      return kept.mounted
    },
  },
  shown: {
    configurable: true,
    get(this: object): Accessor<boolean> {
      const kept = keptFor(this)
      if (Predicate.isUndefined(kept)) return ALWAYS
      return kept.shown
    },
  },
  exiting: {
    configurable: true,
    get(this: object): Accessor<boolean> {
      const kept = keptFor(this)
      if (Predicate.isUndefined(kept)) return NEVER
      const made = kept.exiting
      if (Predicate.isNotUndefined(made)) return made
      const exiting = (): boolean => !kept.shown() && kept.mounted()
      kept.exiting = exiting
      return exiting
    },
  },
  hold: {
    configurable: true,
    get(this: object): () => () => void {
      // A function rune's ward holds the leave of the ward it's part of: read in its rune's body, as it's called (#1098).
      const on = onOf(this as Ward)
      if (UNFINISHED.has(on)) return holdLater(on)
      const kept = keptFor(on)
      if (Predicate.isUndefined(kept)) return NO_HOLD
      const made = kept.hold
      if (Predicate.isNotUndefined(made)) return made
      const state = leavingOf(kept)
      const watched = kept.watched
      if (Predicate.isUndefined(state)) return NO_HOLD
      let hold = holdOn(state)
      // Made under a presence: its leave is that presence's to hold, unless one of the hooks' took it.
      if (Predicate.isNotUndefined(watched)) hold = heldBy(kept, watched, hold)
      kept.hold = hold
      return hold
    },
  },
  ...READS,
  when: sharedListening("when"),
  next: sharedListening("next"),
  each: sharedListening("each"),
  on: sharedListening("on"),
}

/**
 * `ward.hold()` for a ward made under a presence ({@link watchedUnder}): the presence's hold on the leave
 * under way, from its leave to its end; nothing before or after. `own`, where a presence of the hooks'
 * has taken it since, and its leave is that one's.
 */
const heldBy =
  (kept: Kept, watched: Watched, own: () => () => void) =>
  (): (() => void) => {
    if (takenNow(kept)) return own()
    const late = watched.late
    if (Predicate.isUndefined(late)) return constVoid
    return late()
  }

/** The state a ward leaves by, where a hook shows it: its `show`'s or a list row's, or a presence's that may take it. */
const leavingOf = (kept: Kept): ShowState | undefined => {
  const show = kept.show
  if (Predicate.isNotUndefined(show)) return show
  const take = kept.take
  if (Predicate.isUndefined(take)) return undefined
  return take.state
}

/**
 * `ward.hold()` for a ward that leaves by `state` (Q15): one more thing keeping it on the page, as the
 * `layoutId` handovers it gave back do ({@link ShowState.holds}), until the release it hands back.
 * Nothing, where it isn't leaving. Its turn round lets every hold go (`takeBack`), so a release from
 * an earlier leave does nothing.
 */
const holdOn =
  (state: ShowState) =>
  (): (() => void) => {
    if (untrack(state.shown) || !untrack(state.mounted)) return constVoid
    const turn = state.turn()
    state.holds += 1
    let released = false
    return () => {
      if (released) return
      released = true
      if (state.turn() !== turn) return
      state.holds -= 1
      state.released()
    }
  }

/**
 * A ward's Features from `kind`, the same for every ward: a `makeWard` given its Features. With `loads`, a
 * ward on core's ward brings by them a Feature it uses that the page doesn't give: {@link auto}'s.
 */
export const fixed = (kind: WardInternals, loads?: DomWard.Loads): (() => Begun) => {
  const instance = kind.instance
  // A server's ward hears nothing, and one with no Features of its own (a Reorder's row) is left as it is.
  const made = (ward: Ward): Ward => {
    if (isServer) return ward
    if (Predicate.isUndefined(instance)) return ward
    return withOwnEvents(ward, constVoid, instance)
  }
  // Once for every ward made with them: whether an element enters afresh is asked of the ward itself.
  const begun: Begun = { kind: { ...kind, ...HOOK_TOLD, entersFresh: saidFresh, leaving: saidLeaving }, config: constVoid, made, loads }
  return () => begun
}

/**
 * Whether the next element `ward` is given enters afresh, from its `initial`: its presence said so
 * ({@link Taken.fresh}). The one function every hooks ward's internals carry (`entersFresh`), asked
 * of the ward itself, so nothing is made for it ward by ward.
 */
const saidFresh = (ward: object): boolean => {
  const kept = keptFor(ward)
  if (Predicate.isUndefined(kept)) return false
  return kept.fresh
}

/**
 * Whether `ward` is leaving now, its exit running as its `show` is off (#1108): what every hooks ward's
 * internals carry (`leaving`), asked of the ward itself as each of its targets is run.
 */
const saidLeaving = (ward: object): boolean => {
  const kept = keptFor(ward)
  if (Predicate.isUndefined(kept)) return false
  const show = kept.show
  if (Predicate.isNotUndefined(show)) return show.leaving()
  // A ward a presence took (`createPresence`, a leaving row's or value's): its state is the take's.
  const take = kept.take
  if (Predicate.isUndefined(take)) return false
  if (!take.taken) return false
  return take.state.leaving()
}

/**
 * The Features of a hooks ward that brings its own (`createWard`'s, `createWards`'): none given, since core's ward
 * asks for each as its config does (`DomWard`), by dom's loads.
 */
// #1124's PR 4, step 6: every hooks ward is core's ward's, which brings its own; `auto.ts`'s asking went with them.
// Q16 (b): the loads are `auto`'s alone, so an app that makes its wards with a `makeWard` ships none of them.
export const auto: () => Begun = /*#__PURE__*/ fixed(SLIM, DomWard.LOADS)

/**
 * What a presence takes a ward by (`createPresence(ward, value)`): how it gives the ward its word on
 * whether its value is on the page, and the ward's state as a `show` ward's. The ward is the one
 * `createWard` made, driven where it is: a sensor or a listener made on it hears every value's element.
 */
export interface Taken {
  /**
   * Gives the ward its presence's word, an accessor: called once, as the presence is made. The word is
   * derived, and nothing is written as it's made: what read the ward before its presence was hears of
   * it once the page has settled, by the ward's one write ({@link tell}).
   */
  readonly drive: (shown: Accessor<boolean>) => void
  /** The ward's state: whether it's shown, whether it leaves by an exit, and what's told as that lands. */
  readonly state: ShowState
  /** Says that the next element it's given enters from its `initial`: its value came after the page opened. */
  readonly fresh: () => void
}

const TAKEN_TWICE = "createPresence(ward, value): this ward already has a presence. Make a ward for each."

/**
 * What a presence takes a ward `createWard` made by: the ward, its `show` state, and its runes as one
 * config, where it has an `animate` to leave by (none: it leaves at once). Data alone, as the ward is
 * made: what taking does with it is {@link takenOf}'s, so an app that never makes a presence ships
 * none of it (`takenLater`, `fixLater`, `targetAgain` and Solid's `refresh`: 0.3 to 0.5 KB, gzip).
 */
export interface Takeable {
  readonly ward: Ward
  readonly state: ShowState
  readonly runes: (() => Joined) | undefined
  /** Its runes' `ref`s, where its binding runs them (the cheap `ref`): a presence that takes it has them go by its word. */
  readonly refs: MountedRefs | undefined
  /** Whether a presence has taken it: one may, once. */
  taken: boolean
}

/**
 * Takes `ward` for a presence, once: `undefined` for a ward that isn't one `createWard` handed out (a
 * row's, another library's), or that has a `show` of its own and comes and goes by that.
 */
// #1124's PR 4, step 6: every ward `createWard` hands out is core's ward's.
export const takenOf = (ward: object): Taken | undefined => {
  if (!isCoreHookWard(ward)) return undefined
  return coreTakenOf(ward)
}

/**
 * Takes `ward`, a hooks ward core's ward runs, for `createPresence`, once: its `show` the presence's word from its
 * `drive`, and its reads the presence's. It's gone once its leave has landed, its followers' and what it took
 * inside it with it, and it waits for that only while it's on an element. None for one with a `show` of its own.
 */
// #1124's PR 4, step 2: core's ward lays its exit over where it was shown, and lands after its followers (Q27).
const coreTakenOf = (ward: object): Taken | undefined => {
  if (!coreTakeable(ward)) {
    if (Predicate.isNotUndefined(coreTakenBy(ward))) throw misuse("WARDIC_PRESENCE_WARD_TAKEN", TAKEN_TWICE)
    return undefined
  }
  const state = showState()
  state.awaited = false
  state.sweeps = true
  // On an element, it stays to leave by an exit of its own, or for what's inside it or following it that
  // leaves by theirs, asked of the page as it's hidden. With neither, it's gone at once.
  state.leaves = () => {
    if (!coreAttached(ward)) return false
    if (coreExits(ward)) return true
    return untrack(() => coreWaits(ward))
  }
  return {
    drive: (shown) => void coreTake(ward, shown, state, true),
    state,
    fresh: () => coreFresh(ward),
  }
}

/** Whether `ward`, a hooks ward core's ward runs, waits as it leaves with no exit of its own: for its followers with one, or what's inside it. */
const coreWaits = (ward: object): boolean => {
  if (followerWithExit(ward)) return true
  return UndefinedOr.match(coreElementOf(ward), {
    onUndefined: constFalse,
    onDefined: (element) => UndefinedOr.match(element(), { onUndefined: constFalse, onDefined: (el) => leavesInside(el, ward as Ward) }),
  })
}

/**
 * `found`, a hooks ward core's ward runs inside a leaving row or presence value (Q20), taken by it as it first
 * leaves: its `show` is whether that one is `shown`, so it leaves and comes back with it, its element going with
 * that one's: drawn where its own exit left it, never off show. Its leaving state,
 * which holds what took it where it has somewhere to leave by; none where it isn't the row's to take.
 */
const coreTakenInside = (found: object, shown: Accessor<boolean>): ShowState | undefined => {
  if (!coreTakeable(found)) return undefined
  const state = showState()
  state.awaited = false
  state.shown = shown
  state.sweeps = true
  state.leaves = Bool.match(coreLeaves(found), { onTrue: () => ALWAYS, onFalse: () => NEVER })
  coreTakeInside(found, shown, state)
  return state
}

/** How `take`'s ward is taken: at once, with nowhere to leave to, else by its runes. Its refs go by its presence's word from then. */
const takenBy = (take: Takeable): Taken => {
  const taken = UndefinedOr.match(take.runes, {
    onUndefined: () => takenAtOnce(take.state)(),
    onDefined: (runes) => takenLater(take.ward, take.state, runes)(),
  })
  UndefinedOr.map(take.refs, (refs) => refsTaken(refs, take.ward))
  return taken
}

/** Whether a ward comes and goes by a `show` or a presence of its own: a row, a `show` ward, a presence's ward. */
const ownsItsLeave = (kept: Kept): boolean => {
  if (Predicate.isNotUndefined(kept.show)) return true
  const take = kept.take
  return Predicate.isNotUndefined(take) && take.taken
}

/**
 * `found`, a ward inside a leaving row or presence value (the gap grill's Q20), taken by it as it first
 * leaves: its presence's word is whether that one is `shown`, so it leaves and comes back with it, and
 * as it leaves it sweeps what's inside its own element. Its leaving state; none where it isn't the
 * row's to take: a follower, one a presence may not take, or one made under no owner. Taken late, as
 * nothing is settling and no component is being made: what's told at a settle is told now, and it's
 * aimed again outside any owner.
 */
const takenInside = (found: Ward, kept: Kept, shown: Accessor<boolean>): ShowState | undefined => {
  if (FOLLOWING.has(found)) return undefined
  return takenLate(found, kept, shown)
}

/**
 * `found` taken late by something that leaves, as a leaving row takes what's inside it (Q20) and a
 * leader its followers with an exit of their own (Q12): its presence's word is whether that one is
 * `shown`. Its leaving state; none for one a presence may not take, one taken already, or one made
 * under no owner.
 */
const takenLate = (found: Ward, kept: Kept, shown: Accessor<boolean>): ShowState | undefined => {
  const take = kept.take
  if (Predicate.isUndefined(take) || take.taken) return undefined
  const owner = kept.owner
  if (Predicate.isNull(owner)) return undefined
  take.taken = true
  takingLate = true
  try {
    runWithOwner(owner, () => takenBy(take)).drive(shown)
  } finally {
    takingLate = false
  }
  // With nowhere to leave to, it has no wiring to tell its exits from (#1099).
  if (Predicate.isUndefined(take.runes)) runWithOwner(owner, () => tellingExitsAtOnce(found, take.state))
  // It ends with what took it, unless that comes back: it stays where its exit left it, as a list's
  // leaving row does, where it rested at its `initial`, and showed, its spread's `style` not read again.
  take.state.ends = () => !untrack(shown)
  targetAgain(found)
  return take.state
}

/**
 * `leader`'s followers with an `exit` of their own, each taken by it as it first leaves (Q12) and kept
 * in `took`, each one's leaving state added to `into`. Its followers now: one whose owner has ended
 * is one no more ({@link followsOf}), so a presence value's follower holds that value's leave alone.
 */
const followersLeaving = (leader: Ward, shown: Accessor<boolean>, took: WeakMap<Ward, ShowState>, into: Array<ShowState>): void => {
  const all = FOLLOWERS.get(leader)
  if (Predicate.isUndefined(all)) return
  Iter.forEach(all, (follower) => {
    if (!follower.exits) return
    const before = took.get(follower.ward)
    if (Predicate.isNotUndefined(before)) {
      into.push(before)
      return
    }
    const engine = engineOf(follower.ward)
    if (Predicate.isUndefined(engine)) return
    const taken = engine.follows(follower.ward, shown)
    if (Predicate.isUndefined(taken)) return
    took.set(follower.ward, taken)
    into.push(taken)
  })
}

/**
 * What `self`, a leaving row or presence value, takes inside `el` (Q20), depth first, each one's
 * leaving state added to `into`. A ward with a leave of its own (a row, a `show` ward, a presence's)
 * keeps what's inside it, and so does a twin, its handback's; one it takes sweeps its own inside as it
 * leaves; past any other element it looks further in. Each ward is its engine's to take ({@link Engine.sweep}).
 */
const sweepInside = (el: Element, self: Ward, shown: Accessor<boolean>, into: Array<ShowState>): void =>
  Iter.forEach(el.children, (child) => {
    const found = wardOn(child)
    if (Predicate.isNotUndefined(found) && found !== self) {
      const engine = engineOf(found)
      if (Predicate.isNotUndefined(engine)) {
        if (engine.sweep(found, shown, into)) return
      }
    }
    sweepInside(child, self, shown, into)
  })

/**
 * What the hooks do with the wards one engine runs, core's ward or `wardWith` (#1124's Q10 (b)), where a ward of either
 * leaves with a row, presence value or leader of either's: inside a leaving row or value, or following a leader that
 * leaves. Each engine answers for its own wards.
 */
// #1124's PR 4, Q50: both halves were in every app that made a hooks ward, inline: `wardWith`'s, with the members its wards
// share, 4.8 to 5.1 KB gzip of an app of `createWard`s alone, and core's 0.1 of one of `w.<tag>` elements alone. Each is
// given now by the makers of its wards, as each is made ({@link coreWards}, {@link wardWithWards}), so an app that makes
// wards of one alone ships nothing of the other's.
interface Engine {
  /**
   * `found`, inside a leaving row or presence value, taken by it where it's to be taken, its leaving state added to
   * `into`: whether the walk stops at it, what's inside it its own.
   */
  readonly sweep: (found: Ward, shown: Accessor<boolean>, into: Array<ShowState>) => boolean
  /**
   * Whether a leaving row or presence value would take `found` and wait for it ({@link leavesInside}): none where the walk
   * looks inside it.
   */
  readonly leaves: (found: Ward) => boolean | undefined
  /** `follower`, with an exit of its own, taken by its leader as it leaves (Q12): its leaving state, none where it can't be taken. */
  readonly follows: (follower: Ward, shown: Accessor<boolean>) => ShowState | undefined
}

/** What the hooks do with a ward core's ward runs (#1124's PR 4): every ward `createWard` hands out, and every list's row. */
const CORE_ENGINE: Engine = {
  // Taken where a presence may take it; else it has a leave of its own, a `show` or a presence's, and keeps what's
  // inside it. One that follows leaves with its leader, and is looked past, as `wardWith`'s is.
  sweep: (found, shown, into) => {
    if (FOLLOWING.has(found)) return false
    if (TWIN_WARDS.has(found)) return true
    const taken = coreTakenInside(found, shown)
    if (Predicate.isNotUndefined(taken)) into.push(taken)
    return true
  },
  // Taken where a presence may take it, it holds the leave where it has somewhere to leave by.
  leaves: (found) => {
    if (FOLLOWING.has(found)) return undefined
    if (TWIN_WARDS.has(found)) return false
    return coreLeaves(found)
  },
  // Taken as one inside a leaving row is (step 6).
  follows: (follower, shown) => coreTakenInside(follower, shown),
}

/** What the hooks do with a ward `wardWith` runs (#1124's Q10 (b)): a `w.<tag>` element's, a Reorder item's. */
const WARD_WITH_ENGINE: Engine = {
  // One with a leave of its own, or a twin, keeps what's inside it; one a presence may take is taken late.
  sweep: (found, shown, into) => {
    const kept = keptFor(found)
    if (Predicate.isUndefined(kept)) return false
    if (ownsItsLeave(kept) || TWIN_WARDS.has(found)) return true
    const taken = takenInside(found, kept, shown)
    if (Predicate.isUndefined(taken)) return false
    into.push(taken)
    return true
  },
  leaves: (found) => {
    const kept = keptFor(found)
    if (Predicate.isUndefined(kept)) return undefined
    if (ownsItsLeave(kept) || TWIN_WARDS.has(found)) return false
    if (takesInside(found, kept)) return true
    return undefined
  },
  follows: (follower, shown) => {
    const kept = keptFor(follower)
    if (Predicate.isUndefined(kept)) return undefined
    return takenLate(follower, kept, shown)
  },
}

// Module state (#460, Q7): core's half, given once a maker of its wards is made: the page's, for every provider.
let coreEngine: Engine | undefined
// Module state (#460, Q7): `wardWith`'s half, the same.
let wardWithEngine: Engine | undefined
// Module state (#460, Q7): what a list reads of its rows core's ward runs, given once a maker of rows is.
let coreRows: ((ward: object) => ShowState) | undefined
// Module state (#460, Q7): what a list would read of a row `wardWith` runs, given with `wardWith`'s half.
let wardWithRows: ((ward: object) => ShowState | undefined) | undefined

/** Gives the hooks what they do with wards core's ward runs ({@link CORE_ENGINE}): as a maker of them is made ({@link wardOf}). */
const coreWards = (): void => {
  coreEngine = CORE_ENGINE
}

/**
 * Gives the hooks what they do with wards `wardWith` runs ({@link WARD_WITH_ENGINE}), once: as a maker of them is made
 * ({@link wardOf}), before it makes any. With it, the members those wards share ({@link SHARED}), and their `show` state as a list
 * would read a row's: a client's kept of it, a server's in `SHOWN`.
 */
const wardWithWards = (): void => {
  if (Predicate.isNotUndefined(wardWithEngine)) return
  wardWithEngine = WARD_WITH_ENGINE
  wardWithRows = (ward) => keptElse(ward, (kept) => kept.show, () => SHOWN.get(ward))
  sharedBefore = { when: sharedMember("when"), next: sharedMember("next"), each: sharedMember("each"), on: sharedMember("on") }
  // The one prototype every client ward shares has the hooks' members added to it, once. Nothing a ward made before it
  // reads differently: the members here are the hooks' own, and the three that take a base member's place answer as it
  // did for a ward the hooks keep nothing of.
  shareMembers(SHARED)
}

/**
 * The engine that runs `ward`, as it's given: core's for one core's ward runs, else `wardWith`'s, which answers none for a
 * ward the hooks keep nothing of. None where it isn't given: no maker of that engine's wards is made.
 */
const engineOf = (ward: object): Engine | undefined => {
  if (isCoreHookWard(ward)) return coreEngine
  return wardWithEngine
}

/**
 * What a ward made under a presence hears of its child's leave ({@link watchedUnder}), kept past its
 * owner's end: its exits, on waiters that end then no more, and the presence's hold on the leave under way.
 */
export interface Watched {
  /** Its exits, as its `next`, `each` and `when` hear them: ended once it has gone, not with its owner. */
  readonly waiters: Waiters<PresenceEvents>
  /** The presence's hold on the leave under way, from the leave to its end: none before or after. */
  late: (() => () => void) | undefined
}

const WATCHED_GONE = "The ward went before its next exit."

/** Whether a presence of the hooks' has taken `kept`'s ward (`createPresence`), which then says when it leaves. */
const takenNow = (kept: Kept): boolean => Predicate.isNotUndefined(kept.take) && kept.take.taken

/**
 * A ward made under a presence (`<Presence>`, `<AnimatePresence>`) with no leave of its own hears its
 * child's leave from that presence, by a watch of its own, as the deleted `usePresence` did (the code review of the
 * gap grill's work). Its owner has ended by then, with the child's: what still runs, an event handler, a
 * timer, the code after an `await`, reads it leaving, `exiting()` and not `shown()`, and its `next`,
 * `each` and `when` of its exits hear them on waiters its owner's end doesn't end. Its `hold()` holds the
 * leave under way. In a browser alone, and only under a presence.
 */
const watchedUnder = (made: HookWard, ward: Ward, state: ShowState): void => {
  const presence = presenceOn(ward)
  if (Predicate.isUndefined(presence)) return
  const register = presence.watch
  if (Predicate.isUndefined(register)) return
  const [present, setPresent] = createSignal(true)
  const [ended, setEnded] = createSignal(false)
  const watched: Watched = { waiters: new Waiters<PresenceEvents>(WATCHED_GONE), late: undefined }
  state.shown = present
  // eslint-disable-next-line solid/reactivity -- an accessor, read where the ward's `mounted` is, which tracks it
  state.mounted = () => !ended()
  const kept = keptOf(made)
  kept.watched = watched
  const end = (): void => {
    watched.late = undefined
    watched.waiters.dispose()
  }
  // A presence of the hooks' that took it since says when it leaves, and when it's gone: what the boundary
  // sees of it then is one of that presence's values' elements going, not the ward.
  register({
    subject: () => elementOf(ward),
    holds: false,
    leave: (_custom, _release, hold) => {
      if (takenNow(kept)) return
      watched.late = hold
      setPresent(false)
      watched.waiters.tell("exitStart", constUndefined)
    },
    gone: () => {
      if (takenNow(kept)) return
      end()
    },
    interrupted: () => {
      if (takenNow(kept)) return
      setEnded(true)
      end()
    },
    ended: () => {
      if (takenNow(kept)) return
      setEnded(true)
      watched.waiters.tell("exitComplete", constUndefined)
      end()
    },
  })
  // Taken, it's that presence's until its component ends, and what waits on its watch ends with it.
  onCleanup(() => {
    if (takenNow(kept)) end()
  })
}

/** Whether `leader` has a follower with an `exit` of its own, which it takes as it leaves (Q12). */
const followerWithExit = (leader: object): boolean => {
  const all = FOLLOWERS.get(leader)
  if (Predicate.isUndefined(all)) return false
  return Iter.some(all, (follower) => follower.exits)
}

/**
 * Whether `self`, a leaving row or presence value, has a ward inside `el` it would take to leave by
 * that ward's own exit ({@link sweepInside}, read and not taken): one a presence may take, with an
 * `animate` or an `exit`, not taken yet, made under an owner, and following nothing. One with only an
 * `animate` is taken and then lets it go, a microtask on.
 */
const leavesInside = (el: Element, self: Ward): boolean =>
  Iter.some(el.children, (child) => {
    const found = wardOn(child)
    if (Predicate.isNotUndefined(found) && found !== self) {
      const engine = engineOf(found)
      if (Predicate.isNotUndefined(engine)) {
        const said = engine.leaves(found)
        if (Predicate.isNotUndefined(said)) return said
      }
    }
    return leavesInside(child, self)
  })

/** Whether {@link takenInside} would take `found`: what {@link takenLate} asks, before taking it. */
const takesInside = (found: Ward, kept: Kept): boolean => {
  if (FOLLOWING.has(found)) return false
  const take = kept.take
  if (Predicate.isUndefined(take) || take.taken || Predicate.isUndefined(take.runes)) return false
  return Predicate.isNotNull(kept.owner)
}

/** What `ward` waits for as it leaves with no exit of its own ({@link ShowState.waits}): its followers with an exit, and what's inside a row or a presence value. */
const waitsAsItLeaves = (ward: Ward, state: ShowState): boolean => {
  if (followerWithExit(ward)) return true
  if (!state.sweeps) return false
  const el = elementOf(ward)
  if (Predicate.isUndefined(el)) return false
  return leavesInside(el, ward)
}

/**
 * Whether `ward` stays to leave ({@link ShowState.leaves}), asked untracked: a list's, of a row whose
 * item has left, so one with nowhere to leave to and nothing to wait for is left out in that same
 * change, where its own effect dropping it tore the list. Yes for a ward the hooks keep no state of
 * (a Stage's), which the list watches for itself.
 */
export const leavesNow = (ward: object): boolean => {
  const state = showOf(ward)
  if (Predicate.isUndefined(state)) return true
  return untrack(state.leaves)
}

/**
 * `ward` with what a presence takes it by ({@link Takeable}). Kept of a client's ward (`kept.ts`); its
 * own property on one with no state to keep it by, not enumerable, so a spread never sees it.
 */
const takeable = (made: HookWard, ward: Ward, state: ShowState, runes: (() => Joined) | undefined, refs: MountedRefs | undefined): HookWard => {
  const take: Takeable = { ward, state, runes, refs, taken: false }
  if (!keepsState(made)) return made
  const kept = keptOf(made)
  kept.take = take
  // Where a leaving row takes it later (Q20), its wiring made under the owner it was made under.
  if (Predicate.isNull(kept.owner)) kept.owner = getOwner()
  return made
}

/** A ward with nowhere to leave to, taken: on the page while its presence says so, and gone at once. */
const takenAtOnce = (state: ShowState) => (): Taken => {
  state.leaves = NEVER
  return {
    // Nothing of its own reads its presence's word, so it's given at once, with nothing written. What
    // read the ward before this presence had it is told at the settle (`hearing`).
    drive: (shown) => {
      state.shown = shown
      state.mounted = shown
      tell(state)
    },
    state,
    fresh: constVoid,
  }
}

/** What `ward` hands the wards that follow it, where it leads any: whether they've all landed is read of it. */
const providedBy = (ward: Ward): ReturnType<NonNullable<ReturnType<typeof shareOf>>["provided"]> => {
  const share = shareOf(ward)
  if (Predicate.isUndefined(share)) return undefined
  return share.provided()
}

/**
 * `show`'s other half, once its ward is made: its followers' landings and its own, and its place in
 * the layout. Made where its `show` is wired: as the ward is made, or as a presence takes it. Its
 * exits are told from here too where `exits` is given ({@link exitsOf}): a ward with a `show` of its
 * own. A presence's ward has them told once that presence's word and value are its state's
 * ({@link tellingExits}).
 */
const wiredFor = (ward: Ward, state: ShowState, runes: Joined, exits: ((now: Seen) => void) | undefined): void => {
  const provided = providedBy(ward)
  if (Predicate.isNotUndefined(provided)) {
    state.followersLanded = provided.allChildrenSettled
    // In a browser alone: nothing lands on a server.
    if (!isServer) {
      const runtime = useWardicRuntime()
      state.counted = (count) => {
        // Called detached, as core calls it: the web's is `requestAnimationFrame` itself.
        const { requestFrame } = runtime.runSync(RefreshFrameSource.RefreshFrameSource)
        // Two frames on. A follower says it's moving as its spine is stepped, the frame after it's
        // told to leave, and this frame's own callback may come before that step: one frame on, a
        // view closed from rest read its followers as landed and went before any had moved.
        requestFrame(() => requestFrame(count))
      }
    }
  }
  // Each landing, told by its lifecycle to the one listener the hooks have there: not an effect over
  // `ward.when("settled")`, a memo that pends until the first, with an error of Solid's made for
  // each; and not a listener for `settled`, which had the ward make its waits and read every
  // landing for a wiring that reads none. Read at each landing: a presence that takes the ward adds
  // what it's told to. A server's ward has no lifecycle, and nothing lands there.
  const sensed = sensedOf(ward)
  if (Predicate.isNotUndefined(sensed)) hearingLandings(sensed.lifecycle, state)
  popping(ward, runes, state, exits)
}

/** `show`'s wiring as a presence's ward reads it: its `animate`, `exit` and `custom`, and whether an element enters afresh. Not its `style`: a presence takes its element off the page itself. */
const takenWiring = (built: Shown | undefined, kept: Kept): Shown | undefined => {
  if (Predicate.isUndefined(built)) return undefined
  return { animate: built.animate, exit: built.exit, custom: built.custom, reenters: () => kept.fresh }
}

/**
 * How a presence takes a ward that has an `animate` to leave by and no `show` of its own
 * (`createPresence(ward, value)`): `show`'s wiring over its `runes`, made as the presence takes it
 * and where the presence is, its `show` the presence's word.
 *
 * Nothing is set up for this as a ward is made, so a ward no presence takes carries none of it.
 * Every animated ward used to: its `animate` read through a wrapper that followed a signal of its
 * own, in case. The keys the wiring reads are fixed over the ward's config now (`fixLater`), and
 * its target is worked out again once the page has settled (`targetAgain`): it read its `animate`
 * as the ward was made, before any presence was, and follows nothing that says one has it.
 */
const takenLater =
  (ward: Ward, state: ShowState, runes: () => Joined) =>
  (): Taken => {
    // Its presence's word, given in `drive`: on the page until then. Not reactive itself, so what
    // read it before it was given is told at the settle (`hearing`).
    let by: Accessor<boolean> | undefined
    const present = (): boolean => {
      hearing(state)
      if (Predicate.isUndefined(by)) return true
      return by()
    }
    const made = runes()
    const driven: Joined = { ...made, show: present }
    // What's inside its element leaves with it (Q20): a presence's value stays on the page as it leaves.
    state.sweeps = true
    const built = showing(state)(driven)
    // A ward taken late, by a leaving row or value or by its leader, tells its own exits (#1099).
    const exits = Bool.match(takingLate, { onTrue: () => tellingLateExits(ward, state), onFalse: constUndefined })
    wiredFor(ward, state, driven, exits)
    // A server's ward animates nothing and stays as it was made: it has no state to fix more over.
    if (keepsState(ward)) {
      fixLater(ward, wiredOf(takenWiring(built, keptOf(ward)), made.unentered, made.value, made.has))
      // Taken late by a leaving row or value (`takenInside`), nothing is settling: it's aimed again by
      // whoever took it, outside any owner, since `refresh` is refused in one.
      if (!takingLate) onSettledClientOnly(() => targetAgain(ward))
    }
    return {
      // Its presence's word. What read the ward before this presence had it is told of it at the
      // settle (`hearing`). In a browser alone: a server's ward animates nothing, and what's told at
      // a settle is client-only code's, which takes a hydration id on a server and none in a browser.
      drive: (shown) => {
        tell(state)
        if (isServer) return
        by = shown
      },
      state,
      fresh: () => {
        if (keepsState(ward)) keptOf(ward).fresh = true
      },
    }
  }

// Module state (#460, Q7): the `show` state of each ward with no state of its own to keep it by (a
// server's), held weakly by the ward, for the list that made it to read. A client's is kept of the ward (`kept.ts`).
const SHOWN = new WeakMap<object, ShowState>()

/**
 * `ward`'s `show` state, where it has one: what the list that made it reads, as its engine keeps it, given with a maker
 * of rows ({@link rawWardOf}) or of `wardWith`'s wards ({@link wardWithWards}). A ward core's ward runs is given one as
 * a list first asks.
 */
const showOf = (ward: object): ShowState | undefined => {
  const rows = coreRows
  if (Predicate.isNotUndefined(rows)) {
    if (isCoreHookWard(ward)) return rows(ward)
  }
  const other = wardWithRows
  if (Predicate.isUndefined(other)) return undefined
  return other(ward)
}

/**
 * The `show` state of `ward`, a list's row core's ward runs, made as its list first asks and kept: its leave told
 * to it as to a presence that took it, its `gone` the list's word that it has gone ({@link ShowState.left}). It
 * stays to leave, on an element, by an exit of its own or for what it waits for.
 */
// #1124's PR 4, Q4's step 4: `createWards`' rows on core's ward.
const coreRowOf = (ward: object): ShowState => {
  const known = SHOWN.get(ward)
  if (Predicate.isNotUndefined(known)) return known
  const state = showState()
  state.awaited = false
  state.sweeps = true
  state.leaves = () => {
    if (!coreAttached(ward)) return false
    if (coreExits(ward)) return true
    return untrack(() => coreWaits(ward))
  }
  state.letGo = () => coreLetGo(ward)
  state.gone = () => state.left()
  SHOWN.set(ward, state)
  coreRow(ward, state)
  return state
}

/** Keeps `state` as `ward`'s `show` state. */
const showIs = (ward: object, state: ShowState): void => {
  if (!keepsState(ward)) {
    SHOWN.set(ward, state)
    return
  }
  keptOf(ward).show = state
}

/**
 * Whether `ward`'s leave can't be turned round: the wards of the twins it handed home as it left have
 * ended ({@link ShowState.committed}). A list reads it of a row whose item has come back: that row
 * goes on leaving, and the item has a row of its own, on a new element. False for any other ward.
 */
export const leaveCommitted = (ward: object): boolean => {
  const state = showOf(ward)
  if (Predicate.isUndefined(state)) return false
  return state.committed
}

/**
 * `ward` leaves by its own exit alone from here on ({@link ShowState.letGo}): a list tells it of a row
 * whose item has come back to a row of its own. Nothing for any other ward.
 */
export const letGo = (ward: object): void => {
  const state = showOf(ward)
  if (Predicate.isUndefined(state)) return
  state.letGo()
}

/**
 * How a list's row reaches the layout around it: its mount told to the projection when it comes after
 * the list's first rows (`later`, {@link ShowState.mountMoves}), and nothing told at all where its list
 * says `affectsLayout: false` ({@link ShowState.affectsLayout}). Nothing for a ward with no `show`.
 */
export const rowInLayout = (ward: object, later: boolean, affects: boolean, inert: boolean): void => {
  const state = showOf(ward)
  if (Predicate.isUndefined(state)) return
  state.mountMoves = later
  state.affectsLayout = affects
  // #1109: inert while it leaves, where its list says so ({@link ShowState.inert}).
  state.inert = inert
}

/**
 * Has `then` called once `ward` has gone ({@link ShowState.left}): a list's, for its row, which is
 * dropped then and its ward ended where `ends` says so as it goes ({@link ShowState.ends}). False
 * for a ward that tells no such thing, which the list watches for itself: a Stage's.
 */
export const whenLeft = (ward: object, then: () => void, ends: () => boolean): boolean => {
  const state = showOf(ward)
  if (Predicate.isUndefined(state)) return false
  state.left = then
  state.ends = ends
  // What's inside its element leaves with it (Q20): a list keeps a leaving row on the page.
  state.sweeps = true
  return true
}

/**
 * `configs` as one ward's config, its wired keys read through `wired`: runes written plain are read
 * through as they are (`joinedOver`), one of them the config itself and the rest fixed over it. A
 * rune that follows, times its followers or carries timing in its variants is joined, key by key.
 */
const joinedOf = (begun: Begun, runes: ReadonlyArray<AnyRune>, configs: ReadonlyArray<RuneConfig>, wired: (all: Joined) => Shown | undefined): Joined =>
  madeBy(throughOf(begun, runes, Arr.some(runes, isFunctionRune)), configs, wired)

/** A ward's runes as its one config: read through as they're written where they were found to be (`through`), else joined key by key. */
const madeBy = (through: ReadThrough | undefined, configs: ReadonlyArray<RuneConfig>, wired: (all: Joined) => Shown | undefined): Joined => {
  if (Predicate.isUndefined(through)) return joined(configs, wired)
  return joinedOver(through, wired)
}

/**
 * `runes` read through as they're written, where they can be (`readThroughOf`). Not with a function
 * rune among them, whose config is made as it's called: a ward of those is read through once they've
 * been called, from the configs they gave (probe: behaviour-runes). Nor for a binding that makes the ward itself:
 * it adds to the config it's given (a Reorder row's `value`), so that's a config of its own, and not
 * the rune.
 */
const throughOf = (begun: Begun, runes: ReadonlyArray<AnyRune>, anyFunction: boolean): ReadThrough | undefined => {
  if (anyFunction) return undefined
  if (Predicate.isNotUndefined(begun.make)) return undefined
  return readThroughOf(runes as ReadonlyArray<RuneConfig>)
}

/**
 * A landing that failed, reported as the binding reports any failure. An effect over
 * `ward.when("settled")` had Solid log it; heard from the lifecycle, it's the listener's to report.
 * Its runtime is found then, under the `owner` the ward was wired under: nothing is read for it for
 * a ward whose landings never fail.
 */
const landingFailed =
  (owner: Owner | null) =>
  (error: unknown): void => {
    // Uncoded: a leg that failed is Wardic's own failure; an app's function that made it fail is coded where it ran.
    // On the provider's runtime, so the app's logger and reporters hear it; a scene's ward needs no
    // provider, and with none, Effect's default runtime's (#1163, as a Stage's gesture handler's, #979).
    failedOn(runWithOwner(owner, useProvidedRuntime), "wardic.createWard: a landing failed", Cause.die(error))
  }

/**
 * Each landing of the ward whose `lifecycle` it is, told to `state` in the landing's own flush, until
 * the owner is cleaned up: the one listener the hooks have there ({@link Lifecycle.landingsHeardBy}).
 * A page's ward and a scene's hear them alike.
 */
// #1163 (Q3): the scene's ward heard them through an effect over `when("settled")`, which on Solid 2.0.4
// and later is told a microtask on: a ward hidden in between took its enter's landing for its exit's.
export const hearingLandings = (lifecycle: Lifecycle, state: ShowState): void => {
  onCleanup(lifecycle.landingsHeardBy({ next: () => state.landed(), error: landingFailed(getOwner()) }))
}

/** `internal` with a rune's `wired` keys fixed over its config (`joinedOver`), over what its kind fixes already. */
const wiredOver = (internal: WardInternals, wired: Joined["wired"]): WardInternals => {
  if (Predicate.isUndefined(wired)) return internal
  const fixed = internal.fixed
  // Its kind fixes nothing, most do: what's wired is what's fixed, as it is. Nothing writes to either.
  if (Predicate.isUndefined(fixed)) return { ...internal, fixed: wired as WardInternals["fixed"] }
  return { ...internal, fixed: { ...fixed, ...wired } as WardInternals["fixed"] }
}

/** The key a ward's exit is told through: with none in its runes, it leaves at once, and nothing is wired. */
const animates = (configs: ReadonlyArray<RuneConfig>): boolean => Arr.some(configs, (config) => "animate" in config)

/**
 * One plain rune's keys, for its ward's Features to be found by. As they read, an accessor's as its
 * result, for a ward a presence may take by its `animate`: such a ward was joined in case one did,
 * and its Features found that way, so a colour only `colors` reads was found in an `animate` that's
 * an accessor (HY6). Any other is read as it's written, as it was.
 */
const featureKeysOf =
  (only: RuneConfig, open: boolean) =>
  (): ReadByKey => {
    if (open && animates([only])) return asReadOf(only)
    return only as ReadByKey
  }

/** Whether a ward's runes give it an `exit` to leave to. */
const exits = (configs: ReadonlyArray<RuneConfig>): boolean => Arr.some(configs, (config) => "exit" in config)

/** Whether an `exit` is one to leave to: given, and not `false`, which is no exit as `show`'s wiring reads it, though the key's type doesn't name it. */
const isAnExit: Predicate.Predicate<unknown> = /*#__PURE__*/ Predicate.and(Predicate.isNotUndefined, (exit: unknown) => exit !== false)

/** Whether a rune written as a config gives an `exit` of its own: a follower's that its leader runs (Q12). */
const ownExit = (rune: AnyRune): boolean => {
  if (isFunctionRune(rune)) return false
  return isAnExit((rune as RuneConfig).exit)
}

/**
 * The runes a presence takes a ward by (`takenLater`), given when it does: none for a ward with
 * neither an `animate` to leave from nor an `exit` to leave to, which leaves at once. One with an
 * `exit` alone leaves by it (Q16): it was dropped at once, its exit never run.
 */
const takingOf = (configs: ReadonlyArray<RuneConfig>, joinedNow: () => Joined): (() => Joined) | undefined => {
  if (!animates(configs) && !exits(configs)) return undefined
  return joinedNow
}

// Module state (#460, Q7): in development, each ward whose runes name no state as they're written (the
// follow grill's Q2), held weakly: what a ward that follows one is warned of. A ward is its own request's.
const NAMING_NOTHING = new WeakSet<object>()

// Module state (#460, Q7): in development, each leader a follower has been warned of already, held weakly:
// once a leader, however many follow it (Q6). A ward is its own request's.
const WARNED_OF = new WeakSet<object>()

/** Development's word for a ward that follows one naming no state (Q2): it's made, and follows nothing. */
const FOLLOWS_NOTHING =
  "createWard({ follow }): the ward it follows names no states, so there's nothing to follow; give it `variants`, or name its states in `animate`."

/** In development, the word for a ward following `leader` where `leader` names no state: once for that leader (Q2, Q6). */
const warnIfFollowingNothing = (leader: object | undefined): void => {
  if (Predicate.isUndefined(leader)) return
  if (!NAMING_NOTHING.has(leader)) return
  if (WARNED_OF.has(leader)) return
  WARNED_OF.add(leader)
  report("WARDIC_FOLLOW_LEADER_UNNAMED", FOLLOWS_NOTHING)
}

/**
 * `make`, warning in development when a ward with variants of its own follows one that names no state,
 * once for that leader (the follow grill's Q2, Q6 and Q12), on a server too. A leader is judged by its runes
 * as they're written: one that names its states through a function, a getter or a function rune may name
 * them, and is never warned of; a follower with no variants follows only to leave with it, and isn't. In a
 * production build, `make` as it is.
 */
const warnsFollowingNothing = (make: WardMaker): WardMaker => {
  if (!DEV) return make
  return ((...written: ReadonlyArray<AnyRune>) => {
    // Read as the ward reads them, a rune core joined as its parts (#1124).
    const parts = partsGiven(written)
    // A follower with variants of its own, none of which can be chosen (Q12): one with none follows only to leave with it.
    if (hasOwnVariants(parts)) warnIfFollowingNothing(knownBeforeFunctionRunes(parts, "follow"))
    const ward = (make as (...runes: ReadonlyArray<AnyRune>) => HookWard)(...written)
    if (namesNothing(parts)) NAMING_NOTHING.add(ward)
    return ward
  }) as WardMaker
}

/** `internal`, its ward in `group` where a rune gives it one: as it is where none does. */
const groupedIn = (internal: WardInternals, group: WardInternals["layoutGroup"]): WardInternals => {
  if (Predicate.isUndefined(group)) return internal
  return { ...internal, layoutGroup: group }
}

/** Told each element a ward core's ward runs is handed: what a leaving row finds inside its own, as {@link HOOK_TOLD}'s. */
const handedOnCore = (element: HTMLElement, ward: object): void => {
  WARD_ON.set(element, ward as Ward)
  if (DEV) HANDED.add(ward)
}

/** Told, in development, that an element's props read the `style` of a ward core's ward runs. */
const styledOnCore = (ward: object): void => void STYLE_READ.add(ward)

/**
 * In development, a ward core's ward runs that starts to leave by an `exit` of its own written in another form
 * than its `animate`, a values map under a name or the other way round: `WARDIC_EXIT_FORM_MIXED`, once a leave,
 * as a `show` ward's. None in a production build.
 */
const mixedExitCheck = (exit: unknown, animate: unknown): void => {
  if (!DEV) return
  if (Predicate.isUndefined(exit) || exit === false) return
  if (Predicate.isUndefined(animate)) return
  if (Option.isSome(VariantTarget.exitOver(exit as VariantTarget.Leave, animate as VariantTarget.Shown))) return
  report("WARDIC_EXIT_FORM_MIXED", EXIT_FORM_MIXED)
}

/**
 * The `layoutId` twins inside `el`, the element a ward core's ward runs leaves from, handed to their other twins
 * as it starts to leave: each twin's ward ended, its element kept, as an element's is under a `<Presence>`, and
 * the projection bringing them home as leaving Followers of their Leads, as `poppedOf`'s `handBack` does. `hold`
 * keeps its leave on until every handover has ended, and while a twin that comes later takes what it still holds.
 * Where the page has built no layout yet, its twins' wards are ended all the same and nothing is handed, so none
 * of them starts a flight as the layout lands. Nothing handed for a leave it's shown again from before it's asked.
 */
// #1124's PR 4: `poppedOf`'s, for core's wards, whose leave `Ward.hold` holds; it goes with `poppedOf`.
const handedBack = (system: ReturnType<ReturnType<typeof useBuiltProjection>>, el: HTMLElement, shown: Accessor<boolean>, hold: () => () => void): Leaving => {
  // Ended whether or not the layout is built, as an element's is under a `<Presence>` (#1145): a twin left on
  // joined a node as the layout landed, and its card flew out to it and back as the leave went.
  // A twin ended ends those inside it with its root, each leaving the set: they're passed by, ended already.
  const inside = within(el)
  Iter.forEach(TWINS, (twin) => {
    if (inside(twin)) twin.end()
  })
  if (Predicate.isUndefined(system)) return HANDED_NOTHING
  let live = true
  let drop: (() => void) | undefined
  let kept: (() => void) | undefined
  // Held until it's asked: a twin that may come later in this update is asked about at the task's end (#482).
  const asking = hold()
  // Its leave still under way: not let go of, and not shown again.
  const stillLeaving = (): boolean => {
    if (!live) return false
    return !untrack(shown)
  }
  const handOver = (): void => {
    let done = false
    let release: (() => void) | undefined
    const handed = system.handBackWithin(
      el,
      () => {
        done = true
        UndefinedOr.map(release, (free) => free())
      },
      true,
    )
    if (Bool.and(Option.isSome(handed), !done)) {
      release = hold()
      drop = Option.getOrUndefined(handed)
    }
    // What it still holds with no other to take it stays a later twin's to take while it's on the page
    // (ADR-0010 *Amendment (#402)*), and one that does holds it for that handover.
    kept = system.keepLeaving(el, () => {
      if (!live) return constVoid
      return hold()
    })
  }
  const ask = (): void => {
    if (stillLeaving()) handOver()
    asking()
  }
  Bool.match(system.awaitsTwin(el), { onTrue: () => queueMicrotask(ask), onFalse: ask })
  return {
    forget: () => {
      live = false
      const end = kept
      kept = undefined
      if (Predicate.isNotUndefined(end)) end()
    },
    drop: () => {
      const end = drop
      drop = undefined
      if (Predicate.isNotUndefined(end)) end()
    },
    // A twin that comes later isn't its to wait for: its holds are let go of by its ward.
    letGo: () => {
      live = false
      const end = kept
      kept = undefined
      if (Predicate.isNotUndefined(end)) end()
    },
  }
}

/**
 * What leaves with a ward core's ward runs as it starts to leave, from `el`: its followers with an exit of their
 * own ({@link followersLeaveWith}) and the twins inside it ({@link handedBack}), the page's layout read from
 * `projection`.
 */
const leavingOnCore =
  (projection: ReturnType<typeof useBuiltProjection>) =>
  (leader: object, shown: Accessor<boolean>, hold: () => () => void, el: HTMLElement | undefined, by: TakenState | undefined): Leaving => {
    followersLeaveWith(leader, shown, hold)
    if (Predicate.isUndefined(el)) return HANDED_NOTHING
    // With twins of its own ended, there's no turning round: a presence has its value come back afresh.
    if (Predicate.isNotUndefined(by)) {
      if (Iter.some(TWINS, within(el))) by.committed = true
    }
    // The projection reads each twin's options as it hands it over, once, as at a mount: untracked, so said.
    const handed = untrack(() => handedBack(projection(), el, shown, hold))
    if (Predicate.isUndefined(by)) return handed
    return presenceLeaving(projection, leader, el, shown, hold, by, handed)
  }

// Module state (#460, Q7): what each ward core's ward runs that a presence took swept inside the element it
// last left from, held weakly by the ward: a leave turned round and begun again holds by what it took already. Not a
// field of the ward's own record (the review of #1124's PR 4, Q72): every ward would keep one, where only a ward that
// has swept as it left has an entry here, gone with it.
const SWEPT = new WeakMap<object, { readonly el: HTMLElement; readonly took: Array<ShowState> }>()

/** What `leader` took inside `el`: kept from a leave there before, else none yet. */
const sweptFrom = (leader: object, el: HTMLElement): Array<ShowState> => {
  const known = SWEPT.get(leader)
  if (Predicate.isNotUndefined(known)) {
    if (known.el === el) return known.took
  }
  const took: Array<ShowState> = []
  SWEPT.set(leader, { el, took })
  return took
}

/**
 * What else leaves with a ward core's ward runs that a presence took (`createPresence`, a leaving row or value),
 * from `el` (`poppedOf`'s, for core's wards): it's inert while it leaves where its presence says so, the layout
 * projection told as it goes and comes back where its presence lets it, and the wards inside its element taken
 * to leave by their own exits (Q20), each holding it until it has landed. Taken a microtask on, out of the effect
 * phase its leave starts in, where Solid makes nothing; held until then.
 */
// #1124's PR 4, step 2: `poppedOf`'s inert (#1109), `told` (the gap grill's Q14) and `leaveWithIt`; it goes with them.
const presenceLeaving = (
  projection: ReturnType<typeof useBuiltProjection>,
  leader: object,
  el: HTMLElement,
  shown: Accessor<boolean>,
  hold: () => () => void,
  by: TakenState,
  handed: Leaving,
): Leaving => {
  let live = true
  let ended = false
  const told = (): void => {
    if (!by.affectsLayout) return
    UndefinedOr.map(projection(), notified)
  }
  const inertWas = el.hasAttribute("inert")
  if (by.inert) el.toggleAttribute("inert", true)
  told()
  if (by.sweeps) {
    const holding = hold()
    queueMicrotask(() => {
      if (!untrack(shown)) {
        const took = sweptFrom(leader, el)
        sweepInside(el, leader as Ward, shown, took)
        Arr.forEach(took, (inner) => {
          if (!untrack(inner.leaves)) return
          inner.gone = hold()
        })
      }
      holding()
    })
  }
  return {
    // Shown again, gone, or ended: an element it made inert is as it was, and the projection is told, but as its ward ends.
    forget: () => {
      handed.forget()
      if (!live) return
      live = false
      by.committed = false
      if (by.inert) el.toggleAttribute("inert", inertWas)
      if (!ended) told()
    },
    drop: () => {
      ended = true
      handed.drop()
    },
    letGo: () => handed.letGo(),
  }
}

// Module state (#460, Q7): the followers each leader core's ward runs has taken, each once, held weakly by the leader.
// Not a field of the leader's own record (the review of #1124's PR 4, Q72): every ward would keep one, where only a
// leader whose followers have left with it has an entry here, gone with it.
const TOOK = new WeakMap<object, WeakMap<Ward, ShowState>>()

/**
 * `leader`'s followers with an `exit` of their own, taken as it starts to leave (Q12), as a `show` ward's are:
 * its leave held from now, and each one it takes holding it until its own exit has landed. Taken a microtask
 * on, out of the effect phase its leave starts in, where Solid makes nothing.
 */
// #1124's PR 4: a leader core's ward runs, its followers `wardWith`'s or core's (step 6).
const followersLeaveWith = (leader: object, shown: Accessor<boolean>, hold: () => () => void): void => {
  const all = FOLLOWERS.get(leader)
  if (Predicate.isUndefined(all)) return
  if (!Iter.some(all, (follower) => follower.exits)) return
  const holding = hold()
  queueMicrotask(() => {
    if (!untrack(shown)) {
      let took = TOOK.get(leader)
      if (Predicate.isUndefined(took)) {
        took = new WeakMap()
        TOOK.set(leader, took)
      }
      const into: Array<ShowState> = []
      followersLeaving(leader as Ward, shown, took, into)
      Arr.forEach(into, (inner) => {
        if (!untrack(inner.leaves)) return
        inner.gone = hold()
      })
    }
    holding()
  })
}

/** Whether a rune gives the ward its own `show`. */
const givesShow = (rune: AnyRune): boolean => Predicate.isNotUndefined((rune as RuneConfig).show)

/** The last of `configs` to give `key`, read untracked, as the ward's made: none where none gives it. */
const lastGiven = <K extends "tag" | "subject" | "pop">(configs: ReadonlyArray<RuneConfig>, key: K): RuneConfig[K] | undefined =>
  untrack(() => Option.getOrUndefined(Option.map(Arr.findLast(configs, (config) => Predicate.isNotUndefined(config[key])), (config) => config[key])))

/** The tag its Subject's attribute keys render by: a given SVG element's own, else the one its runes name. */
const tagOn = (onto: WardElement | undefined, configs: ReadonlyArray<RuneConfig>): string | undefined => {
  if (Predicate.isNotUndefined(onto)) {
    if (onto instanceof SVGElement) return onto.localName
  }
  return lastGiven(configs, "tag")
}

/** The `drag` the last of `configs` to give one gives, read where it's read: a getter's followed. */
const lastDragOf =
  (configs: ReadonlyArray<RuneConfig>) =>
  (): unknown =>
    Option.getOrUndefined(Option.map(Arr.findLast(configs, (config) => Predicate.hasProperty(config, "drag")), (config) => (config as { readonly drag?: unknown }).drag))

/**
 * What a ward core's ward runs that drags is given of its grips (Q14, Q15), from `site`: its samples, its
 * layout node and its input heard, a press starting its drag from a grip alone while one's in use, its
 * `touch-action` none then, and its axis read at each gesture's start where a rune gives it as an accessor.
 */
const coreDragOf = (site: ReturnType<typeof makeSite>, axisAt: Accessor<unknown> | undefined, runtime: ReturnType<typeof useWardicRuntime>): CoreDrag => {
  const internal = siteInternalsOf(site)
  return {
    given: {
      onDragSample: internal.onDragSample,
      onLayoutHandle: internal.onLayoutHandle,
      onInput: UndefinedOr.map(internal.onInput, (heard): CoreDrag["given"]["onInput"] => (element, input, watch, fork) => heard(element, input, watch, fork, runtime)),
      dragListen: internal.dragListen,
      dragAxis: UndefinedOr.map(axisAt, dragAxisAt),
      // Its drag keeps what its controls are made of once a grip of it is made (#1129, the owner's word on the review).
      controllable: () => Predicate.isNotUndefined(site.grip),
    },
    base: internal.baseStyle,
  }
}

/**
 * A ward core's ward runs (Q4's steps 1 and 3), made of `runes`: each function rune an empty slot in its place,
 * called with the ward as soon as it's made and filling its slot (`finish`), with `ward.drag` its own. Then,
 * of its runes filled: given its Subject, the one element that is, found as it's made and routed by its own tag
 * (Q23); its runes' `props` carried on it, its spread and its `with` (`props.ts`), and set on a given Subject by
 * the hooks themselves; in the layout group a rune gives it, where one does (`group`); and, where it drags, with
 * grips (Q14), its site kept for `createGrip(ward)`.
 */
const onCore = (begin: () => Begun, runes: ReadonlyArray<AnyRune>, group: CoreWardOptions["group"]): HookWard => {
  const runtime = useWardicRuntime()
  // Each function rune's slot, in its place: filled with its config once the ward is made.
  const parts = Arr.map(runes, (rune): object => Bool.match(isFunctionRune(rune), { onTrue: () => ({}), onFalse: () => rune }))
  // Its runes as configs, a function rune's once it has run; where it's given one, its Subject; and its grips' site.
  let configs = runes as ReadonlyArray<RuneConfig>
  let onto: WardElement | undefined
  let site: ReturnType<typeof makeSite> | undefined
  const finish: CoreWardOptions["finish"] = (ward, fill) => {
    // What its function runes heard of its drag, a behaviour's (probe: behaviour-runes): its keys make it a tab
    // stop, by a rune after its own that reads theirs, so an app's own `tabindex` wins and its ids come first.
    const behaviour = functionRunesOn(ward, runes, parts, fill, (filled) => {
      configs = filled
    })
    if (Predicate.isNotUndefined(behaviour)) {
      // A site a function rune read: its work given as that rune was made (`drag.ts`'s `siteWorks`, Q50).
      const work = UndefinedOr.getOrThrow(siteWork())
      const keys = work.keysRune(behaviour, configs)
      if (Predicate.isNotUndefined(keys)) configs = [...configs, keys]
      // At its first settle (Q19), so a listener its runes add later is counted too. In a browser alone: a
      // server's settled effect takes a hydration id the client's doesn't (KH9).
      if (DEV && !isServer) {
        const given = configs
        onSettledClientOnly(() => work.undragged(behaviour, Arr.some(given, (config) => "drag" in config)))
      }
    }
    // Given its Subject, in a browser alone: a server's markup is whoever rendered it.
    if (!isServer) onto = UndefinedOr.map(lastGiven(configs, "subject"), subjectElementOf)
    // Its `drag` given as an accessor, read at each gesture's start (Q6), and its grips' site where it drags.
    const axisAt = dragAccessorOf(configs)
    const dragRead = UndefinedOr.match(axisAt, { onUndefined: () => lastDragOf(configs), onDefined: identity })
    site = behaviour
    if (drags(axisAt, dragRead)) {
      if (Predicate.isUndefined(site)) site = makeSite()
      withGrips(site, dragAxisOf(dragRead))
    }
    return {
      tag: tagOn(onto, configs),
      drag: UndefinedOr.map(site, (made) => coreDragOf(made, axisAt, runtime)),
      takeable: Bool.not(Arr.some(configs, givesShow)),
    }
  }
  const projection = useBuiltProjection()
  const options: CoreWardOptions = {
    features: ownFeaturesOf(begin),
    loads: begin().loads,
    handed: handedOnCore,
    styled: styledOnCore,
    leaving: leavingOnCore(projection),
    moved: () => void UndefinedOr.map(projection(), notified),
    exitChecked: mixedExitCheck,
    group,
    // With no `show` of its own as its runes are written, a presence may take it.
    takeable: Bool.not(Arr.some(runes, givesShow)),
    finish,
  }
  // A `layoutId` twin's under a root of its own, so a leaving ward that holds it can end it, its element kept.
  // On a server, its look alone (step 5).
  const written = configs
  const ward = wardFor(written, () => {
    if (isServer) return coreServerWardOf(parts, options) as Ward
    return coreWardOf(parts, options) as Ward
  })
  // One whose `layoutId` a function rune gives is a twin once its runes have filled: its own owner is what a
  // leaving ward that holds it ends, its element kept, as a written one's root is.
  if (!hasLayoutId(written)) {
    if (hasLayoutId(configs)) twinFor(ward, () => coreEnd(ward))
  }
  // Its site kept by the ward it hands back, for `createGrip(ward)` (probe: behaviour-runes).
  if (Predicate.isNotUndefined(site)) siteKeptFor(ward, site)
  // The edges it pops by, where it pops: what a list measures its row by as the row starts to leave.
  UndefinedOr.map(popAnchorsOf(lastGiven(configs, "pop")), (anchors) => void POPS.set(ward, anchors))
  const given = propKeysOf(runePropsOf(configs))
  const propKeys = addedTo(ward, given)
  withCarrying(carrying(ward, propKeys), propKeys)
  if (Predicate.isNotUndefined(onto)) putOn(ward, onto, propKeys)
  // One a presence may take that follows a ward leaves with it, and isn't one a leaving row takes as well
  // (Q20); one with an `exit` of its own is taken by its leader as it leaves, to run it (Q12). One with a `show`
  // of its own, its function runes' among them, comes and goes by it, and keeps what's inside it.
  if (coreTakeable(ward)) followingOnCore(ward, runes)
  return checked(ward) as HookWard
}

/** `ward`, one core's ward runs that a presence may take, noted as its leader's follower where a written rune of `runes` names one. */
// #1124's PR 4, step 6: `wardWith`'s `plain` notes its followers the same.
const followingOnCore = (ward: Ward, runes: ReadonlyArray<AnyRune>): void => {
  const leader = knownBeforeFunctionRunes(runes, "follow")
  if (Predicate.isUndefined(leader)) return
  FOLLOWING.add(ward)
  followsOf(leader, { ward, exits: Arr.some(runes, ownExit) })
}

/**
 * Each of `runes` that's a function rune called with `ward`, through a ward of its own that gives it `ward.drag`
 * and hands every other member as `ward`'s, its config fixed as a written rune's is and filling its slot among
 * `parts`; `told` the runes as configs. The site its runes heard `ward.drag` through, where one read it.
 */
// #1124's PR 4, step 3: `wardWith`'s holder and stand-in (the ward split's Q6, Q12) are core's ward itself here.
const functionRunesOn = (
  ward: HookWard,
  runes: ReadonlyArray<AnyRune>,
  parts: ReadonlyArray<object>,
  fill: (slot: object, rune: object) => void,
  told: (configs: ReadonlyArray<RuneConfig>) => void,
): ReturnType<typeof makeSite> | undefined => {
  if (!Arr.some(runes, isFunctionRune)) return undefined
  // A function rune is made by `createRune(fn)`, which gave the site's work its ward's `drag` is (Q50).
  const work = UndefinedOr.getOrThrow(siteWork())
  const handle = work.handle(() => ward)
  told(
    Arr.map(runes, (rune, at) => {
      if (!isFunctionRune(rune)) return rune
      // Its config fixed once it's made, as a rune written as one is.
      const config = fixedRunes([functionOf(rune)(handle)])[0] as RuneConfig
      fill(parts[at] as object, config)
      return config
    }),
  )
  return work.siteIfAny(handle)
}

/** A `makeWard`'s Features, which its wards read first: none for `createWard`'s, whose ward brings its own. */
const ownFeaturesOf = (begin: () => Begun): Feature.FeatureSection | undefined => UndefinedOr.map(begin().kind.instance, (instance) => useElementFeatures({ instance }))

/**
 * `createWard(...runes)`, each ward's Features from `begin`; `open` for one a presence may take; `onCore` for
 * one core's ward may run, as it's made: not a `w.<tag>` element's (#1124's Q10 (b)). What the hooks do with
 * its engine's wards is given as it's made ({@link Engine}).
 */
const wardOf = (begin: () => Begun, open: boolean, onCore: boolean): WardMaker => {
  if (onCore) coreWards()
  if (!onCore) wardWithWards()
  return ownerChecked(warnsFollowingNothing(wardMakerOf(begin, open, onCore)))
}

/**
 * `make`, refusing in development a ward made with no owner, outside a component or a root (step 2 of the
 * skill grill's order, Q20): it fails then anyway, on Solid's own error, which names neither the call nor
 * the fix. And one handed a scene's Subject ({@link refuseStageSubject}). In a production build, `make` as it is.
 */
const ownerChecked = (make: WardMaker): WardMaker => {
  if (!DEV) return make
  return ((...runes: ReadonlyArray<AnyRune>) => {
    if (Predicate.isNull(getOwner())) throw misuse("WARDIC_WARD_WITHOUT_OWNER", WITHOUT_OWNER)
    Arr.forEach(partsGiven(runes), refuseStageSubject)
    return (make as (...given: ReadonlyArray<AnyRune>) => HookWard)(...runes)
  }) as WardMaker
}

/**
 * A scene's Subject (an object with an `is…` flag, as three.js's are) handed to the page's `createWard`,
 * as a rune or as its `subject` (the Stage round's Q21), refused in development before anything is made
 * of it, pointing at the Stage's `createWard`. In a production build, a rune is read as any is, and a
 * `subject` is `WARDIC_SUBJECT_NOT_ONE_ELEMENT`.
 */
const refuseStageSubject = (rune: unknown): void => {
  if (isSceneSubject(rune)) throw misuse("WARDIC_STAGE_SUBJECT_ON_THE_PAGE", RUNE_ON_THE_PAGE)
  if (!Predicate.hasProperty(rune, "subject")) return
  if (isSceneSubject(resolvedSubject(rune.subject))) throw misuse("WARDIC_STAGE_SUBJECT_ON_THE_PAGE", SUBJECT_ON_THE_PAGE)
}

/** A `subject` as it is now: an accessor's value, read untracked. */
const resolvedSubject = (subject: unknown): unknown => {
  if (Predicate.isFunction(subject)) return untrack(subject as () => unknown)
  return subject
}

const WITHOUT_OWNER =
  "createWard: a ward was made with no owner, outside a component or a root, where nothing would end it. Make it in the component that draws its Subject."

/** {@link wardOf}'s maker, without development's word on a ward following one that names nothing. */
const wardMakerOf =
  (begin: () => Begun, open: boolean, core: boolean): WardMaker =>
  (...written) => {
    // A server counts each grip as it's given to a ward, before its row's spread is read (#1129's Q6).
    if (isServer) gripsGiven(written)
    // Each rune fixed as the ward is made of it (`fixedRunes`): its keys are the ones it has now,
    // and a plain value in it can't change. One `createRune` made is fixed already. Plain runes from
    // here: a tag types its runes' `ref` and `props` for its caller alone.
    // A rune core joined is its parts, in its place (#1124): what reads the runes as they're written reads those.
    const writtenParts = partsGiven(written as ReadonlyArray<AnyRune>)
    const runes = fixedRunes(writtenParts)
    // The Layout group it's in, where a rune is one (the scopes round's Q44): found among its runes as
    // they're written, as fixing one copies it, and joined to the group around it here, where it's made.
    const group = layoutGroupIn(writtenParts)
    // Every hooks ward is core's ward's (#1124's PR 4): a `w.<tag>` element's and the components' Reorder's go on
    // through `wardWith` below (Q10 (b)).
    if (core) return onCore(begin, runes, group)
    const begun = begin()
    const kind = begun.kind
    const state = showState()
    // Read late: a presence that takes the ward gives it a state of its own. And heard, by whatever
    // reads before the ward's word has arrived: a function rune's body, a read made before a presence.
    const mounted = (): boolean => {
      hearing(state)
      return state.mounted()
    }
    const shown = (): boolean => {
      hearing(state)
      return state.shown()
    }
    /**
     * A ward with no `show`, as it's handed out. One a presence may take is taken by `taking`'s
     * runes, where it has an `animate` to leave by (`takenLater`); with none, it leaves at once. Its
     * runes' `ref`s, where its binding runs them, go by that presence's word once it does (`refs`).
     */
    const plain = (ward: Ward, taking: (() => Joined) | undefined, refs: MountedRefs | undefined): HookWard => {
      const made = withMounted(ward, mounted, shown)
      if (!open) {
        // No presence takes it, and it has no `show`: nothing more is to come.
        tell(state)
        return made
      }
      // A follower leaves with its leader, and isn't one a leaving row takes as well (Q20); one with an
      // `exit` of its own is taken by its leader as it leaves, to run it (Q12).
      const leader = knownBeforeFunctionRunes(runes, "follow")
      if (Predicate.isNotUndefined(leader)) {
        FOLLOWING.add(made)
        followsOf(leader, { ward: made, exits: Arr.some(runes, ownExit) })
      }
      // Made under a presence: it hears its child's leave from it, its owner ended by then.
      if (!isServer) watchedUnder(made, ward, state)
      // What a presence would take it by, and nothing of how: that's `takenOf`'s.
      return takeable(made, ward, state, taking, refs)
    }
    // The two fast paths are a plain ward's: one its kind makes itself (a Reorder list's row, `reorder.ts`)
    // goes the way below, as `throughOf` sends it, so its maker makes it (the Reorder round's utilities: a
    // row of no rune, or of one plain rune, was made a plain ward).
    const plainKind = Predicate.isUndefined(begun.make)
    // No runes, no keys: it names no gesture.
    if (runes.length === 0 && plainKind) return plain(begun.made(checked(wardWith(NO_CONFIG, gesturelessKind(kind)))), undefined, undefined)
    // One plain rune is the ward's config as it is.
    if (runes.length === 1 && plainKind) {
      const only = runes[0] as AnyRune
      // Its runes are joined only if a presence takes it.
      // One that drags goes the way below, which gives it grips (probe: behaviour-runes).
      // One that gives settings of its own goes that way too, which lays them over the config around it,
      // and a layout group, which puts the ward in it.
      if (!isFunctionRune(only) && isPlainRune(only) && Bool.not(givesDrag(only as RuneConfig)) && Bool.not(runeGivesSettings(only)) && Predicate.isUndefined(group)) {
        begun.config(featureKeysOf(only, open))
        // Its runes are its one config: the list of them is the one it was called with.
        const configs = runes as ReadonlyArray<RuneConfig>
        const told = gesturesTold(kind, kind, (key) => key in only)
        const ward = begun.made(wardFor(configs, () => checked(wardWith(only as WardConfig, told))))
        return plain(ward, takingOf(configs, () => joinedOf(begun, runes, configs, constUndefined)), undefined)
      }
    }
    // Whether any is a `createRune(fn)`: asked once here, where each step below asked it of them all.
    const anyFunction = Arr.some(runes, isFunctionRune)
    // Runes written plainly are read through as they're written, found in the one pass that reads
    // them. What else that pass saw of them (`seen`) says which of the steps below this ward needs:
    // each looked across the runes for itself, for every ward, and most wards need none of them.
    const through = throughOf(begun, runes, anyFunction)
    let seen: number | undefined
    if (Predicate.isNotUndefined(through)) seen = through.seen
    // A rune read through follows nothing: one that follows is joined.
    let follow: RuneConfig["follow"]
    if (Predicate.isUndefined(through)) follow = followOf(runes)
    const options = UndefinedOr.map(follow, parentOptions)
    // Whether it's shown, where a plain rune says so, before any function rune reads it.
    if (anyFunction) {
      const known = knownBeforeFunctionRunes(runes, "show")
      if (Predicate.isNotUndefined(known)) showingEarly(state, known)
    }
    // A createRune(fn)'s ward (probe: behaviour-runes, the ward split's Q6, Q8 and Q12): a holder, made
    // now, under this owner, before any rune runs. The finished ward adopts its lifecycle and drives it, so
    // its events, reads and gestures are that ward's, and it's no binding ward of its own: a second
    // `wardWith` a row was half of what a Reorder row allocated. Whether it's shown, mounted and leaving are
    // the finished ward's own accessors; its `drag`, `ward.drag`, is made at its first read. Gestureless,
    // as it never mounts an element of its own. Where every function rune reads nothing but its `drag`
    // (`dragOnly`, Wardic's `list.item`), a stand-in instead, which costs a row less than a holder (Q12):
    // anything else read of it is a holder's, made then, or the finished ward's once that's made.
    let handle: RuneWard | undefined
    let holder: Ward | undefined
    let finished: Ward | undefined
    const holderNow = (): Ward => {
      if (Predicate.isNotUndefined(holder)) return holder
      const made = withMounted(begun.made(holderWard(groupedIn(gesturelessKind(internalsOf(options, kind)), group))), mounted, shown)
      // Until the finished ward is handed back below: its members read in its runes' bodies hear that ward (#1098).
      UNFINISHED.set(made, [])
      holder = made
      return made
    }
    let configs = runes as ReadonlyArray<RuneConfig>
    if (anyFunction) {
      const standIn = Arr.every(runes, (rune) => Bool.or(Bool.not(isFunctionRune(rune)), isDragOnly(rune)))
      const given = Bool.match(standIn, {
        onTrue: () => runeWardOf(() => UndefinedOr.match(finished, { onUndefined: holderNow, onDefined: identity })),
        onFalse: () => withDrag(holderNow()) as RuneWard,
      })
      handle = given
      configs = runes.map((each) => {
        if (!isFunctionRune(each)) return each
        // Its config fixed once it's made, as a rune written as one is.
        return fixedRunes([functionOf(each)(given)])[0] as RuneConfig
      })
    }
    // A `drag` given as an accessor by the last rune to give one: its gestures' axis, read at each one's
    // start (probe: behaviour-runes, Q6), and a later rune's `drag` the ward's (Q7).
    const axisAt = dragAccessorOf(configs)
    // What its runes heard of its drag, a behaviour's (probe: behaviour-runes): its keys make it a tab
    // stop, by a rune after its own that reads theirs, so an app's own `tabindex` wins and its ids come first.
    const behaviour = UndefinedOr.match(handle, { onUndefined: constUndefined, onDefined: siteIfAny })
    let site = behaviour
    if (Predicate.isNotUndefined(site)) {
      const keys = keysRuneOf(site, configs)
      if (Predicate.isNotUndefined(keys)) configs = [...configs, keys]
    }
    // A function rune's config, once it's called, is fixed as a plain rune's is: read through as one, where
    // the ward's runes can be (probe: behaviour-runes, the speed step: the join was a behaviour's row's
    // largest cost left). What has to be joined is joined as a plain rune's is (`readThroughOf`): one that
    // follows or times its followers, whose variants need joining, or that gives a callback beside the source.
    let readThrough = through
    if (Bool.and(anyFunction, plainKind)) {
      readThrough = readThroughOf(configs)
      if (Predicate.isNotUndefined(readThrough)) seen = readThrough.seen
    }
    // Wired for its own `show` alone. A ward a presence takes is wired as it's taken (`takenLater`).
    const made = madeBy(readThrough, configs, showing(state))
    begun.config(made.asRead)
    let internal = internalsOf(options, kind)
    // Driving its function runes' holder, where it has one: that holder's lifecycle is this one's.
    if (Predicate.isNotUndefined(holder)) internal = { ...kind, name: NAME, share: shareOf(holder) }
    // In the layout group a rune gives it, where one does: a holder's is that group too.
    internal = groupedIn(internal, group)
    // A behaviour's drag (probe: behaviour-runes): its samples, its node and its input heard; its
    // `lifted` raising it (Q9); its axis read per gesture (Q6); development's word on no drag (Q19). A
    // ward that drags has grips (Q14), its site made for them where no behaviour made one.
    // Its `drag` as its runes join it, whichever gives it: read through, the config is the source rune alone,
    // whose `drag` isn't another rune's (the speed step's review).
    const dragRead = UndefinedOr.match(axisAt, { onUndefined: () => (): unknown => made.value("drag"), onDefined: identity })
    if (drags(axisAt, dragRead)) {
      if (Predicate.isUndefined(site)) site = makeSite()
      withGrips(site, dragAxisOf(dragRead))
    }
    if (Predicate.isNotUndefined(site)) internal = { ...internal, ...siteInternalsOf(site) }
    // At its first settle (Q19), so a listener its runes add later is counted too. In a browser alone: a
    // server's settled effect takes a hydration id the client's doesn't (KH9).
    if (DEV && !isServer && Predicate.isNotUndefined(behaviour)) onSettledClientOnly(() => warnIfUndragged(behaviour, made.has("drag")))
    const lifted = liftedOf(made.own("lifted"))
    if (Predicate.isNotUndefined(lifted)) internal = { ...internal, lifted, raiseWhileDragged: true, onLayoutHandle: bothHandles(internal.onLayoutHandle, raiseOf(lifted)) }
    if (Predicate.isNotUndefined(axisAt)) internal = { ...internal, dragAxis: dragAxisAt(axisAt) }
    // A follower that names a gesture of its own: a Variant child by its own word, which core is told (Q26).
    if (made.variantChild) internal = { ...internal, variantChild: true }
    // Its own settings, where its runes give any (the scopes round's Q10): laid over the config around it,
    // and read by the base ward in that config's place.
    if (givesSettings(made.has)) internal = { ...internal, wardicConfig: settingsOver(useWardicConfig(), made.value) }
    // A rune read through as it's written: its wired keys are fixed over it.
    internal = wiredOver(internal, made.wired)
    // Naming no gesture, it makes nothing to watch for one until a first want (#525's `gestureless`).
    internal = gesturesTold(internal, kind, made.has)
    // Its Subject's tag, where a rune names it (the gap grill's Q22): what its attribute keys render by.
    if (sawOf(seen, SEEN.tag)) internal = taggedOf(internal, configs)
    // Given its Subject: the one element it is, whose own tag it's routed by (Q23). In a browser alone.
    let onto: WardElement | undefined
    if (!isServer && sawOf(seen, SEEN.subject)) {
      const subject = made.own("subject")
      if (Predicate.isNotUndefined(subject)) {
        onto = subjectElementOf(subject)
        internal = elementTagged(internal, onto)
      }
    }
    // What its runes' `props` set on its Subject, name by name (`props.ts`): none where no rune has any.
    let given: PropKeys = NO_PROP_KEYS
    if (sawOf(seen, SEEN.props)) given = propKeysOf(runePropsOf(configs))
    // Each rune's `ref`, handed its Subject, the element it's on, while that's on show. With no `show`,
    // its binding runs them as it mounts that element and lets it go (the cheap `ref`), until a
    // presence takes it; a `show` ward's go by its `show`.
    const refs = refsIn(seen, configs)
    const atMount = mountedRefsFor(refs, made.show, mounted)
    if (Predicate.isNotUndefined(atMount)) internal = { ...internal, afterMount: afterMountOf(atMount) }
    const ward = begun.made(
      wardFor(
        configs,
        () => {
          const bound = bindingWardOf(begun, made.config, internal, given)
          // Made with the ward, under its own root where it has one (a `layoutId` twin's), so they're
          // undone as the ward ends: a twin's as the leaving ward that holds it ends it, its element
          // still there.
          if (Predicate.isNotUndefined(refs)) {
            UndefinedOr.match(atMount, {
              onUndefined: () => refsAtWork(refs, bound, mounted),
              onDefined: (at) => {
                at.owner = getOwner()
              },
            })
          }
          return checked(bound)
        },
        seen,
      ),
    )
    // Its function runes' holder reads this one's element for its focus (`reads.ts`), and hands on to it
    // what only this one has; a stand-in reads it from here on.
    finished = ward
    if (Predicate.isNotUndefined(holder)) {
      drivenBy(holder, ward)
      holderFinished(holder, ward)
    }
    // Its site kept by the ward it hands back, for `createGrip(ward)` (probe: behaviour-runes).
    if (Predicate.isNotUndefined(site)) siteKeptFor(ward, site)
    // Those of them the binding doesn't set itself are carried on its spread, a server's too, and by
    // what `ward.with()` gives. Before anything spreads it.
    let propKeys = given
    if (given !== NO_PROP_KEYS) {
      propKeys = addedTo(ward, given)
      withCarrying(carrying(ward, propKeys), propKeys)
    }
    // Given its Subject, it's put on that element here: nothing spreads it.
    if (Predicate.isNotUndefined(onto)) putOn(ward, onto, propKeys)
    if (Predicate.isNotUndefined(made.show)) {
      // Its exits are told by the one effect its place in the layout has: they go by the same two
      // things, whether it's shown and whether it's mounted.
      const settle = exitsOf(ward)
      wiredFor(ward, state, made, settle)
      exitsBy(ward, () => settle({ shown: untrack(state.shown), on: untrack(state.onPage) }))
      showIs(ward, state)
      // Its word is its `show`, here now. What a function rune read before it is told, unless what
      // it read was this `show` already, wired early: that read was right, and follows it.
      if (Predicate.isUndefined(wiredEarlyFor(state, made.show))) tell(state)
      state.awaited = false
      return finishing(holder, withMounted(ward, mounted, shown))
    }
    // No `show` of its own: a presence may take it, by the runes it was made of, where one gives it
    // an `animate` to leave from or an `exit` to leave to.
    let taking: (() => Joined) | undefined
    if (sawOf(seen, SEEN.animate | SEEN.exit)) taking = takingOf(configs, () => made)
    return finishing(holder, plain(ward, taking, atMount))
  }

/** `createWard(...runes)` as a list's rows are made, each ward's Features from `begin`: {@link fixed}'s, or {@link auto}. */
export const rawWardOf = (begin: () => Begun): HookWardOf => {
  // What a list reads of its rows, given with the maker of them (#1124's PR 4, Q50).
  coreRows = coreRowOf
  // How a row's drag starts again as a grip of it is made late, given with its maker (#1129).
  rewatchesDrags(rewatchCoreDrag)
  return wardOf(begin, false, true) as HookWardOf
}

/** `createWard(...runes)` as the components' Reorder makes its items' and grips' wards: none a presence takes, which `wardWith` runs (#1124's Q10 (b)). */
export const rawElementWardOf = (begin: () => Begun): HookWardOf => wardOf(begin, false, false) as HookWardOf

/** `createWard(...runes)` as an app calls it: a ward a `createPresence` may be given. */
export const hookWardOf = (begin: () => Begun): HookWardOf => {
  // How a row's drag starts again as a grip of it is made late, given with its maker (#1129).
  rewatchesDrags(rewatchCoreDrag)
  return wardOf(begin, true, true) as HookWardOf
}

/** `createWard(...runes)` as a `w.<tag>` element makes its ward: one a presence may take, which `wardWith` runs (#1124's Q10 (b)). */
export const elementWardOf = (begin: () => Begun): HookWardOf => wardOf(begin, true, false) as HookWardOf
