/**
 * A scene's lists, wards first (the Stage API rethink's Q6, Q14, Q30): `createWards(list, ...runes)` and
 * `createPresence(ward, value)` with the page's arguments, their Subjects given by the Stage where a
 * page's `<For>` renders them.
 *
 *     const rows = createWards(crates, placed, { exit: EXIT })
 *     stage.attachEach(rows, (row) => row.item, { parent: shelf })
 *
 *     const shown = createPresence(swaps, () => props.shape)
 *     stage.attach(() => SHAPES[shown()], swaps, { parent: shapes })
 *
 * - **A list's rows are made as they're attached:** each a scene's ward of its own (`scene.ts`), with its
 *   `stage()`, attached to its Subject under its row's owner, so its attach ends as the row goes. Before
 *   the attach it has no rows.
 * - **A presence is one ward (Q30):** a `show` the presence gives it, on while the value asked for is the
 *   one on show; once its exit has landed, the value on show becomes the one asked for, and it's shown
 *   again. Its Subject is an accessor over what `createPresence` returns, so the next value's Subject
 *   starts as the ward did.
 *
 * Apart from `scene.ts`, so a scene with no list carries none of the lists' code (Q11: no feature to give).
 *
 * @module
 */
import * as Arr from "effect/Array"
import { constUndefined } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createEffect, createSignal, getObserver, untrack } from "solid-js"
import type { RunesTaken } from "./rune.ts"
import { type AttachingRows, createSceneWard, internalOf, type OnAScene, ROWS, type SceneWard, type ToldBy } from "./scene.ts"
import type { OnAStage, OnAStageOf, StageRowWard } from "./stage.ts"
import type { HookWardOf } from "./ward.ts"
import { hookWardsOf, type Row, type RowRunesGiven, type WardsSource, type WardsValue } from "./wards.ts"

/** Type-only: the runes a list's rows were made of, so the line that attaches them checks them by their Subject (Q9). */
declare const ROW_RUNES: unique symbol

/** Where a row's rune carries its Subject to what makes its ward: never a key of the ward's. */
const CARRIED: unique symbol = Symbol("wardic.scene.rowSubject")

const NOT_A_WARD = "createPresence(ward, value): give it a ward `createWard` made, with no `show` of its own."
const ROWS_ATTACHED_TWICE = "attachEach(rows, subjectOf): these rows are attached already. A list's rows are attached once, each to its own Subject."
const NO_ROWS: ReadonlyArray<never> = []

/** A list's rows in a scene: each a ward with its Stage, once the list is attached; none before. */
export type SceneRows<T, A extends ReadonlyArray<unknown>, St> = Accessor<ReadonlyArray<StageRowWard<T> & { readonly stage: Accessor<St | undefined> }>> & { readonly [ROW_RUNES]?: A }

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

/** `createPresence(ward, value)` in a scene (Q14): the value on show, the last one until its exit has landed. */
export type ScenePresenceOf = <T, A extends ReadonlyArray<unknown>, St>(ward: SceneWard<A, St>, value: Accessor<T>) => Accessor<NonNullable<T> | undefined>

/** Whether `rune` is what carries a row's Subject to its ward's maker. */
const carries = (rune: object): rune is { readonly [CARRIED]: unknown } => CARRIED in rune

/**
 * `createWards(list, ...runes)` in a scene: its rows' wards once `stage.attachEach(rows, (row) => subject)`
 * has given each its Subject, and none before.
 */
export const createSceneWards = (source: unknown, ...runes: ReadonlyArray<unknown>): object => {
  // What's running as it's made, which reads its rows as they are (Q24, as a ward's binding is read).
  const maker = getObserver()
  const [followed, write] = createSignal(0, { ownedWrite: true })
  let real: Accessor<ReadonlyArray<unknown>> | undefined
  const rows = (): ReadonlyArray<unknown> => {
    if (Predicate.isNull(maker) || getObserver() !== maker) followed()
    return UndefinedOr.match(real, { onUndefined: () => NO_ROWS, onDefined: (list) => list() })
  }
  const attach: AttachingRows = (subjectOf, attachOne) => {
    if (Predicate.isNotUndefined(real)) throw new Error(ROWS_ATTACHED_TWICE)
    // A row's ward: a scene's, of the row's runes, attached to the Subject its row carries, under the row's owner.
    const make = ((...given: ReadonlyArray<object>) => {
      const ward = createSceneWard(...Arr.filter(given, (rune) => !carries(rune)))
      Arr.forEach(Arr.filter(given, carries), (rune) => attachOne(rune[CARRIED], ward))
      return ward
    }) as unknown as HookWardOf
    const createWards = hookWardsOf<OnAStage>(make, constUndefined) as unknown as (source: unknown, ...runes: ReadonlyArray<unknown>) => Accessor<ReadonlyArray<unknown>>
    real = createWards(source, (row: Row<unknown>) => ({ [CARRIED]: (subjectOf as (row: Row<unknown>) => unknown)(row) }), ...runes)
    write(1)
  }
  // eslint-disable-next-line solid/reactivity -- an accessor, handed on to be read where it's followed
  return Object.defineProperty(rows, ROWS, { value: attach })
}

/** Whether `value` is something to show: `undefined`, `null` and `false` show nothing, as on the page. */
const present = (value: unknown): boolean => Predicate.isNotNullish(value) && value !== false

/**
 * `createPresence(ward, value)` in a scene: `ward` shows one value at a time, the last one's Subject gone
 * before the next one's enters. What it returns is the value on show, for the ward's Subject to follow:
 * `stage.attach(() => SHAPES[shown()], ward)`. Call it before the ward is attached.
 */
export const createScenePresence = (<T,>(ward: object, value: Accessor<T>): Accessor<T | undefined> => {
  const internal = internalOf(ward)
  if (Predicate.isUndefined(internal)) throw new Error(NOT_A_WARD)
  // The value on show: the one asked for as it's made, and the next once the last one's exit has landed.
  const [shown, setShown] = createSignal<unknown>(untrack(value))
  // Its `show`, the presence's own: on while the value asked for is the one on show, and is something.
  internal.add({
    show: () => {
      const asked = value()
      return present(asked) && Object.is(asked, shown())
    },
  } as never)
  const taken = ward as { readonly mounted: Accessor<boolean>; readonly stage: Accessor<unknown> }
  createEffect(
    () => {
      // Its Stage read too: whether it's on show is its `show`'s to say once its runes have joined, as it's attached.
      taken.stage()
      return { asked: value(), on: taken.mounted() }
    },
    ({ asked, on }) => {
      // Off show, its exit landed (or nothing was on show): the value asked for is on show from now.
      if (!on) setShown(() => asked)
    },
  )
  return () => {
    const now = shown()
    if (!present(now)) return undefined
    return now as T
  }
}) as unknown as ScenePresenceOf
