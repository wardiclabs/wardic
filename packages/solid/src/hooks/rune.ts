/**
 * Runes (probe: hooks-first): the pieces `createWard(...runes)` is made of, and how they join into the one
 * config a ward reads.
 *
 * - **A rune** is a config object, or `createRune((ward) => config)` for one that listens to the ward
 *   it's part of. A bare function isn't a rune: the ward's own error for a whole config given as an
 *   accessor still catches it (ADR-0045 *Amendment (#259)*). `createRune(config)` is the config itself,
 *   checked where it's written.
 * - **Its keys are Wardic's, and its Environment's.** Wardic's own say motion, whatever is moved
 *   ({@link WardicKeys}); each Environment takes those its ward carries and adds its own, the page
 *   here ({@link PageKeys}) and a Stage in `stage.ts`. A rune's type is the keys it has and no
 *   others ({@link MadeRune}), so one of Wardic's keys alone fits both, and a key a ward doesn't take
 *   is an error at the `createWard` that's given it, which names the key ({@link GivenRune}).
 * - **They join key by key**, a later rune winning: `initial`, `animate`, `exit` and the `while*`
 *   targets, `transition` and `style` merge their keys when both are objects; `variants` merge by
 *   name, then key by key; anything else is the later rune's. But a `ref`: every rune's runs, and
 *   none wins ({@link RuneRef}). And its `props` join name by name, a later rune's winning a name
 *   and a list of ids joining, onto the ward's own spread ({@link RuneProps}, `props.ts`).
 * - **`followers`** (`{ stagger, delay, from, order }`), on a ward or inside one variant, is its
 *   followers' timing: read into `transition`'s `staggerChildren`, `delayChildren`,
 *   `staggerDirection` and `when`.
 * - **A follower's own names are resolved here** (`follow` given): `animate: "open"` becomes its
 *   `variants.open`, so it stays a Variant child, following its leader for every prop it doesn't set
 *   itself and keeping its stagger slot. A gesture's name is kept, `whileTap: "pressed"` as it is, and
 *   the follower is a Variant child by its own word (core's `variantChild`, through its ward's
 *   internals; the gap grill's Q26): it joins its leader all the same, and hands the name down to
 *   followers of its own, as a `w.*` child does.
 *
 * Throwaway code: quick where it isn't on a frame's path. Nothing here runs per frame.
 *
 * @module
 */
