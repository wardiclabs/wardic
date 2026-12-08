/**
 * A scene's lists, wards first (the Stage API rethink's Q6, Q14, Q30): `createWards(list, ...runes)` and
 * `createPresence(ward, value)` with the page's arguments, their Subjects given by the Stage where a
 * page's `<For>` renders them.
 *
 *     const rows = createWards(crates, placed, { exit: EXIT })
 *     stage.attach(rows, (row) => row.item, { parent: shelf })
 *
 *     const shown = createPresence(swaps, () => props.shape)
 *     stage.attach(swaps, () => SHAPES[shown()], { parent: shapes })
 *
 * - **A list's rows are made as they're attached:** each a scene's ward of its own (`scene.ts`), with its
 *   `stage()`, attached to its Subject under its row's owner, so its attach ends as the row goes. Before
 *   the attach it has no rows.
 * - **A presence is one ward (Q30):** a `show` the presence gives it, on while the value asked for is the
 *   one on show; once its exit has landed, the value on show becomes the one asked for, and it's shown
 *   again. The value on show is derived, from the value asked for and the count of its ward's exits that
 *   have landed, so nothing writes it. Its Subject is an accessor over what `createPresence` returns, so
 *   the next value's Subject starts as the ward did. A value made again under its `key` is the same
 *   value: the latest under it is on show, and nothing leaves.
 *
 * Apart from `scene.ts`, so a scene with no list carries none of the lists' code (Q11: no feature to give).
 *
 * @module
 */
import * as Arr from "effect/Array"
import { constUndefined, identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createMemo, createSignal, DEV, onCleanup } from "solid-js"
import type { RunesTaken } from "./rune.ts"
import { misuse } from "../diagnostics.ts"
import type { StageSubject } from "../stage.ts"
import { type AttachingRows, createSceneWard, followedButByMaker, internalOf, type OnAScene, ROWS, type SceneWard, type ToldBy, type WardFor } from "./scene.ts"
import type { OnAStage, OnAStageOf, StageRowWard } from "./stage.ts"
import type { HookWardOf } from "./ward.ts"
import { hookWardsOf, isShown, type PresenceSource, type Row, type RowDragsGiven, type RowRunesGiven, type WardsSource, type WardsValue } from "./wards.ts"

/** Type-only: the runes a list's rows were made of, so the line that attaches them checks them by their Subject (Q9). */
declare const ROW_RUNES: unique symbol

/** Where a row's rune carries its Subject to what makes its ward: never a key of the ward's. */
const CARRIED: unique symbol = Symbol("wardic.scene.rowSubject")

const NOT_A_WARD = "createPresence(ward, value): give it a ward `createWard` made."
const HAS_SHOW =
  "createPresence(ward, value): this ward has a `show` of its own, or a presence has taken it already. A presence shows its ward itself: give it one made with no `show`, once."
const PRESENCE_AFTER_ATTACH =
  "createPresence(ward, value): this ward is attached already. Call it before `stage.attach`, so the ward's Subject can follow the value on show: `stage.attach(ward, () => subjectOf(shown()))`."
const ROWS_ATTACHED_TWICE = "attach(rows, subjectOf): these rows are attached already. A list's rows are attached once at a time, each to its own Subject."
const NO_ROWS: ReadonlyArray<never> = []

/** A list's rows in a scene: each a ward with its Stage, and the mark of one that drags where its runes give a `drag`, once the list is attached; none before. */
export type SceneRows<T, A extends ReadonlyArray<unknown>, St> = Accessor<ReadonlyArray<StageRowWard<T> & { readonly stage: Accessor<St | undefined> } & RowDragsGiven<A>>> & {
  readonly [ROW_RUNES]?: A
}

/** `createWards(list, ...runes)` in a scene (Q14): the page's arguments, its rows' runes checked as ones written alone. */
export type SceneWardsOf<St> = <T, A extends ReadonlyArray<unknown>>(
  source: Accessor<ReadonlyArray<T>> | WardsSource<T> | WardsValue<T>,
  ...runes: RowRunesGiven<T, A, OnAScene<OnAStage, St>>
) => SceneRows<T, A, St>

/** What a row's rune `X` is told by `Taken`: a function of the row's by the rune it gives, any other as a ward's own is. */
type ToldByRow<X, Taken extends RunesTaken> = X extends (row: never) => infer Gives ? ToldBy<Gives, Taken> : ToldBy<X, Taken>

/** What the rows' runes `A` are told by `Taken`, each one's together: nothing where every name is taken. */
type ToldOfRows<A extends ReadonlyArray<unknown>, Taken extends RunesTaken> = { readonly [I in keyof A]: ToldByRow<A[I], Taken> }[number]

/**
 * Rows as the line that attaches them to `S` takes them (Q9, Q26): the text of a name their Subject
 * doesn't take in the rows' place, so the error on that line is that text; any other misfit by the runes'
 * own check.
 */
export type RowsFor<T, A extends ReadonlyArray<unknown>, S, St> = SceneRows<T, A, St> &
  ([ToldOfRows<A, OnAScene<OnAStageOf<S>, St>>] extends [never] ? { readonly [ROW_RUNES]?: RowRunesGiven<T, A, OnAScene<OnAStageOf<S>, St>> } : ToldOfRows<A, OnAScene<OnAStageOf<S>, St>>)

/** What `attach` is told where it's given neither a ward nor a list's rows: where what's attached was. */
type NotAttached = "attach takes a ward `createWard` made, or the rows `createWards` gave"

/**
 * What's attached, checked by the Subject `S` it's given (Q9, Q26): a list's rows as rows are, a ward as a
 * ward is. A name `S` doesn't take is that name's text in its place, so the error is on what's attached.
 */
export type Attached<X, S, St> =
  X extends SceneRows<infer T, infer A extends ReadonlyArray<unknown>, St> ? RowsFor<T, A, S, St> : X extends SceneWard<infer A extends ReadonlyArray<unknown>, St> ? WardFor<A, S, St> : NotAttached

/** Where what's attached goes: for a list's rows, a function of the row giving its Subject; for a ward, its Subject or an accessor of it. */
export type SubjectFor<X, S, St> = X extends SceneRows<infer T, ReadonlyArray<unknown>, St> ? (row: Row<T>) => S : S | Accessor<S | undefined>

/**
 * A Stage's `attach` (Q2, Q6, Q9), typed by its Environment's Stage `St` and its own options `O`: a ward to
 * its Subject, or a list's rows each to its own, what's attached first. One signature, not an overload
 * each: TypeScript reports only the last overload's error, which blamed a list's Subject for a name its
 * rows took. A row is typed by the rows written before it.
 */
export type SceneAttachOf<St, O> = <S extends StageSubject, X>(attached: X & Attached<X, S, St>, subject: SubjectFor<X, S, St>, options?: O) => void

/** `createPresence(ward, value)` in a scene (Q14): the page's arguments, a value or `{ value, key }`; the value on show, the last one until its exit has landed. */
export type ScenePresenceOf = <T, A extends ReadonlyArray<unknown>, St>(ward: SceneWard<A, St>, source: Accessor<T> | PresenceSource<T>) => Accessor<NonNullable<T> | undefined>

/** Whether `rune` is what carries a row's Subject to its ward's maker. */
const carries = (rune: object): rune is { readonly [CARRIED]: unknown } => CARRIED in rune

/**
 * `createWards(list, ...runes)` in a scene: its rows' wards once `stage.attach(rows, (row) => subject)`
 * has given each its Subject, and none before, nor once that attach has ended.
 */
export const createSceneWards = (source: unknown, ...runes: ReadonlyArray<unknown>): object => {
  // Its attach: followed by what reads its rows, but for what it was made in (Q24, as a ward's binding is).
  const attached = followedButByMaker()
  let real: Accessor<ReadonlyArray<unknown>> | undefined
  const rows = (): ReadonlyArray<unknown> => {
    attached.follow()
    return UndefinedOr.match(real, { onUndefined: () => NO_ROWS, onDefined: (list) => list() })
  }
  const attach: AttachingRows = (subjectOf, attachOne) => {
    // Coded in development alone, as a scene's misuses are (`scene.ts`).
    if (DEV && Predicate.isNotUndefined(real)) throw misuse("WARDIC_WARD_ATTACHED_TWICE", ROWS_ATTACHED_TWICE)
    if (Predicate.isNotUndefined(real)) throw new Error(ROWS_ATTACHED_TWICE)
    // A row's ward: a scene's, of the row's runes, attached to the Subject its row carries, under the row's owner.
    const make = ((...given: ReadonlyArray<object>) => {
      const ward = createSceneWard(...Arr.filter(given, (rune) => !carries(rune)))
      Arr.forEach(Arr.filter(given, carries), (rune) => attachOne(ward, rune[CARRIED]))
      return ward
    }) as unknown as HookWardOf
    const createWards = hookWardsOf<OnAStage>(make, constUndefined) as unknown as (source: unknown, ...runes: ReadonlyArray<unknown>) => Accessor<ReadonlyArray<unknown>>
    real = createWards(source, (row: Row<unknown>) => ({ [CARRIED]: (subjectOf as (row: Row<unknown>) => unknown)(row) }), ...runes)
    attached.changed()
    // Its end, with the owner it was attached under: its rows went with that, and it can be attached again.
    onCleanup(() => {
      real = undefined
      attached.changed()
    })
  }
  // eslint-disable-next-line solid/reactivity -- an accessor, handed on to be read where it's followed
  return Object.defineProperty(rows, ROWS, { value: attach })
}