import type { JSX } from "@solidjs/web"
import * as AnimationControls from "@wardic/core/unstable/AnimationControls"
import type * as Config from "@wardic/core/unstable/Config"
import type * as ReducedMotion from "@wardic/core/ReducedMotion"
import * as CoreRune from "@wardic/core/unstable/Rune"
import * as DomWords from "@wardic/dom/unstable/DomWords"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Iter from "effect/Iterable"
import * as Match from "effect/Match"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import * as UndefinedOr from "effect/UndefinedOr"
import { $PROXY, DEV, untrack } from "solid-js"
import type { Accessor } from "solid-js"
import type { AnyWard, WardConfig } from "../ward.tsx"
import { misuse } from "../diagnostics.ts"
import type { HookWard } from "./ward.ts"
import type { Drags, WardDrag } from "./drag.ts"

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
 * A rune's `ref` (probe: hooks-first): a function handed its ward's Subject, for what a rune does to
 * it that isn't motion. Listening to it, giving it the focus, measuring it.
 *
 * - **Handed its Subject, and nothing else,** once it's on the page: there to be measured and
 *   focused, where Solid's own `ref` has it before it's in the page. On the page a ward's `ref`s
 *   begin once it has settled, where Solid has such work begin (`onSettled`).
 * - **Its life is the time its Subject is on show** (the ward's `mounted()`). What it returns undoes
 *   it: called once a `show` ward's or a row's exit has landed, hidden or taken away alike, when the
 *   ward moves to another Subject, and when the ward ends. Shown again, it runs again.
 * - **Every rune's runs,** in the order the runes were given, and each one's undoing in the reverse.
 *   None replaces another, nor a `ref` written on the element itself.
 * - **It isn't tracked and owns nothing,** as Solid's isn't. A signal read as it runs is read once
 *   and never followed, and Solid reports the read, as it reports one in a `ref` of its own: what's
 *   to follow a signal is an effect, made in a function rune's body, once for its ward. A value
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
export type RuneRef<Subject> = (subject: Subject) => void | (() => void)

/** What every element takes in its markup, as Solid's own types say it: an app adds a new attribute there, once. */
type ElementAttributes = JSX.HTMLAttributes<HTMLElement>

/**
 * What an element takes in its markup that's no prop of a rune's: its handlers, a rune's own `ref`
 * and `style`, a `class`, its content, a property set past its attribute, and Solid's own two.
 */
type NotAnAttribute = `on${string}` | "ref" | "style" | "class" | "children" | "innerHTML" | "innerText" | "textContent" | `prop:${string}` | "$ServerOnly" | "$key"

/** What a prop is given: its value, or an accessor of it, read where its element reads it. */
export type PropValue<V> = V | Accessor<V>

/**
 * A rune's `props` (probe: hooks-first): what it sets on its ward's Subject beside moving it. On the
 * page, an element's attributes: its `role`, its `tabindex`, an `aria-` state, a `data-` mark of the
 * rune's own.
 *
 * - **Every element's attributes, and no others,** each typed as Solid types it, with any `data-*`.
 *   One only some elements have (`disabled`, `href`) says what an element is, which its markup says.
 *   An attribute Solid's types don't know yet is declared once, where an app's own markup learns it
 *   (`JSX.HTMLAttributes`), and read here too.
 * - **Set through the ward's spread,** beside its `ref` and `style`: so they're in a server's markup,
 *   and a component the ward is spread on takes them as props of its own. A ward given its Subject
 *   (`subject`) is never spread by its author: the hooks write them on that element themselves, and
 *   put back what was there as the ward lets go.
 * - **A value may follow a signal:** an accessor of it, read where the element reads it. `false` and
 *   `undefined` leave the attribute off, as Solid does. `props` itself is a plain object, so what a
 *   ward sets is known as it's made.
 * - **On the element for as long as it's rendered,** leaving included, where a `ref` is undone once
 *   an exit has landed. One that should come off as it leaves says so in its value.
 * - **Across a ward's runes a later one wins,** but a list of ids (`aria-describedby` and its five
 *   fellows) joins, in the runes' order: one rune describing its Subject doesn't take another's away.
 *   Beside what the element's own markup says, Solid's rule holds: what's written after the spread
 *   wins, and what's written before it is replaced.
 *
 * **What's no prop,** each an error where it's written, told the way out ({@link NotAProp}):
 *
 * - A handler (`onClick`). In a spread, the element's own of the same name would replace it, or be
 *   replaced, with nothing said. A rune listens in its `ref`.
 * - `style` and `ref`, a rune's own keys beside `props`: the ward animates the one and runs the other.
 * - `class`. A spread's replaces the element's own, or is replaced by it. A rune marks a state with a
 *   `data-` attribute, which a stylesheet reads as it is.
 */
export type RuneProps = RunePropsOf<undefined>

/** An element's tag, HTML's or SVG's: what a rune's `tag` names. */
export type ElementTag = keyof HTMLElementTagNameMap | keyof SVGElementTagNameMap

/** The element `Tag` names, HTML's where both name one (`a`): any HTML element where there's no tag. */
export type ElementOf<Tag> = Tag extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[Tag] : Tag extends keyof SVGElementTagNameMap ? SVGElementTagNameMap[Tag] : HTMLElement

/** What the element `Tag` names takes in its markup, as Solid types it: what every element takes, where there's no tag. */
type AttributesOf<Tag> = Tag extends keyof JSX.IntrinsicElements ? JSX.IntrinsicElements[Tag] : ElementAttributes

/** A rune's `props` ({@link RuneProps}) on the element `Tag` names: that element's attributes, a circle's `fill`, a link's `href`. */
export type RunePropsOf<Tag> = { readonly [K in Exclude<keyof AttributesOf<Tag>, NotAnAttribute>]?: PropValue<AttributesOf<Tag>[K]> }

/** One variant of a rune: a target that may carry its followers' timing, or a function of `custom`. */
export type RuneVariant = (Config.WardicVariant & { readonly followers?: Followers | undefined }) | Config.WardicVariantResolver

/** Wardic's keys a ward's config already has. */
type WardicConfigKey = "initial" | "animate" | "exit" | "transition" | "custom" | "inherit" | "whileHover" | "whileTap" | "whileFocus" | "whileFocusWithin" | "whileInView" | "whileDrag"

/**
 * Wardic's keys (probe: hooks-first): what a rune says of motion, whatever it moves. Every
 * Environment's rune is some of these with its own beside them: the page's takes them all
 * ({@link RuneConfig}), a Stage's those its ward carries (`StageRune`, `stage.ts`). So a rune of these
 * alone fits any ward that takes each key it has.
 *
 * A target's values are its Environment's too, by their names: an element's here, and on a Stage
 * what its Subject takes (`StageRuneWith`, `stage.ts`). So one of these keys fits both when every
 * value it names is one both animate ({@link CheckedTarget}), each as the other takes it: `x`,
 * `opacity`, `scale`. What a value means is its author's to know: a page's `y` is in pixels, a
 * scene's in its own units.
 */
export interface WardicKeys extends Pick<WardConfig, WardicConfigKey> {
  readonly variants?: Readonly<Record<string, RuneVariant>> | undefined
  /**
   * The ward this one follows: it takes that ward's variant names for every prop it doesn't set itself.
   * The ward it follows may name its states in place (`animate: "open"`), through a function (a signal
   * of the names, `animate: state`, or `() => …`, one name or several), or by a function rune's: a hook
   * ward carries its variants whatever it sets. Following one that names no state at all, a ward with
   * variants of its own can never be given one, which development says once for that leader; a ward with
   * none may follow it only to leave with it.
   *
   * @example
   * const turns = createRune({ variants: { open: { rotate: 180 }, closed: { rotate: 0 } } })
   *
   * // In the component: `setState("open")` opens the panel, and turns the chevron with it.
   * const [state, setState] = createSignal<"open" | "closed">("closed")
   * const panel = createWard({ initial: "closed", animate: state })
   * const chevron = createWard({ follow: panel }, turns)
   */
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
// `dragListener` and `dragControls` aren't the hooks' (probe: behaviour-runes, Q15, Q30): a grip,
// `createGrip(ward)`, is their way, and a hooks ward's drag is its grips' own.
export interface PageKeys extends Omit<WardConfig, keyof WardicKeys | "dragListener" | "dragControls"> {
  /**
   * A `show` ward popped as it leaves: taken out of the flow where it is as it starts to go
   * (`position: absolute`, its size kept), so what's after it takes its place at once. `true` pins it
   * by its top left; a corner's name pins it by that corner, for a container that resizes as it goes
   * and keeps another corner still, as a stack in the bottom right does.
   */
  readonly pop?: boolean | PopCorner | undefined
  /**
   * Whether it's lifted (probe: behaviour-runes, Q9): a behaviour's word, as a keyboard lift is. A
   * `layout` ward is raised over the rest while it's lifted, and from then until it lands, and its
   * `whileDrag` is on.
   */
  readonly lifted?: Accessor<boolean> | boolean | undefined
  /**
   * The Subject it moves, or an accessor of it: an element another renders, a router's page for its
   * layout, in place of a spread. With none, its element comes by its `ref`, as a spread gives it.
   */
  readonly subject?: unknown
  /** What this rune does to its Subject beside moving it ({@link RuneRef}): on the page, an element. */
  readonly ref?: RuneRef<HTMLElement> | undefined
  /** What this rune sets on its Subject beside moving it ({@link RuneProps}): on the page, an element's attributes. */
  readonly props?: RuneProps | undefined
  /**
   * The tag of its Subject on the page (the gap grill's Q22). An SVG element's (`"circle"`, `"path"`)
   * has its attribute keys (`cx`, `d`, `pathLength`) render as attributes, on a server and in its first
   * frame, as a `wardic.*` component's own tag has them. Any tag types this rune's `ref` and `props` for
   * that element, and the ward's spread: a ward whose runes name none is an HTML element's. Not the
   * other runes of the call, which TypeScript can't type by it. The last rune to give one wins.
   */
  readonly tag?: ElementTag | undefined
  /**
   * How it honours the visitor's reduced-motion setting (probe: behaviour-runes, the scopes round's Q10):
   * `"user"` follows it, `"always"` reduces its motion, `"never"` animates whatever it is. Over the
   * config around it, read as each of its animations starts. A config scope given to a ward gives it.
   */
  readonly reducedMotion?: ReducedMotion.Config | Accessor<ReducedMotion.Config | undefined> | undefined
  /**
   * Its animations land at their ends on the next frame (the scopes round's Q10): for end-to-end and
   * visual-regression tests. Over the config around it, read as each of its animations starts.
   */
  readonly skipAnimations?: boolean | Accessor<boolean | undefined> | undefined
  /**
   * Where the points its drag or pan uses are (the scopes round's Q10, the gap grill's Q42): handed each
   * in the viewport's coordinates, it gives the one the gesture uses. The function itself, called at each
   * drag or pan start, so it follows what it reads. Over the config around it.
   */
  readonly transformPagePoint?: Config.WardicTransformPoint | undefined
}

/**
 * A rune's config on the page where its Subject is the element `Tag` names: its `ref` handed that
 * Subject, and its `props` its attributes. Every other key a {@link RuneConfig}'s.
 */
export interface RuneConfigOn<Tag> extends WardicKeys, Omit<PageKeys, "ref" | "props"> {
  readonly ref?: RuneRef<ElementOf<Tag>> | undefined
  readonly props?: RunePropsOf<Tag> | undefined
}

/**
 * A rune's config on the page: Wardic's keys, and the page's own. `popBox` is left out of the type:
 * where a popped ward was before the change that made it leave, which `createWards` gives each of its
 * rows as a rune of its own and the hooks read by its name, so it's no key for an app to write.
 */
export interface RuneConfig extends WardicKeys, PageKeys {}

/**
 * The ward a function rune is handed: its ward, by its type too (`HookWard`, `ward.ts`). What it
 * listens to and reads is the finished ward's own, the two sharing one lifecycle: its gestures and
 * its motion (`ward.hovering()`, `reads.ts`); whether it's shown, on the page and leaving
 * (`ward.shown()`, `ward.mounted()`, `ward.exiting()`); and its exits and its readiness
 * (`ward.on("exitComplete", fn)`, `ward.next("ready")`).
 *
 * - **Read where it's followed:** in a value (a `props`', a target's accessor), a memo, an effect.
 *   One made in the rune's own body runs at once, before the ward is finished, and is still right:
 *   from its first read where the ward's `show` is a plain rune's, and once the page has settled
 *   where a presence takes the ward later, or its `show` is a function rune's, whichever comes first
 *   among its runes. On a server nothing settles: there, a memo made in the body is right for a
 *   plain rune's `show` alone, and a value read as it's rendered is right for any.
 * - **Read bare in the body,** it's read once, and Solid says so, as it does of a signal read at the
 *   top of a component's body. Its `ref` is handed its Subject: the ward has no read of that.
 */
export type RuneWard = HookWard & {
  /** What it hears of its ward's drag (probe: behaviour-runes): a function rune's ward's alone (Q34). */
  readonly drag: WardDrag
}

const RUNE: unique symbol = Symbol("wardic.rune")

/** A rune made of a function of its ward. */
export interface FunctionRune {
  readonly [RUNE]: (ward: RuneWard) => RuneConfig
}

/** A rune of a ward: a config, or `createRune(fn)`. */
export type AnyRune = RuneConfig | FunctionRune

const CARRIED: unique symbol = Symbol("wardic.carriedRune")

/**
 * A value that's a rune as it is, beside what else it is: a Reorder list (`createReorder`), whose
 * group gives the ward it's given to its `ref` and its style, the keys a spread of it gives, and keeps
 * its reads to itself. A ward takes it as it is: its keys are its maker's to check, where a config's
 * are the ward's. Not enumerable, so a spread never sees the mark.
 */
// The Reorder round's LW2 (2026-11-30): the owner chose a mark any value can carry over a check that
// knows a Reorder list by name.
export interface CarriedRune {
  readonly [CARRIED]: true
}

/** The mark of a carried rune that's the page's ({@link PageOnly}): in a type alone, never on a value. */
declare const PAGE_ONLY: unique symbol

/**
 * A carried rune that's the page's alone (probe: behaviour-runes, the scopes round's Q23): a config scope,
 * a layout group. A mark in its type alone, which a Stage's ward refuses ({@link NotOnAStage}): a carried
 * rune is taken as it is, its keys its maker's to check, and these give what only the page has.
 */
export interface PageOnly {
  readonly [PAGE_ONLY]: true
}

/** What a page-only carried rune ({@link PageOnly}) is told where a ward on a Stage is given it. */
export type NotOnAStage = "a config scope or a layout group is the page's: a ward on a Stage takes none"

/** A carried rune `X` where `Taken` is: as it is, unless it's the page's alone and `Taken` isn't the page. */
type FitCarried<X, Taken extends RunesTaken> = [X, Taken["whose"]] extends [PageOnly, "a ward on a Stage"] ? NotOnAStage : X

/** `value` marked a {@link CarriedRune}: a rune as it is wherever a ward is given it. */
export const carriedRune = <A extends object>(value: A): A & CarriedRune => Object.defineProperty(value, CARRIED, { value: true }) as A & CarriedRune

/** What `createRuneWith(rune, api)` gives back: the rune, and its API beside it. */
export type RuneWith<R, Api> = R & Readonly<Api>

/** The mark on a value that carries an API ({@link createRuneWith}): not enumerable, so a spread never sees it. */
const RUNE_API: unique symbol = Symbol("wardic.runeApi")

/**
 * `api`'s own members as a value carrying them has them: hidden, not enumerable, so a ward and a spread never
 * see them, and read-only, as the API it is; and the mark that says the value carries one.
 */
const hiddenMembersOf = (api: object): PropertyDescriptorMap => ({
  ...Rec.map(Object.getOwnPropertyDescriptors(api), (member): PropertyDescriptor => ({
    ...member,
    enumerable: false,
    configurable: false,
    ...Bool.match("value" in member, { onTrue: () => ({ writable: false }), onFalse: () => ({}) }),
  })),
  [RUNE_API]: { value: true },
})

/** What an API member named like a rune's key is told, where `createRuneWith` is given one (the rune-with grill's Q10). */
export type ApiClash<K> = `"${K & string}" is a rune's key: an API member can't share its name`

/**
 * An API as `createRuneWith` takes it where `Taken` is: its members as they are, one named like a key of
 * `Taken`'s runes told {@link ApiClash}, which the API's own would hide from the ward. `& A` is what `A` is
 * inferred from.
 */
export type ApiFor<A, Taken extends RunesTaken> = A & { readonly [K in keyof A & keyof Taken["config"]]: ApiClash<K> }

/**
 * `rune` carrying `api` (probe: behaviour-runes, the rune-with grill): one value that's a rune where a ward
 * is given it, and an API where an app calls it, as a utility of an app's own hands one back. The rune is
 * a config, checked where it's written as `createRune(config)`'s is, or a behaviour (`createRune(fn)`). A
 * config's keys are the ones it has as `createRuneWith` is called, and a ward reads each one live. The API's
 * members are invisible to a ward and to a spread, and read-only; one named like a rune's key is refused. A
 * rune given to it is never changed.
 *
 * ```tsx
 * const createCarousel = (count: number) => {
 *   const [index, setIndex] = createSignal(0)
 *   return createRuneWith(
 *     { get animate() { return { x: `${-index() * 100}%` } }, transition: { type: "spring", bounce: 0 } },
 *     { index, next: () => setIndex((i) => Math.min(i + 1, count - 1)), prev: () => setIndex((i) => Math.max(i - 1, 0)) },
 *   )
 * }
 *
 * const carousel = createCarousel(slides.length)
 * const track = createWard({ drag: "x" }, carousel)   // a rune, beside the app's own
 * <div {...track}>…</div>
 * <button onClick={carousel.next}>Next</button>       // and its API
 * ```
 */
export function createRuneWith<F extends FunctionRune, A extends object>(behaviour: F, api: ApiFor<A, OnThePage>): RuneWith<F, A>
/**
 * A function that's a ref carrying its props, its keys its maker's to check (a Reorder group): given its API as
 * it is, so it's still a ref. One with no `ref` of its own isn't one: a behaviour is `createRune(fn)`.
 */
export function createRuneWith<F extends ((...args: never) => unknown) & { readonly ref: unknown }, A extends object>(ref: F, api: ApiFor<A, OnThePage>): RuneWith<F, A> & CarriedRune
export function createRuneWith<P extends { readonly tag: ElementTag }, A extends object>(rune: GivenRune<P, PageTaken<P["tag"]>>, api: ApiFor<A, OnThePage>): CoreRune.WithApi<MadeRune<P, PageTaken<P["tag"]>>, never, A> & CarriedRune
export function createRuneWith<P extends object, A extends object>(rune: GivenRune<P, OnThePage>, api: ApiFor<A, OnThePage>): CoreRune.WithApi<MadeRune<P, OnThePage>, never, A> & CarriedRune
// A config, and a behaviour, carry their API as core's `Rune.withApi` gives it (#1124's PR 2), which refuses
// what development does here in every build; a ref carrying its props, a function, keeps its own way.
export function createRuneWith(rune: object, api: object): object {
  if (DEV) refusedInDevelopment(rune, api)
  return carrierOf(rune)(api)
}

/** What development says of `key`, an API member named like one of its rune's keys (the rune-with grill's Q10). */
const clashOf = (key: string): string =>
  `createRuneWith(rune, api): "${key}" is one of its rune's keys, and the API's would hide it from the ward. Give the API member another name.`

/** What development says of an API given to a value that carries one already (the rune-with grill's Q8). */
const SECOND_API = "createRuneWith(rune, api): this rune already carries an API. Give its rune as it was written, with one API that has every member."

/** What development says of a function that's no ref carrying its props, a behaviour written without `createRune` (the review of Q8). */
const BARE_FUNCTION = "createRuneWith(rune, api): a bare function isn't a rune, and a ward would read nothing of it. A behaviour is `createRune((ward) => …)`."

/** Whether `key` is one of `value`'s own keys a ward or a spread reads: an enumerable one. */
const isOwnKeyOf =
  (value: object) =>
  (key: string): boolean =>
    Object.prototype.propertyIsEnumerable.call(value, key)

/** Whether `rune` is a function that's no ref carrying its props, nor a behaviour. */
const isBareFunction = (rune: object): boolean => {
  if (!Predicate.isFunction(rune)) return false
  return Bool.not(isOwnKeyOf(rune)("ref"))
}

/**
 * Development's word on `rune` given `api`: refused where it carries one already, where it's a bare function,
 * or where the API would hide one of its keys.
 */
const refusedInDevelopment = (rune: object, api: object): void => {
  if (isBareFunction(rune)) throw misuse("WARDIC_RUNE_WITH_INVALID", BARE_FUNCTION)
  // A config and a behaviour carry it as core's `Rune.withApi` does, which refuses the rest in every build.
  if (!Predicate.isFunction(rune)) return
  if (RUNE_API in rune) throw misuse("WARDIC_RUNE_WITH_INVALID", SECOND_API)
  const clash = Arr.findFirst(Object.keys(api), isOwnKeyOf(rune))
  if (Option.isSome(clash)) throw misuse("WARDIC_RUNE_WITH_INVALID", clashOf(clash.value))
}

/**
 * What a ward takes where it is, which the hooks' types check its runes by: the page's here
 * ({@link OnThePage}), a Stage's in `stage.ts`. One for each place a ward can be, so a check is
 * written once and holds in both: a ward's runes ({@link RunesGiven}) and a list's rows'
 * (`RowRunesGiven`, `wards.ts`).
 */
export interface RunesTaken {
  /** A rune's config there: the keys of Wardic's its ward carries, and its own. */
  readonly config: object
  /** Whose ward it is, as an error names it: "a ward on the page". */
  readonly whose: string
  /** `true` where its ward carries a function rune (`createRune(fn)`); else what one is told where it's given. */
  readonly functionRune: true | string
  /**
   * What each value takes in a target there, by its name: what a ward there animates. Any name at
   * all (a string index) where nothing says what its Subject takes.
   */
  readonly values: object
  /**
   * Every name some Subject there takes, where a ward's own Subject takes only some of them: a name
   * among these and not in `values` is another Subject's. None where every ward takes the same.
   */
  readonly everyName: PropertyKey
}

/** What a ward on the page takes: every key of a rune's, a function rune, and an element's values. */
export interface OnThePage extends RunesTaken {
  readonly config: RuneConfig
  readonly whose: "a ward on the page"
  readonly functionRune: true
  readonly values: Config.ValueKeys
  readonly everyName: never
}

/** What a ward on the page takes where its Subject is the element `Tag` names ({@link RuneConfigOn}). */
export interface OnThePageOf<Tag> extends RunesTaken {
  readonly config: RuneConfigOn<Tag>
  readonly whose: "a ward on the page"
  readonly functionRune: true
  readonly values: Config.ValueKeys
  readonly everyName: never
}

/** What a ward on the page takes, given the tag its runes name: any HTML element's where they name none. */
export type PageTaken<Tag> = [Tag] extends [undefined] ? OnThePage : OnThePageOf<Tag>

/** `Taken` given the tag its runes name: the page's for a Subject that element; a Stage's as it is, which takes no tag. */
export type TakenWithTag<Taken extends RunesTaken, Tag> = [Tag] extends [undefined] ? Taken : Taken extends OnThePage ? OnThePageOf<Tag> : Taken

declare const GIVES: unique symbol

/** A function rune, with the config its function gives in its type alone: so a ward knows the tag it names. */
export interface FunctionRuneOf<G> extends FunctionRune {
  readonly [GIVES]?: G
}

declare const MADE_FOR: unique symbol

/**
 * A function rune made for wards other than the page's, `Whose` (a {@link RunesTaken}'s `whose`), in its type
 * alone: its function is handed that ward, whose members aren't the page's (a Stage's `ward.drag` has
 * `onSample` and `onPress` alone), so it fits those wards and no others. One with no `Whose` is the page's.
 */
export interface FunctionRuneFor<G, Whose extends string> extends FunctionRuneOf<G> {
  readonly [MADE_FOR]: Whose
}

/** What a function rune made for `Made`'s wards is told where `Taken`'s ward is given it. */
export type NotTheirs<Taken extends RunesTaken, Made extends string> = `${Taken["whose"]} takes no function rune made for ${Made}`

/**
 * A function rune made for `Taken`'s wards, the config its function gives checked by `Taken` as a written
 * rune's is (the Stage API rethink's Q26): a name its ward's Subject doesn't take is an error where the
 * ward is given its Subject, which a function rune's wasn't.
 */
type CheckedGives<X, Taken extends RunesTaken> = X extends FunctionRuneOf<infer G> ? X & FunctionRuneOf<GivenRune<G, Taken>> : X

/** A function rune where `Taken`'s ward carries one: as it is where it was made for that ward, and what it's told where it wasn't. */
type FitFunctionRune<X, Taken extends RunesTaken> = X extends { readonly [MADE_FOR]: infer Made extends string }
  ? Taken["whose"] extends Made
    ? CheckedGives<X, Taken>
    : NotTheirs<Taken, Made>
  : Taken["whose"] extends OnThePage["whose"]
    ? X
    : NotTheirs<Taken, OnThePage["whose"]>

/**
 * The tag rune `X` names: its `tag`, or a function rune's as its function gives it. None where it
 * names none, or where its type is as wide as any tag's (a rune passed on as a `Rune`). A rune with
 * no `tag` is told apart by its keys first: inferring an optional `tag` out of every rune cost a ward
 * a fifth again of what its runes' check costs the checker.
 */
export type TagIn<X> = X extends FunctionRune
  ? X extends FunctionRuneOf<infer G>
    ? TagIn<G>
    : never
  : "tag" extends keyof X
    ? X extends { readonly tag: infer T }
      ? ElementTag extends T
        ? never
        : Extract<T, ElementTag>
      : never
    : never

/**
 * The tag the runes `A` name, which their ward's spread is typed for: none where none does. Read
 * over the runes as one union, not rune by rune from the last: where two name different tags, the
 * spread is either element's, where the ward itself takes the last one's.
 */
export type TagGiven<A extends ReadonlyArray<unknown>> = [TagIn<A[number]>] extends [never] ? undefined : TagIn<A[number]>

/**
 * Whether rune `X` gives a `drag` (probe: behaviour-runes, Q20): a function rune's as its function
 * gives it. The key, given at all: whether it's on now is the drag's to say.
 */
export type DragIn<X> = X extends FunctionRune ? (X extends FunctionRuneOf<infer G> ? DragIn<G> : never) : "drag" extends keyof X ? true : never

/** The mark of a ward that drags where one of `A`'s runes gives a `drag`, and nothing where none does (Q20). */
export type DragsGiven<A extends ReadonlyArray<unknown>> = [DragIn<A[number]>] extends [never] ? unknown : Drags

/** What a key is told where a ward that doesn't take it is given it: the key, and `Whose` ward that is. Where the key's value was. */
export type NotAKey<Key, Whose extends string> = `"${Key & string}" isn't a key ${Whose} takes`

/** A rune's keys that take a target: its values, each under its name. */
type TargetKey = "initial" | "animate" | "exit" | "whileHover" | "whileTap" | "whileFocus" | "whileFocusWithin" | "whileInView" | "whileDrag"

/** A rune's keys that name values: a target, each variant, and a transition's entry for one value. */
type ValuedKey = TargetKey | "variants" | "transition"

/**
 * What a value's name is told where a ward that doesn't animate it is given it: the name, and whose
 * ward that is, or that its own Subject hasn't it where another there has. Where the value was.
 */
export type NotAValue<Name, Taken extends RunesTaken> = Name extends Taken["everyName"]
  ? `"${Name & string}" isn't a value this Subject animates`
  : `"${Name & string}" isn't a value ${Taken["whose"]} animates`

/** What a name in a transition is told that's neither one of its own keys nor a value's, for that value's entry: as {@link NotAValue} tells a value. */
export type NotInATransition<Name, Taken extends RunesTaken> = Name extends Taken["everyName"]
  ? `"${Name & string}" isn't a transition's key, nor a value this Subject animates`
  : `"${Name & string}" isn't a transition's key, nor a value ${Taken["whose"]} animates`

/** Whether `T`'s names aren't known: a map built as the page runs, typed by a string index. Left as it is. */
type IsWide<T> = string extends keyof T ? true : false

/** Each key of each member of a union. */
type KeyOfEach<U> = U extends unknown ? keyof U : never

/**
 * A transition's own keys: a spring's, a tween's and an inertia's, and what every one of them takes.
 * A value of the same name as one of them (a spring's `mass`, an inertia's `power`) has no entry in
 * a transition: the name is the transition's there.
 */
export type TransitionKey = KeyOfEach<Config.WardicTransitionWith<Config.WardicInherit>> | "default" | "layout"

/** What a value takes in a target: itself, or its Keyframes. */
type OrKeyframes<V> = V | Config.WardicKeyframes<Exclude<V, undefined>>

/** A variant's `followers` where `Taken`'s ward times followers, and the key's own error where it takes none. */
type FollowersIn<T, Taken extends RunesTaken> = "followers" extends keyof Taken["config"] ? T : NotAKey<"followers", Taken["whose"]>

/** What has no names to check: a variant's name, `false`, a CSS value written whole. `string & {}` is an object to the checker. */
type Nameless = string | number | boolean | null | undefined

/** A Transition end as it's written, each of its names one of `Taken`'s values. */
type CheckedEnd<T, Taken extends RunesTaken> = T extends Nameless
  ? T
  : T extends object
    ? IsWide<T> extends true
      ? T
      : { readonly [N in keyof T]: N extends keyof Taken["values"] ? Taken["values"][N] : NotAValue<N, Taken> }
    : T

/** A transition as it's written, each of its keys its own or the entry of one of `Taken`'s values. */
type CheckedTransition<T, Taken extends RunesTaken> = T extends Nameless
  ? T
  : T extends (...args: infer Args) => infer Gives
    ? (...args: Args) => CheckedTransition<Gives, Taken>
    : T extends object
      ? IsWide<T> extends true
        ? T
        : { readonly [F in keyof T]: F extends TransitionKey ? T[F] : F extends keyof Taken["values"] ? Config.WardicValueTransition | undefined : NotInATransition<F, Taken> }
      : T

/**
 * A target as it's written, each of its names one of `Taken`'s values: what a ward there animates. A
 * name that isn't is the error's text ({@link NotAValue}), where its value was. Read through a
 * function, an accessor's or a dynamic variant's, into what that gives; a variant's name, a list of
 * them, `false` and Animation controls are left as they are, having no names.
 */
type CheckedTarget<T, Taken extends RunesTaken> = T extends Nameless
  ? T
  : T extends (...args: infer Args) => infer Gives
    ? (...args: Args) => CheckedTarget<Gives, Taken>
    : T extends object
      ? T extends ReadonlyArray<unknown> | Config.WardicAnimationControls
        ? T
        : IsWide<T> extends true
          ? T
          : {
              readonly [N in keyof T]: N extends "transition"
                ? CheckedTransition<T[N], Taken>
                : N extends "transitionEnd"
                  ? CheckedEnd<T[N], Taken>
                  : N extends "followers"
                    ? FollowersIn<T[N], Taken>
                    : N extends keyof Taken["values"]
                      ? OrKeyframes<Taken["values"][N]>
                      : NotAValue<N, Taken>
            }
      : T

/** A variants map as it's written, each variant checked as a target is. */
type CheckedVariants<T, Taken extends RunesTaken> = T extends object ? (IsWide<T> extends true ? T : { readonly [Name in keyof T]: CheckedTarget<T[Name], Taken> }) : T

/**
 * A target's keys that aren't a value's name where `Taken` is: its own transition, its Transition
 * end, and a variant's `followers` where its ward times followers.
 */
type TargetOwnKey<Taken extends RunesTaken> = "transition" | "transitionEnd" | ("followers" extends keyof Taken["config"] ? "followers" : never)

/** The names in a map of values `T` that aren't among `Allowed`: none for what has no names, or whose names aren't known. */
type StrayIn<T, Allowed> = T extends Nameless ? never : T extends object ? (IsWide<T> extends true ? never : Exclude<keyof T, Allowed>) : never

/** The keys of a transition `T` that are neither its own nor the entry of one of `Taken`'s values. */
type StrayInTransition<T, Taken extends RunesTaken> = T extends Nameless
  ? never
  : T extends (...args: never) => infer Gives
    ? StrayInTransition<Gives, Taken>
    : StrayIn<T, TransitionKey | keyof Taken["values"]>

/**
 * The names a target `T` has that `Taken`'s ward doesn't animate: among its values, in its
 * Transition end, and among its own transition's entries. Read through a function into what it
 * gives, and each member of a union on its own.
 */
type StrayInTarget<T, Taken extends RunesTaken> = T extends Nameless
  ? never
  : T extends (...args: never) => infer Gives
    ? StrayInTarget<Gives, Taken>
    : T extends ReadonlyArray<unknown> | Config.WardicAnimationControls
      ? never
      :
          | StrayIn<T, keyof Taken["values"] | TargetOwnKey<Taken>>
          | (T extends { readonly transitionEnd?: infer End } ? StrayIn<End, keyof Taken["values"]> : never)
          | (T extends { readonly transition?: infer Own } ? StrayInTransition<Own, Taken> : never)

/** The same of each variant in a variants map. */
type StrayInVariants<T, Taken extends RunesTaken> = T extends object ? (string extends keyof T ? never : { readonly [Name in keyof T]: StrayInTarget<T[Name], Taken> }[keyof T]) : never

/** The names one of a rune's keys that name values has that `Taken`'s ward doesn't animate. None where it fits. */
type Stray<K, T, Taken extends RunesTaken> = K extends TargetKey ? StrayInTarget<T, Taken> : K extends "variants" ? StrayInVariants<T, Taken> : StrayInTransition<T, Taken>

/** One of a rune's keys that name values, written out again with each name checked, the error where a wrong one's value was. */
type Rewritten<K, T, Taken extends RunesTaken> = K extends TargetKey ? CheckedTarget<T, Taken> : K extends "variants" ? CheckedVariants<T, Taken> : CheckedTransition<T, Taken>

/**
 * One of a rune's keys that name values, as it's written, checked by the values `Taken`'s ward
 * animates; `Own` is the key's own type there.
 *
 * - **Where every name fits,** nothing more than `Own` asks: looking the names up is all it costs.
 *   Laid over every key of every rune, written out again, the check cost the checker four times
 *   the work for each ward, and a file of them four times as long.
 * - **Where one doesn't,** the key is written out again with the error where that name's value was
 *   ({@link CheckedTarget}). Unless it's typed as wide as `Own` itself: a rune passed on as a
 *   `Rune`, or a target as a Stage's own type, with no literal behind it, says nothing of which
 *   values it names, and fits by its types alone.
 * - **Where any name goes,** a Subject nothing says anything of, there's no name to look up, and
 *   the key is written out again all the same: it's what tells a transition's entry for a value
 *   from one of its own keys misspelt.
 */
type CheckedValues<K, T, Taken extends RunesTaken, Own> = string extends keyof Taken["values"]
  ? Rewritten<K, T, Taken>
  : [Stray<K, T, Taken>] extends [never]
    ? unknown
    : [Own] extends [T]
      ? unknown
      : Rewritten<K, T, Taken>

/**
 * What a name in a rune's `props` is told that's no prop: where its value was. Three have a way out,
 * and are told it: a handler, a rune's own key, and a class. Anything else is a name no element
 * takes: a misspelling, its content, an attribute only some elements have.
 */
export type NotAProp<Name, Whose extends string> = Name extends `on${string}`
  ? `"${Name}" isn't a prop a rune sets: a rune listens in its ref`
  : Name extends "style" | "ref"
    ? `"${Name}" isn't a prop a rune sets: it's the rune's own key, beside props`
    : Name extends "class"
      ? `"class" isn't a prop a rune sets: mark a state with a data- attribute`
      : `"${Name & string}" isn't a prop ${Whose} sets`

/** What a rune's `props` is told given as an accessor: its values follow a signal, not the object. */
export type PropsNotAnAccessor = "a rune's props is an object as it's written: an accessor goes on a value in it"

/** The names in a `props` `T` that `Own`, the key's own type, doesn't have. None where it has no names. */
type StrayProps<T, Own> = T extends object ? Exclude<keyof T, keyof NonNullable<Own>> : never

/** A `props` as it's written, each of its names one of `Own`'s, or the error's text where its value was. */
type RewrittenProps<T, Own, Whose extends string> = T extends object ? { readonly [N in keyof T]: N extends keyof NonNullable<Own> ? NonNullable<Own>[N] : NotAProp<N, Whose> } : T

/**
 * A rune's `props` as it's written, checked by the names its Environment's `props` has, `Own`: as
 * a target's values are ({@link CheckedValues}), and for its reason. Where every name fits, nothing
 * more than `Own` asks. Where one doesn't, `props` is written out again with the error where that
 * name's value was ({@link NotAProp}): so it's told wherever `props` was written, a constant and what
 * a function gives among them, where the checker's own rule for a name that's extra looks only at an
 * object written in place. An accessor is told apart first: with no names, it passed.
 */
type CheckedProps<T, Own, Whose extends string> = T extends (...args: never) => unknown ? PropsNotAnAccessor : [StrayProps<T, Own>] extends [never] ? unknown : RewrittenProps<T, Own, Whose>

/**
 * A rune as a `createRune` gives it back: the keys it was given, those of `P`'s that are a rune's
 * where `Taken` is, and no others. Its keys are in its type, so a ward can check them
 * ({@link GivenRune}). A key that names values (a target, `variants`, `transition`) keeps what was
 * written, so the ward a rune is later given to knows each value it names: one written for the page
 * fits a Stage's ward when that Subject animates each of them. So does its `subject`, by which that
 * ward knows whose values they are. Every other key is typed as a rune there types it, not as its
 * literal.
 *
 * Two other shapes were tried, and each lost one of the two things a rune written in a constant is
 * for. The literal's own type lost the check inside a key's value: a key a transition doesn't have
 * (`stiffnes`) was part of the type being inferred, so nothing called it extra. The keys alone,
 * inferred as a union, lost an editor's completions: with a rune's keys taken from those written so
 * far, there were no others to offer.
 */
// A key the config has as optional reads as its type `| undefined` (`Config["viewport"]`), which a
// key the rune has isn't: under `exactOptionalPropertyTypes` a ward refused a rune made of one.
export type MadeRune<P, Taken extends RunesTaken> = { readonly [K in keyof P & keyof Taken["config"]]: K extends ValuedKey | "subject" | "tag" ? P[K] : Exclude<Taken["config"][K], undefined> }

/**
 * A config as a `createWard` takes it given, and a `createRune` written: a rune's where `Taken` is,
 * each key `P` has typed by it, and a key that isn't one of its keys the error's text. A rune is
 * checked by the ward that takes it, since a rune's own type holds only the keys it has: one written
 * for another place fits wherever every key it has is taken. A function has no keys, so it's told
 * apart first ({@link NotAConfig}): with none to check, it passed. `& P` there is what `P` is
 * inferred from: by its keys alone, a function was inferred as an empty rune.
 *
 * The values it names are checked the same way, a level down ({@link CheckedTarget}): each name in
 * a target, a variant, a Transition end and a transition's entries is one `Taken`'s ward animates,
 * or the error's text where its value was.
 */
export type GivenRune<P, Taken extends RunesTaken> = P extends (...args: never) => unknown
  ? NotAConfig & P
  : Taken["config"] & {
      // A rune of core's own members (`pipe`), which a spread of one types and never copies, are no keys (#1124).
      readonly [K in keyof P]: K extends CoreRune.ProtoKey
        ? unknown
        : K extends keyof Taken["config"]
        ? K extends ValuedKey
          ? CheckedValues<K, P[K], Taken, Taken["config"][K]>
          : K extends "props"
            ? Taken["config"][K] & CheckedProps<P[K], Taken["config"][K], Taken["whose"]>
            : Taken["config"][K]
        : NotAKey<K, Taken["whose"]>
    }

/**
 * What a bare function is told where a config is taken: by a ward, whose rune is a config or
 * `createRune(fn)`, and by `createRune(config)`, where it's what a function rune reads as once its own
 * config has an error.
 */
export type NotAConfig = "a function isn't a config"

/**
 * One rune as a ward is given it: a config, checked key by key ({@link GivenRune}), a rune of core's by its
 * keys alone (`Rune.make`, `Rune.join`), its `pipe` left out; a function rune
 * as it is where `Taken`'s ward carries one, and what it's told there where it doesn't; a carried one
 * as it is ({@link CarriedRune}), unless it's the page's alone ({@link PageOnly}) and `Taken` isn't the
 * page. Anything that's no object is no rune: it's told the rune it should have been.
 */
export type FitRune<X, Taken extends RunesTaken> = X extends CarriedRune
  ? FitCarried<X, Taken>
  : X extends FunctionRune
    ? Taken["functionRune"] extends true
      ? FitFunctionRune<X, Taken>
      : Taken["functionRune"]
    : X extends CoreRune.Proto<unknown>
      ? GivenRune<CoreRune.KeysOf<X>, Taken>
      : X extends object
        ? GivenRune<X, Taken>
        : RuneIn<Taken>

/**
 * The runes a ward is given, each checked as {@link FitRune}. A rune's type is the keys it has, so
 * one written for another place with a key that's only that place's is an error here that names it.
 */
export type RunesGiven<A extends ReadonlyArray<unknown>, Taken extends RunesTaken> = { readonly [I in keyof A]: FitRune<A[I], Taken> }

/**
 * The runes a ward on the page is given, each checked for the element its own `tag` names (the gap
 * grill's Q22): a tag types the rune it's in. Not one rune by another's, which TypeScript can't do
 * for a `ref` written in place: the list's tag isn't known until each rune is, that `ref` among them,
 * and the `ref` lost its type. While a rune is still being worked out it's any HTML element's, as before.
 */
export type PageRunesGiven<A extends ReadonlyArray<unknown>> = { readonly [I in keyof A]: FitTaggedRune<A[I], OnThePage> }

/**
 * One rune as {@link FitRune} has it, a config checked for the element its own `tag` names where
 * `Taken` is the page ({@link TakenWithTag}), a carried one as it is. What's no rune is told `Taken`'s plain rune: that branch
 * is also what a rune still being worked out, a `ref` alone in it, is typed by, so it names no tag.
 */
export type FitTaggedRune<X, Taken extends RunesTaken> = X extends CarriedRune
  ? FitCarried<X, Taken>
  : X extends FunctionRune
    ? Taken["functionRune"] extends true
      ? FitFunctionRune<X, Taken>
      : Taken["functionRune"]
    : X extends CoreRune.Proto<unknown>
      ? GivenRune<CoreRune.KeysOf<X>, TakenWithTag<Taken, TagIn<X>>>
      : X extends object
        ? GivenRune<X, TakenWithTag<Taken, TagIn<X>>>
        : RuneIn<Taken>

/** A rune where `Taken` is, before any check: its config, or a function rune where its ward carries one. */
export type RuneIn<Taken extends RunesTaken> = Taken["config"] | (Taken["functionRune"] extends true ? FunctionRune : never)

type Make = (ward: RuneWard) => RuneConfig

const isMake = (given: RuneConfig | Make): given is Make => Predicate.isFunction(given)

/**
 * A rune, written apart from the wards that take it.
 *
 * **A rune is made once, for what it describes:** in a module if it depends on nothing, once in a hook
 * if it depends on that hook's state, and by a function, once for each element, if it depends on
 * which element it's on. Never in JSX or in a spread. Runes are what a hook of an app's gives, where
 * the ward is the component's ({@link createWard}): a hook that reads or listens to its own ward gives
 * a function rune, as `dragToClose` below does, rather than making the ward itself.
 *
 * **Given a function of its ward,** it's a rune that listens to the ward it's part of. `make` is a
 * hook's body: it's called once for each ward the rune is given to, as that ward is made and under its
 * owner, with a ward whose events and reads are the finished ward's. So the rune is written once and
 * every ward that takes it has its own run.
 *
 *     const dragToClose = (close: () => void) =>
 *       createRune((sheet) => {
 *         createEffect(sheet.when("dragEnd"), (release) => {
 *           if (release.offset.y > 120) close()
 *         })
 *         return { drag: "y", dragSnapToOrigin: true }
 *       })
 *
 * **Given a config,** it's that config and nothing more, checked where it's written: its keys complete
 * there, a misspelt one is an error there, and a literal needs no `as const`. Its type is the keys it
 * has and no others ({@link MadeRune}). It's how a rune kept in a constant is written, since nothing
 * else checks one there. A rune written in a ward's own call is checked by that call, and a plain
 * object is still a rune.
 *
 *     const lift = createRune({ whileHover: { y: -4 } })
 *     const spring = (stiffness: number) => createRune({ transition: { type: "spring", stiffness, damping: 28 } })
 *
 * **A rune is fixed once made.** Its keys are the ones it has as it's made, and a plain value in it
 * (a target, a transition, its variants) can't change: the object given is frozen, and setting,
 * adding or deleting a key throws. In development the data inside it is frozen too, so changing a
 * value inside a target throws there; a build doesn't ship that walk. What changes is an accessor, a function or a
 * getter, read where the ward reads it (`animate: () => ({ x: x() })`), or a store, whose keys are
 * the ones it has as the rune is made, each read through the store. What depends on the ward itself
 * is a function rune. What's under `custom`, `layoutDependency`, `dragControls` and `subject` is the
 * app's own: the key is fixed, and what's inside it isn't touched.
 *
 * So what every ward that takes it would work out of it is worked out once, here ({@link factsOf}),
 * and a ward of runes made this way reads none of them: a list's rows, a component used many times.
 *
 * **A key is best given by one rune.** A key several of a ward's runes give is merged across them
 * (a target's values joined, a later rune's winning) each time it changes: both its accessors called
 * and their objects merged, where one rune's is read as it is. A ward whose `animate` two runes give
 * retargets several per cent slower for it.
 */
// A tagged config is checked for the element its tag names, on overloads of its own: so an untagged
// one is checked as it was, at what it cost (a tag read through a type parameter of its own cost every
// rune three times its check). Its tag is known before a `ref` written beside it, which is handed that
// element. The untagged config's comes last, whose error is the one told.
//
// A function's untagged overload comes before its tagged one: a function's body is typed under the
// first overload tried, and a `ref` in it, typed under the tagged one before its tag was known, was
// `any` for good. So a function rune's `ref` is handed any HTML element unless it says which.
export function createRune<G extends object>(make: (ward: RuneWard) => GivenRune<G, OnThePage>): FunctionRuneOf<G>
export function createRune<G extends { readonly tag: ElementTag }>(make: (ward: RuneWard) => GivenRune<G, PageTaken<G["tag"]>>): FunctionRuneOf<G>
export function createRune<P extends { readonly tag: ElementTag }>(config: GivenRune<P, PageTaken<P["tag"]>>): CoreRune.Rune<MadeRune<P, PageTaken<P["tag"]>>>
export function createRune<P extends object>(config: GivenRune<P, OnThePage>): CoreRune.Rune<MadeRune<P, OnThePage>>
// Its own signature gives back an object: a rune made of a config keeps what its targets were written as.
export function createRune(given: RuneConfig | Make): object {
  if (isMake(given)) return Object.freeze({ [RUNE]: given })
  return madeRune(given)
}

/**
 * `config` made a rune ({@link createRune}): one of core's (`Rune.make`), so it pipes, fixed, the data
 * inside it too, and what a ward works out of it worked out now and kept with it. Read untracked, as it
 * may be made in a component's body: its getters, and a store's keys, are read for what they are, not
 * followed. A Stage's `createRune` too.
 */
export const madeRune = (config: object): object =>
  untrack(() => {
    // The data inside it frozen in development, as an object given straight to `createWard` is: in
    // a build the rune itself is frozen and its keys fixed, and the walk isn't shipped.
    if (DEV) freezeIfPlain(config)
    const rune = CoreRune.make(fixedRune(config) as object) as Loose
    FACTS.set(rune, factsOf(rune, true))
    return rune
  })

/** Whether `value` is a rune core joined: its parts are the ward's runes, in its place among them. */
const isJoinedRune = (value: unknown): value is object => {
  // Asked of every rune of every ward as it's made: plain checks, as `isFunctionRune`'s are.
  if (!Predicate.isObject(value)) return false
  return CoreRune.isJoined(value)
}

/** `runes`, each one core joined (`Rune.join`) given as its parts in its place: none where none is one. */
export const partsGiven = <R extends ReadonlyArray<unknown>>(runes: R): R => {
  if (!Arr.some(runes, isJoinedRune)) return runes
  return Arr.flatMap(runes, (rune) => {
    if (isJoinedRune(rune)) return CoreRune.partsOf(rune)
    return [rune]
  }) as unknown as R
}

/**
 * Each of `runes` fixed as a ward is made of them ({@link fixedRune}), one `createRune` made as it is:
 * an object given straight to `createWard`, a function rune's config, a list's row's own. A rune core
 * joined is given as its parts, in its place, so a ward reads them as it reads any runes given apart.
 * Frozen, the plain data inside it too, in development alone: a write to one throws there, where an app
 * is made, and a build doesn't pay to freeze a literal for every ward. A rune `createRune` made is
 * frozen in a build too, once. The runes themselves, but for a store or Solid's merged props, which are
 * read through an object of their keys as they are now, in a build as in development.
 */
export const fixedRunes = <R extends ReadonlyArray<unknown>>(given: R): R => {
  const runes = partsGiven(given)
  if (DEV) Arr.forEach(runes, fixInPlace)
  if (!Arr.some(runes, readsThrough)) return runes
  return untrack(() => Arr.map(runes, fixedRune)) as unknown as R
}

/**
 * Keys whose values are the app's own: a rune fixes the key, and leaves what's inside it to the app.
 * `custom` is handed to its variants, `layoutDependency` compared, `dragControls` driven, and a
 * Subject is the app's object.
 */
const KEPT_AS_GIVEN: ReadonlySet<string> = new Set(["custom", "layoutDependency", "dragControls", "subject"])

/** A store, or Solid's merged or omitted props: read through, never frozen. */
const isProxied = (value: unknown): boolean => Predicate.isObject(value) && $PROXY in value

/**
 * A carried rune ({@link CarriedRune}), a Reorder list, a function whose own keys are what it gives: an
 * object or a function (`isObjectKeyword`, where `isObject` is no function). Composed once, here: asked of
 * every rune of every ward as it's made, it makes no `dual` call there.
 */
const isCarried: Predicate.Predicate<unknown> = Predicate.and(Predicate.isObjectKeyword, (value: unknown) => CARRIED in (value as object))

/**
 * A rune read through an object of its keys as they are now: a store, Solid's merged props, or a
 * carried rune, which as itself was taken for a ward's config where it alone gave the ward keys, and a
 * function is no config (the Reorder round's utilities: a group with no motion props of its own).
 */
const readsThrough: Predicate.Predicate<unknown> = Predicate.or(isProxied, isCarried)

/** Plain data a rune holds: an array, or an object of no class, and no store or Solid's merged props. */
const isPlainData = (value: unknown): value is Readonly<Record<string, unknown>> => {
  if (!Predicate.isObject(value)) return false
  if (Predicate.isFunction(value)) return false
  if ($PROXY in value) return false
  if (Array.isArray(value)) return true
  const prototype: unknown = Object.getPrototypeOf(value)
  if (prototype === Object.prototype) return true
  return prototype === null
}

/** `value` frozen, and every piece of plain data under it: a getter's value isn't read. */
const freezeData = (value: unknown): void => {
  if (!isPlainData(value)) return
  if (Object.isFrozen(value)) return
  Object.freeze(value)
  Arr.forEach(Object.values(Object.getOwnPropertyDescriptors(value)), freezeHeld)
}

const freezeHeld = (descriptor: PropertyDescriptor): void => freezeData(descriptor.value)

/** The plain data under each of `rune`'s keys frozen, but for what's the app's own ({@link KEPT_AS_GIVEN}). */
const freezeValues = (rune: Readonly<Record<string, unknown>>): void => {
  Arr.forEach(Object.keys(rune), (key) => {
    if (KEPT_AS_GIVEN.has(key)) return
    const descriptor = Object.getOwnPropertyDescriptor(rune, key)
    if (Predicate.isUndefined(descriptor)) return
    freezeData(descriptor.value)
  })
}

/**
 * `rune` fixed: frozen, and given back. A store or Solid's merged props, which change by their own
 * rules and aren't ours to freeze, and a carried rune, as an object of the keys they have now, frozen,
 * each a getter read through them. An object of a class is given back as it is.
 */
const fixedRune = (rune: unknown): unknown => {
  if (readsThrough(rune)) return keysThrough(rune as Readonly<Record<string, unknown>>)
  if (!isPlainData(rune)) return rune
  if (!Object.isFrozen(rune)) Object.freeze(rune)
  return rune
}

/** The plain data under `rune`'s keys frozen, where it's a plain object: what development checks ({@link freezeValues}). */
const freezeIfPlain = (rune: unknown): void => {
  if (!isPlainData(rune)) return
  freezeValues(rune)
}

/** One of a ward's runes fixed as it's made, where it isn't one {@link createRune} made: frozen where it's plain, the data inside it too. In development ({@link fixedRunes}). */
const fixInPlace = (rune: unknown): void => {
  if (!isPlainData(rune)) return
  if (FACTS.has(rune)) return
  freezeValues(rune)
  if (!Object.isFrozen(rune)) Object.freeze(rune)
}

/** The descriptors of `source`'s keys as they are now, each a getter read through `source` where it's read. */
const descriptorsThrough = (source: Readonly<Record<string, unknown>>): PropertyDescriptorMap => {
  const through: PropertyDescriptorMap = {}
  Arr.forEach(Object.keys(source), (key) => {
    through[key] = { enumerable: true, get: () => source[key] }
  })
  return through
}

/** `source`'s keys as they are now, frozen, each read through `source` where it's read. Called untracked. */
const keysThrough = (source: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> =>
  Object.freeze(Object.defineProperties({}, descriptorsThrough(source)))

/**
 * What a ward works out of one rune of its own, the same for every ward that takes it: worked out
 * once for a rune `createRune` made, and kept with it ({@link FACTS}), and for any other as a ward is
 * made of it.
 */
export interface RuneFacts {
  /** Whether it can be a ward's config as it is, alone ({@link isPlainConfig}): worked out for a rune kept, and `false` for any other, which is asked where it's alone. */
  readonly plain: boolean
  /** Whether it gives the ward a key: one of the ward config's, and not the hooks' own. */
  readonly givesTheWard: boolean
  /**
   * Whether it has to be joined, key by key ({@link joined}): it follows, or times its followers; or
   * its `variants` carry timing, or are an accessor's or a getter's ({@link variantsNeedJoining}).
   */
  readonly joins: boolean
  /** Whether it gives a callback, which the ward calls with what it tells: joined where it's beside another rune. */
  readonly callback: boolean
  /** Which of {@link SEEN}'s keys it gives, a bit for each. */
  readonly seen: number
  /** Its own keys, in the order it has them: the hooks' own among them, which give the ward nothing. */
  readonly keys: ReadonlyArray<string>
  /**
   * What each of {@link keys} is fixed as over another rune's, where this one gives it alone: its
   * value, or its accessor, or {@link ACROSS} for a getter's, read across the runes. Kept for a rune
   * `createRune` made; for any other it's looked up as it's needed ({@link besideOf}).
   */
  readonly fixes: Readonly<Record<string, unknown>> | undefined
}

/** What's fixed for a getter's key: read across the runes, where it's read. */
const ACROSS: unique symbol = Symbol("wardic.rune.across")

/**
 * What's worked out of each rune `createRune` made, held by the rune: the same for every ward made of it.
 *
 * Module state (#460, Q7): a cache held weakly by the rune it's for, so it goes with it.
 */
const FACTS = new WeakMap<object, RuneFacts>()

/**
 * `rune`'s facts ({@link RuneFacts}), worked out of its keys, each read once. Read untracked: a getter
 * read here isn't followed. With `fixes` for a rune that keeps them.
 */
const factsOf = (rune: Loose, kept: boolean): RuneFacts => {
  const keys = Object.keys(rune)
  let fixes: Record<string, unknown> | undefined
  if (kept) fixes = {}
  let seen = 0
  let joins = false
  let callback = false
  let gives = false
  Arr.forEach(keys, (key) => {
    const bit = SEEN_BIT.get(key)
    if (Predicate.isNotUndefined(bit)) seen |= bit
    if (key === "follow") joins = true
    if (key === "followers") joins = true
    // The hooks' own: never the ward's config's.
    if (OWN_KEYS.has(key)) return
    gives = true
    if (key === "variants") {
      if (variantsNeedJoining(rune)) joins = true
    }
    if (CoreRune.isGiven(WORDS, key)) callback = true
    if (Predicate.isNotUndefined(fixes)) fixes[key] = fixOf(rune, key)
  })
  // Whether it's a ward's config alone is asked of a rune kept, as a ward may be made of it alone;
  // of any other it's asked where it is, so it isn't worked out here for every rune of every ward.
  let plain = false
  if (kept) plain = isPlainConfig(rune)
  return { plain, givesTheWard: gives, joins, callback, seen, keys, fixes }
}

/** What's fixed for `key` of `rune` over another rune's, where it alone gives it: its value, or its accessor, or {@link ACROSS} for a getter's. */
const fixOf = (rune: Loose, key: string): unknown => {
  const descriptor = Object.getOwnPropertyDescriptor(rune, key)
  if (Predicate.isUndefined(descriptor)) return ACROSS
  if (Predicate.isNotUndefined(descriptor.get)) return ACROSS
  return descriptor.value
}

/** A rune's facts: kept, for one `createRune` made, or worked out now, as a ward is made of it. */
const factsFor = (rune: Loose): RuneFacts => {
  const kept = FACTS.get(rune)
  if (Predicate.isNotUndefined(kept)) return kept
  return factsOf(rune, false)
}

/** Whether one rune can be a ward's config as it is ({@link isPlainConfig}): kept, for one `createRune` made, or worked out now, untracked. */
export const isPlainRune = (rune: RuneConfig): boolean => {
  const kept = FACTS.get(rune)
  if (Predicate.isNotUndefined(kept)) return kept.plain
  return untrack(() => isPlainConfig(rune))
}

/** Whether `value` is a `createRune(fn)`. */
export const isFunctionRune = (value: unknown): value is FunctionRune => {
  // Asked of every rune of every ward as it's made: plain checks, where `Predicate.hasProperty` is a
  // `dual` call with what it allocates for one (188 bytes a ward of five runes, by a heap profile).
  if (!Predicate.isObject(value)) return false
  return RUNE in value
}

/** `value`'s function: what `createRune(fn)` holds. */
export const functionOf = (value: FunctionRune): ((ward: RuneWard) => RuneConfig) => value[RUNE]

/**
 * The value that carries `api` beside `rune` (the rune-with grill's Q8), by what the rune is: a behaviour, in
 * a new rune of core's carrying it (`Rune.withApi`); a function (a ref carrying its props, a Reorder group) as
 * it is, so it's still called as a ref; a plain rune, a fresh one of core's read through it, so a rune shared
 * between calls is never changed, its keys as they are now, each read live (Q3). Built once, at module load:
 * after {@link isFunctionRune}, which it reads.
 */
const carrierOf: (rune: object) => (api: object) => object = /*#__PURE__*/ Match.type<object>().pipe(
  Match.when(isFunctionRune, (behaviour) => (api: object): object => CoreRune.withApi(behaviour, api)),
  Match.when(Predicate.isFunction, (ref) => (api: object): object => carriedRune(Object.defineProperties(ref, hiddenMembersOf(api)))),
  // A rune of core's is fixed already, and carries any API it has, which core refuses a second of.
  Match.when(CoreRune.isRune, (made) => (api: object): object => CoreRune.withApi(made, api)),
  // Its keys read untracked, as `createRune(config)` reads them: a store's are what they are, not followed.
  Match.orElse((plain) => (api: object): object => CoreRune.withApi(Object.defineProperties({}, untrack(() => descriptorsThrough(plain as Loose))), api)),
)

type Loose = Readonly<Record<string, unknown>>

/** The keys whose values are targets: two objects merge their keys. */
const TARGET_KEYS: ReadonlySet<string> = new Set(["initial", "animate", "exit", "whileHover", "whileTap", "whileFocus", "whileFocusWithin", "whileInView", "whileDrag"])
/**
 * The words a ward's runes join by, each key read and joined by its rule: core's and the page's, from the
 * DOM's declaration. A Stage's ward joins by them too, until its ward is core's.
 */
// #1124's PR 2 (B2): the rules `OBJECT_KEYS` and `AS_GIVEN` held here, core's words' in core and the page's in
// dom. The Stage's own declaration comes with its ward's move (#1125).
const WORDS = DomWords.words
/**
 * The keys the hooks read themselves, which the ward's config never carries. A `ref` is every rune's
 * own: none wins (`refs.ts`). Its `props` are joined name by name, onto the ward's spread (`props.ts`).
 */
const OWN_KEYS: ReadonlySet<string> = new Set(["follow", "show", "followers", "pop", "enter", "popBox", "subject", "ref", "props", "tag", "lifted"])

const isPlain = (value: unknown): value is Loose => Predicate.isObject(value) && !Array.isArray(value) && !Predicate.isFunction(value)

/** A rune's value for `key`: an accessor called, as the ward itself reads one, unless the key takes a callback ({@link WORDS}). */
const read = (config: Loose, key: string): unknown => CoreRune.read(WORDS, config, key)

/** Two targets' values, a later one's winning a key: core's join of a target. */
const mergeObjects = CoreRune.merges.join

/** A variant as its target: a function of `custom` called with it. */
const variantWith = (variant: unknown, custom: unknown): unknown => {
  if (Predicate.isFunction(variant)) return (variant as (custom: unknown) => unknown)(custom)
  return variant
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

/** Whether a variant carries `followers`. */
const hasFollowers = (variant: unknown): boolean => isPlain(variant) && "followers" in variant

/** Whether any variant in `variants` carries `followers`. */
const anyTiming = (variants: unknown): boolean => {
  if (!isPlain(variants)) return false
  return Rec.some(variants, hasFollowers)
}

const variantsWithTiming = (variants: unknown): unknown => {
  if (!anyTiming(variants)) return variants
  return Rec.map(variants as Loose, variantWithTiming)
}

const isLabels = (value: unknown): value is string | ReadonlyArray<string> => Predicate.isString(value) || Array.isArray(value)

/** A follower's own names as targets: each name's variant, a function's called with `custom`, merged in order. */
const targetOf = (labels: string | ReadonlyArray<string>, variants: unknown, custom: unknown): unknown => {
  if (!isPlain(variants)) return undefined
  return Arr.reduce(Arr.ensure(labels), undefined as unknown, (target, name) => mergeObjects(target, variantWith(variants[name], custom)))
}

/** Whether a value written at a target key may name a state: a name, a function, or Animation controls, which can start one. */
const mayNameBy = (value: unknown): boolean => Bool.or(Bool.or(isLabels(value), Predicate.isFunction(value)), AnimationControls.isAnimationControls(value))

/** Whether `rune`'s `key`, as it's written, may name a state ({@link mayNameBy}), or is a getter's, which isn't called here. */
const mayNameAt = (rune: Loose, key: string): boolean => {
  const descriptor = Object.getOwnPropertyDescriptor(rune, key)
  if (Predicate.isUndefined(descriptor)) return false
  if (Predicate.isNotUndefined(descriptor.get)) return true
  return mayNameBy(descriptor.value)
}

/** The keys that give a ward names whatever its targets say: its own `variants`, its `inherit`, or a ward it follows, whose it hands on. */
const NAMES_GIVEN_BY: ReadonlySet<string> = new Set(["variants", "inherit", "follow"])

/**
 * Whether a ward of `rune` may name a state a follower takes: one that sets a key of
 * {@link NAMES_GIVEN_BY}, or at any target key may name one ({@link mayNameAt}). A function rune, and any
 * value that isn't a plain rune, may: neither is read here.
 */
const mayName = (rune: AnyRune): boolean => {
  if (isFunctionRune(rune)) return true
  if (!isPlain(rune)) return true
  if (Iter.some(NAMES_GIVEN_BY, (key) => key in rune)) return true
  return Iter.some(TARGET_KEYS, (key) => mayNameAt(rune, key))
}

/**
 * Whether a ward of `runes` names no state at all, as they're written (the follow grill's Q2): what a ward
 * that follows it is warned of in development. Nothing is read to say so: a function, a getter or a
 * function rune may name one, and isn't called.
 */
export const namesNothing = (runes: ReadonlyArray<AnyRune>): boolean => !Arr.some(runes, mayName)

/** Whether `rune` sets `variants` of its own, as it's written: a function rune's aren't read here. */
const setsVariants = (rune: AnyRune): boolean => {
  if (isFunctionRune(rune)) return false
  if (!isPlain(rune)) return false
  return "variants" in rune
}

/**
 * Whether a ward of `runes` has `variants` of its own, as they're written (the follow grill's Q12): one a
 * follower is warned for, where the ward it follows names no state, since none of its variants can ever be
 * chosen. One with none follows only to leave with its leader (Q12, Q20), and isn't.
 */
export const hasOwnVariants = (runes: ReadonlyArray<AnyRune>): boolean => Arr.some(runes, setsVariants)

/** The gesture keys: a follower keeps its own names in these (the gap grill's Q26). */
const GESTURE_KEYS: ReadonlyArray<string> = ["whileHover", "whileTap", "whileFocus", "whileFocusWithin", "whileInView", "whileDrag"]

/** Whether `key` is a gesture's. */
const isGestureKey = (key: string): boolean => Arr.contains(GESTURE_KEYS, key)

/**
 * Whether `config` names a gesture of its own, as it's written (Q26). A follower that does keeps the
 * name and is a Variant child by its own word (core's `variantChild`): it joins its leader, and hands
 * the name down to followers of its own. One behind an accessor isn't seen here.
 */
const namesGesture = (config: Loose): boolean => Arr.some(GESTURE_KEYS, (key) => isLabels(config[key]))

/** Whether one config alone needs none of the hooks' own work: it can be the ward's config as it is. */
export const isPlainConfig = (config: RuneConfig): boolean => {
  const loose = config as Loose
  if (Iter.some(OWN_KEYS, (key) => key in loose)) return false
  // A getter's variants are read where the ward reads them; a plain object is checked here.
  const descriptor = Object.getOwnPropertyDescriptor(loose, "variants")
  if (Predicate.isUndefined(descriptor)) return true
  if (Predicate.isNotUndefined(descriptor.get)) return false
  return !anyTiming(descriptor.value)
}

/** A config read by its keys alone, each as it reads now: no `in` and no list of its keys is answered by one that's a view. */
export type ReadByKey = Readonly<Record<string, unknown>>

/** What {@link joined} and {@link joinedOver} give: the ward's config, and what the hooks read of the runes themselves. */
export interface Joined {
  /**
   * The ward's config, read where the ward reads it: joined, each key a getter over the runes'; read
   * through ({@link joinedOver}), one of the runes itself, with its `wired` keys to fix over it.
   */
  readonly config: WardConfig
  /** Its `follow`, read once. */
  readonly follow: AnyWard | undefined
  /** Its `show`, read once. */
  readonly show: Accessor<boolean> | undefined
  /** A key's joined value, as the ward would read it now. */
  readonly value: (key: string) => unknown
  /** One of the hooks' own keys (`pop`, `popBox`, `subject`), read once. */
  readonly own: (key: "pop" | "popBox" | "subject" | "lifted") => unknown
  /** Whether any rune gives `key`. */
  readonly has: (key: string) => boolean
  /** Whether it has no entrance (`enter: false`): its `initial` is then one of its wired keys ({@link wiredOf}). */
  readonly unentered: boolean
  /**
   * Whether it's a **Variant child** by its own word: a follower that names a gesture of its own,
   * which keeps the name (the gap grill's Q26). Its ward's internals tell core so (`variantChild`).
   */
  readonly variantChild: boolean
  /**
   * The keys to be read from somewhere other than `config`, for the ward to fix over it (its
   * internals' `fixed`): where `config` is a rune read through as it's written, which gets no getter
   * of its own. What the runes beside it give, and what the ward's wiring reads ({@link wiredOf}).
   * None where the runes were joined, whose config's getters read both ways.
   */
  readonly wired?: Wired | undefined
  /**
   * Its config as its keys read now, an accessor's called: what a ward's Features are found by
   * (`auto.ts`). A joined config, whose getters read that way; a rune read through, read key by key.
   */
  readonly asRead: () => ReadByKey
}

/**
 * A ward's wired keys, each as it's fixed over the ward's config: a function the ward calls for the
 * key's value (how it's read through its wiring, or across its runes), or a rune's own value for it.
 */
export type Wired = Readonly<Record<string, unknown>>

/** What a `show` ward's `animate` and `style` are read through. */
export interface Shown {
  /** `animate`, given what the runes say it is while shown. */
  readonly animate: (shown: unknown) => unknown
  /** `style`, given the runes': how the page hides it. None where there's no style to hide by, on a Stage. */
  readonly style?: ((style: unknown) => unknown) | undefined
  /**
   * Whether an element it's given now enters from its `initial`, whatever `enter: false` said of its
   * first: a presence's ward, once its value came after the page opened or after another. Read where
   * the ward reads its `initial`, as it's made and as an element enters afresh (#414).
   */
  readonly reenters?: (() => boolean) | undefined
  /**
   * `exit` as the ward's own config gives it, given the runes': none, for a ward that comes and goes
   * by a hook. Its exit is that hook's to run; left in its config, a component presence above it ran
   * it too as what's around it left, as a nested presence's child doesn't unless it's told to.
   */
  readonly exit?: ((exit: unknown) => unknown) | undefined
  /**
   * `custom` as the ward reads it, given the runes' own, read when it's called: the one it started to
   * leave with, while it leaves. A presence reads its `custom` as each child leaves (Motion's); a ward
   * that's still there as it leaves would go on reading it, and turn round when the page's changed.
   */
  readonly custom?: ((own: () => unknown) => unknown) | undefined
}

/** No key left out of a joined config: the page's wards. */
const NONE_OMITTED: ReadonlySet<string> = new Set()

/**
 * Whether a rune's `variants` have to be joined ({@link joined}), and can't be read as they're
 * written: they carry timing for its followers, or they're an accessor's or a getter's, where that's
 * found as they're read.
 */
const variantsNeedJoining = (config: Loose): boolean => {
  const descriptor = Object.getOwnPropertyDescriptor(config, "variants")
  if (Predicate.isUndefined(descriptor)) return false
  if (Predicate.isNotUndefined(descriptor.get)) return true
  if (Predicate.isFunction(descriptor.value)) return true
  return anyTiming(descriptor.value)
}

/** Whether `config` gives `key`: one of its own, as its keys are listed, with no list made of them. */
const givenBy = (config: Loose, key: string): boolean => Object.prototype.propertyIsEnumerable.call(config, key)

/**
 * What's fixed over the source for `key`, which `config` gives beside it.
 *
 * Where no rune before it gives the key and it's written plainly, that's the rune's own: its value,
 * or its accessor, called as the ward calls the source's own. Nothing stands between the ward and
 * it: a function for each, read at every read, cost a ward of five runes a microsecond as it
 * mounted. Otherwise it's a function that reads the key across the runes as it's read: one several
 * of them give (a later one wins, objects merge, their `variants` name by name), and a getter's,
 * which is read where the ward reads it and not here. A key across the runes is the runes' own:
 * none of them follows, times its followers or carries timing in its variants, which is all a joined
 * read adds.
 *
 * One rune's `variants` are its own, as written, as any key it alone gives is: merged across the
 * runes with nothing beside them, they were the same object, found by a pass over every rune at each
 * read, which a ward of ten runes paid for a point or two at its Retarget. Ones that are an accessor's,
 * a getter's or carry timing never come here: such a rune is joined.
 *
 * A key a later rune gives too is found as that rune is read, and fixed again, across them.
 */
const besideOf = (runes: ReadonlyArray<Loose>, source: Loose, beside: Record<string, unknown>, config: Loose, facts: RuneFacts, key: string): unknown => {
  if (key in source) return () => acrossIn(runes, key)
  if (key in beside) return () => acrossIn(runes, key)
  // A store is read through an object of its keys' getters (`fixedRunes`), so its keys are getters
  // here: read as the ward reads them, through the store (HY7).
  const fixed = fixedIn(facts, config, key)
  if (fixed === ACROSS) return () => acrossIn(runes, key)
  return fixed
}

/** What's fixed for `key` of `config`: kept in its facts, for a rune `createRune` made, else looked up now. */
const fixedIn = (facts: RuneFacts, config: Loose, key: string): unknown => {
  const fixes = facts.fixes
  if (Predicate.isUndefined(fixes)) return fixOf(config, key)
  return fixes[key]
}

/** Runes that need no joining: `source`, the first that gives the ward a key, and all of them, which the rest of what they give is read across. */
export interface ReadThrough {
  readonly source: RuneConfig
  readonly configs: ReadonlyArray<RuneConfig>
  /**
   * What the runes beside the source give the ward, to fix over the source's own ({@link besideOf}):
   * a key's value, an accessor of it, or a function that reads it across the runes. None where they
   * give it nothing: a list's row, a ward with a `show` and one rune more.
   */
  readonly beside: Record<string, unknown> | undefined
  /** Which of {@link SEEN}'s keys any of the runes gives, a bit for each. */
  readonly seen: number
}

/**
 * Keys only some wards' runes give, each with work of the hooks' own behind it: a rune's `props`
 * and `ref`, a ward's `subject`, a twin's `layoutId`, the `animate` a presence takes a ward by, a
 * ward's `show` and `enter`, and its Subject's `tag`. The pass that reads a ward's runes notes which it saw ({@link ReadThrough.seen}), so each needn't
 * be looked for across the runes again: a pass apiece, for every ward, most with none of them.
 */
export const SEEN = { props: 1, ref: 2, subject: 4, layoutId: 8, animate: 16, show: 32, enter: 64, exit: 128, tag: 256 } as const
const SEEN_BIT: ReadonlyMap<string, number> = new Map(Object.entries(SEEN))

/** What one pass over a ward's runes has found so far ({@link readThroughOf}). */
interface Reading {
  source: Loose | undefined
  beside: Record<string, unknown> | undefined
  seen: number
  /** One of them has to be joined, key by key. */
  joined: boolean
  /** Whether each so far is one `createRune` made, whose facts are kept: the answer for them all can be kept too. */
  made: boolean
}

/**
 * What runes `createRune` made are read through as, given together in this order: the same for every
 * ward made of them, so kept, a step a rune ({@link readThroughOf}). `known` once it's been worked out;
 * `through` is then the answer, none where they're joined.
 */
interface Combined {
  known: boolean
  through: ReadThrough | undefined
  readonly next: WeakMap<object, Combined>
}

/**
 * The answers for runes `createRune` made, by the runes in the order they're given, from the first.
 *
 * Module state (#460, Q7): a cache held weakly by the runes it's for, so it goes with them.
 */
const COMBINED = new WeakMap<object, Combined>()

/** The step for `configs` from `at` on, made as it's first asked for; none where one isn't a rune `createRune` made. */
const combinedAt = (configs: ReadonlyArray<object>, at: number, steps: WeakMap<object, Combined>): Combined | undefined => {
  const rune = configs[at] as object
  if (!FACTS.has(rune)) return undefined
  let step = steps.get(rune)
  if (Predicate.isUndefined(step)) {
    step = { known: false, through: undefined, next: new WeakMap() }
    steps.set(rune, step)
  }
  if (at === configs.length - 1) return step
  return combinedAt(configs, at + 1, step.next)
}

/**
 * `configs` as runes read through as they're written ({@link joinedOver}), when they can be: one
 * gives the ward a key, and none has to be joined key by key ({@link joined}). A list's row
 * (`{ show }`, the row's own runes, and where it popped), a ward of one rune, a ward of several.
 *
 * A rune has to be joined that follows, or times its followers, whose names and timing are
 * resolved as each key is read; whose `variants` carry timing, or are an accessor's or a getter's
 * ({@link variantsNeedJoining}); or that gives a
 * callback beside the source. What's fixed over a config is a function the ward calls for a key's
 * value, and a callback's value is the function itself, which the ward calls with what it tells:
 * fixed that way, `onUpdate` was asked for and never told (HY5). A callback of the source's own is
 * the ward's as it's written.
 *
 * In one pass over the runes, each one's facts read once ({@link readRune}): kept with a rune
 * `createRune` made, and worked out for any other. Where every rune is one `createRune` made, the
 * answer is the same each time they're given together in that order, and kept too ({@link COMBINED}):
 * a component that makes its ward of runes kept in constants works none of it out again.
 */
export const readThroughOf = (configs: ReadonlyArray<RuneConfig>): ReadThrough | undefined => {
  const step = combinedAt(configs, 0, COMBINED)
  if (Predicate.isUndefined(step)) return untrack(() => readAll(configs))
  if (step.known) return step.through
  const through = readAll(configs)
  step.through = through
  step.known = true
  return through
}

/** {@link readThroughOf}, worked out: one pass over `configs`. */
const readAll = (configs: ReadonlyArray<RuneConfig>): ReadThrough | undefined => {
  const runes = configs as ReadonlyArray<Loose>
  const reading: Reading = { source: undefined, beside: undefined, seen: 0, joined: false, made: true }
  Arr.forEach(runes, (config) => readRune(reading, runes, config))
  if (reading.joined) return undefined
  const source = reading.source
  if (Predicate.isUndefined(source)) return undefined
  return { source, configs, beside: reading.beside, seen: reading.seen }
}

/** Where what's beside the source is kept, made at the first key there. */
const besideIn = (reading: Reading): Record<string, unknown> => {
  const made = reading.beside
  if (Predicate.isNotUndefined(made)) return made
  const beside: Record<string, unknown> = {}
  reading.beside = beside
  return beside
}

/**
 * One rune, by its facts ({@link readThroughOf}): whether it has to be joined, whether it's the
 * source, the first to give the ward a key, and what it gives beside the source.
 */
const readRune = (reading: Reading, runes: ReadonlyArray<Loose>, config: Loose): void => {
  if (reading.joined) return
  const facts = factsFor(config)
  reading.seen |= facts.seen
  if (facts.joins) {
    reading.joined = true
    return
  }
  if (!facts.givesTheWard) return
  const source = reading.source
  if (Predicate.isUndefined(source)) {
    reading.source = config
    return
  }
  if (facts.callback) {
    reading.joined = true
    return
  }
  const beside = besideIn(reading)
  Arr.forEach(facts.keys, (key) => {
    // The hooks' own give the ward nothing.
    if (OWN_KEYS.has(key)) return
    beside[key] = besideOf(runes, source, beside, config, facts, key)
  })
}

/** What a rune read through is viewed over, for its keys as they read ({@link Joined.asRead}): every answer is the view's. */
const NO_KEYS: ReadByKey = {}

/**
 * One plain rune's keys as its ward reads them, an accessor's as its result: what {@link Joined.asRead}
 * is for runes that are joined, for a rune that's its ward's config as it is.
 */
export const asReadOf = (config: RuneConfig): ReadByKey => new Proxy(NO_KEYS, { get: (_none, key) => read(config as Loose, key as string) })

/**
 * The keys a ward's wiring reads, each as how it's read through that wiring: `initial` where the
 * ward has no entrance, `animate`, and `exit`, `custom` and `style` where the wiring has one for it
 * and, for the first two, a rune gives the key (`has`). The one set, for a joined config's getters
 * and for a rune read through.
 */
export const wiredOf = (wiring: Shown | undefined, unentered: boolean, value: (key: string) => unknown, has: (key: string) => boolean): Wired => {
  const wired: Record<string, () => unknown> = {}
  // No entrance: none, so it starts at its `animate`; its own `initial` for an element that enters afresh later.
  if (unentered) {
    wired["initial"] = () => {
      if (Predicate.isUndefined(wiring)) return false
      if (Predicate.isUndefined(wiring.reenters)) return false
      if (wiring.reenters()) return value("initial")
      return false
    }
  }
  if (Predicate.isUndefined(wiring)) return wired
  wired["animate"] = () => wiring.animate(value("animate"))
  const hidden = wiring.exit
  if (Predicate.isNotUndefined(hidden) && has("exit")) wired["exit"] = () => hidden(value("exit"))
  const kept = wiring.custom
  if (Predicate.isNotUndefined(kept) && has("custom")) wired["custom"] = () => kept(() => value("custom"))
  const styled = wiring.style
  if (Predicate.isNotUndefined(styled)) wired["style"] = () => styled(value("style"))
  return wired
}

/**
 * Runes as a ward's config with no key joined: what {@link joined} gives for them, where none of
 * them needs it ({@link readThroughOf}). The config is one of the runes itself, the first that
 * gives the ward a key, read as a ward reads any config. Whatever else is to be read from somewhere
 * other than that rune is handed back (`wired`) for the ward to fix over it, its own way to read a
 * key from elsewhere: a key another rune gives, read across them all as joined; a key the ward's
 * wiring reads. So nothing is copied, no getter is made, and no rune is an object's prototype: one
 * over each rune was tried first, and a ward's reads of its config cost more through it than the
 * join had (`docs/research/hooks-first-probe.md`, *The trims*).
 */
export const joinedOver = ({ source, configs, beside, seen }: ReadThrough, shown: (runes: Joined) => Shown | undefined): Joined => {
  const loose = configs as ReadonlyArray<Loose>
  const first = source as Loose
  const own = (key: string): unknown => acrossIn(loose, key)
  const has = (key: string): boolean => Arr.some(loose, (config) => givenBy(config, key))
  // A key of the ward's that no rune beside the source gives is the source's own, read straight
  // from it: a list's row, whose other runes give keys of the hooks' own alone.
  const value = (key: string): unknown => {
    if (OWN_KEYS.has(key)) return own(key)
    if (Predicate.isUndefined(beside)) return read(first, key)
    if (Object.hasOwn(beside, key)) return own(key)
    return read(first, key)
  }
  // Made when it's asked for: only a ward whose Features are found by its config asks. A key fixed
  // over the source reads as it's fixed, as a joined config's getter does. Over an object with no
  // keys, not over the rune: a view must answer a frozen object's key with that object's own value,
  // and a frozen rune's accessor reads as its result.
  const asRead = (): ReadByKey =>
    new Proxy(NO_KEYS, {
      get: (_rune, key) => {
        const wired = self.wired
        if (Predicate.isUndefined(wired)) return value(key as string)
        if (!Object.hasOwn(wired, key)) return value(key as string)
        // As the ward reads what's fixed: a value, or a function called for it.
        const fixed = wired[key as string]
        if (Predicate.isFunction(fixed)) return (fixed as () => unknown)()
        return fixed
      },
    })
  // Its `enter` and its `show`, looked for across the runes only where one of them gives it.
  let enter: unknown
  if ((seen & SEEN.enter) !== 0) enter = own("enter")
  const unentered = enter === false
  let show: Accessor<boolean> | undefined
  if ((seen & SEEN.show) !== 0) show = own("show") as Accessor<boolean> | undefined
  // One record, its `wired` said once its wiring is known: what reads it later reads this one.
  const self: { -readonly [K in keyof Joined]: Joined[K] } = { config: source as WardConfig, follow: undefined, show, value, own, has, unentered, variantChild: false, asRead }
  const wiring = shown(self)
  // No wiring of its own, and an entrance: what's fixed over it is what the runes beside the source
  // give, as it is. A ward of several runes with no `show`, most of them.
  if (Predicate.isUndefined(wiring) && !unentered) {
    self.wired = beside
    return self
  }
  self.wired = { ...beside, ...wiredOf(wiring, unentered, value, has) }
  return self
}

/** What a `show`'s wiring gives a ward's `style`, where it gives one. */
const styleOfShown = (shown: Shown): Shown["style"] => shown.style

/** `key` across `runes`, a later one winning, objects merged where the key takes them: how a ward's config reads a key that several runes give (core's join, by {@link WORDS}). */
const acrossIn = (runes: ReadonlyArray<Loose>, key: string): unknown => CoreRune.across(WORDS, runes, key)

/**
 * `configs` as one ward's config. Each key is a getter that reads the runes' as the ward reads it, so
 * a rune's accessor or getter is tracked there, and nothing is read before the ward asks. `omitted`
 * are keys its ward doesn't take, though the hooks still read them: a Stage ward's `exit`.
 */
export const joined = (configs: ReadonlyArray<RuneConfig>, shown: (runes: Joined) => Shown | undefined, omitted: ReadonlySet<string> = NONE_OMITTED): Joined => {
  const loose = configs as ReadonlyArray<Loose>
  const keys = new Set<string>(Arr.flatMap(loose, (config) => Object.keys(config)))

  /** `key` across the runes, a later one winning, objects merged where the key takes them. */
  const across = (key: string): unknown => acrossIn(loose, key)

  const follow = across("follow") as AnyWard | undefined
  const show = across("show") as Accessor<boolean> | undefined
  const following = Predicate.isNotUndefined(follow)
  // A follower that names a gesture of its own keeps the name, and is a Variant child by its own word (Q26).
  const variantChild = following && Arr.some(loose, namesGesture)

  // A leader that names its states and has no `variants` needs none to be followed: every hook ward
  // carries its variants (`HOOK_TOLD`, the follow grill's Q1).
  const variants = (): unknown => variantsWithTiming(across("variants"))
  /** A target key's value: a follower's own names resolved against its variants, but a gesture's, which it keeps (Q26). */
  const target = (key: string): unknown => {
    const value = across(key)
    if (following && isLabels(value) && !isGestureKey(key)) return targetOf(value, variants(), across("custom"))
    return value
  }

  const value = (key: string): unknown => {
    if (key === "variants") return variants()
    if (key === "transition") return withTiming(across("transition"), across("followers"))
    if (TARGET_KEYS.has(key)) return target(key)
    return across(key)
  }

  const config: Record<string, unknown> = {}
  // No entrance: its Starting style is its `animate`, though its `initial` is still read above.
  const unentered = across("enter") === false
  const self: Joined = { config: config as WardConfig, follow, show, value, own: across, has: (key) => keys.has(key), unentered, variantChild, asRead: () => config }
  const wiring = shown(self)
  if (keys.has("followers")) keys.add("transition")
  if (unentered) keys.add("initial")
  const styled = UndefinedOr.map(wiring, styleOfShown)
  if (Predicate.isNotUndefined(wiring)) keys.add("animate")
  if (Predicate.isNotUndefined(styled)) keys.add("style")
  // The keys its wiring reads are read through it; every other, as the runes give it.
  const wired = wiredOf(wiring, unentered, value, self.has)
  Iter.forEach(keys, (key) => {
    if (OWN_KEYS.has(key)) return
    if (omitted.has(key)) return
    let get = (): unknown => value(key)
    if (Object.hasOwn(wired, key)) get = wired[key] as () => unknown
    Object.defineProperty(config, key, { get, enumerable: true })
  })
  return self
}