/** A presence's source as its value and what a value is matched by: the value itself where it gives no `key`. */
const sourceOf = <T,>(source: Accessor<T> | PresenceSource<T>): { readonly value: Accessor<T>; readonly keyOf: (value: unknown) => unknown } => {
  if (Predicate.isFunction(source)) return { value: source, keyOf: identity }
  return { value: source.value, keyOf: UndefinedOr.match(source.key, { onUndefined: () => identity, onDefined: (key) => key as (value: unknown) => unknown }) }
}

/**
 * `createPresence(ward, value)` in a scene: `ward` shows one value at a time, the last one's Subject gone
 * before the next one's enters. What it returns is the value on show, for the ward's Subject to follow:
 * `stage.attach(ward, () => SHAPES[shown()])`. Call it before the ward is attached, on a ward with no
 * `show` of its own, once.
 */
export const createScenePresence = (<T,>(ward: object, source: Accessor<T> | PresenceSource<T>): Accessor<T | undefined> => {
  const internal = internalOf(ward)
  if (DEV && Predicate.isUndefined(internal)) throw misuse("WARDIC_NOT_A_SCENE_WARD", NOT_A_WARD)
  if (Predicate.isUndefined(internal)) throw new Error(NOT_A_WARD)
  if (DEV && internal.comesAndGoes()) throw misuse("WARDIC_PRESENCE_WARD_HAS_SHOW", HAS_SHOW)
  if (internal.comesAndGoes()) throw new Error(HAS_SHOW)
  if (DEV && Predicate.isNotUndefined(internal.now())) throw misuse("WARDIC_PRESENCE_AFTER_ATTACH", PRESENCE_AFTER_ATTACH)
  if (Predicate.isNotUndefined(internal.now())) throw new Error(PRESENCE_AFTER_ATTACH)
  const { value, keyOf } = sourceOf(source)
  /** Whether `a` and `b` are one value: each something to show, under one key. */
  const same = (a: unknown, b: unknown): boolean => isShown(a) && isShown(b) && Object.is(keyOf(a), keyOf(b))
  const taken = ward as { readonly stage: Accessor<unknown> }
  // Its ward's leaves that have ended, counted: written as the ward is told it's gone, in the write that
  // lands its exit, so what's on show and whether it's shown change together, in one flush.
  const [landed, setLanded] = createSignal(0)
  internal.onGone(() => void setLanded((count) => count + 1))
  // The value on show, derived: the one asked for, but while another is on its ward's Subject, that one,
  // held from the change (`since`, the exits landed by then) until an exit lands after it.
  const held = createMemo<Held>(
    (last) => {
      const asked = value()
      const exits = landed()
      // Nothing to wait for: none on show yet, the one on show asked for again under its key, or no Subject to leave.
      if (Predicate.isUndefined(last) || !isShown(last.value) || same(asked, last.value) || Predicate.isUndefined(taken.stage())) return { value: asked, since: undefined }
      const since = UndefinedOr.match(last.since, { onUndefined: () => exits, onDefined: identity })
      if (exits > since) return { value: asked, since: undefined }
      return { value: last.value, since }
    },
    { equals: (a, b) => Object.is(a.value, b.value) && a.since === b.since },
  )
  // Its `show`, the presence's own: on while the value asked for is the one on show.
  internal.add({ show: () => same(value(), held().value) } as never)
  return () => {
    const now = held().value
    if (!isShown(now)) return undefined
    return now as T
  }
}) as unknown as ScenePresenceOf

/** A presence's value on show, and where its hold began: the exits landed by then, none while it's the one asked for. */
interface Held {
  readonly value: unknown
  readonly since: number | undefined
}
