/**
 * What the hooks keep of a ward they made (probe: hooks-first): one record a ward, on the ward's own
 * state, read by the members every ward shares.
 *
 * A ward was given each of those members as a property of its own, twelve to a ward, by whichever
 * hook made it: `mounted`, `shown` and `exiting`, its six reads, and its own `when`, `next` and
 * `each`. They're now on the prototype every client ward has (`shareMembers`, `ward.tsx`), each a
 * getter over this record, so a ward carries nothing for them and what's never read is never made.
 *
 * A ward with no state of its own has no record and keeps them as its own properties, as every
 * ward did: a server's, and a Stage's.
 *
 * @module
 */
import type * as Feature from "@wardic/dom/unstable/Feature"
import * as Predicate from "effect/Predicate"
import type { Accessor, Owner } from "solid-js"
import { hooksOf, keepForHooks, keepsState } from "../ward.tsx"
import type { AutoFeature } from "./auto.ts"
import type { Ready, ShowState, Takeable, Watched } from "./ward.ts"

/** A ward with no `show` that no presence has taken: on the page, and shown. */
export const ALWAYS: Accessor<boolean> = () => true

/** One of a ward's `when`, `next`, `each` and `on`, as the hooks give it: `on`'s with the function it calls. */
export type Listening = (event: string, fn?: (value: unknown) => void) => unknown

/** What the hooks keep of one ward. Every field is there from the start, so every record has one shape. */
export interface Kept {
  /** Whether its element belongs on the page. */
  mounted: Accessor<boolean>
  /** Whether it's shown. */
  shown: Accessor<boolean>
  /** `exiting`, made at its first read. */
  exiting: Accessor<boolean> | undefined
  /** How it asks for a Feature as one is first used: none for a ward with no Features of its own (a Reorder's row). */
  ask: ((name: AutoFeature) => void) | undefined
  /** Its own Features, with `ask`. */
  instance: Feature.InstanceFeatures | undefined
  /** The owner it was made under: what a read or its readiness makes later goes under it. */
  owner: Owner | null
  /** Its own `when`, made at its first read; `next`, `each` and `on` the same. */
  when: Listening | undefined
  next: Listening | undefined
  each: Listening | undefined
  on: Listening | undefined
  /** Its readiness, made the first time `"ready"` is asked for. */
  ready: Ready | undefined
  /** What a presence takes it by, once: for a ward one may take. */
  take: Takeable | undefined
  /** Its `hold`, made at its first read. */
  hold: (() => () => void) | undefined
  /** Brings its exits up to date, where they're told. */
  exits: (() => void) | undefined
  /** Its `show`'s state, where it has one. */
  show: ShowState | undefined
  /** Whether the next element it's given enters afresh, from its `initial`: said by the presence that took it. */
  fresh: boolean
  /** What it hears of its child's leave from the presence it was made under, where it was (`watchedUnder`). */
  watched: Watched | undefined
}

/**
 * What the hooks keep of `ward`, one with a state of its own: none for a ward they didn't make, or for one
 * core's ward runs, which keeps its own.
 */
// #1124's PR 4: a hooks ward on core's ward has no `wardWith` state to keep this by.
export const keptFor = (ward: object): Kept | undefined => {
  if (!keepsState(ward)) return undefined
  return hooksOf(ward) as Kept | undefined
}

/** What the hooks keep of `ward`, one with a state of its own: begun here the first time, for a ward they're making. */
export const keptOf = (ward: object): Kept => {
  const known = keptFor(ward)
  if (Predicate.isNotUndefined(known)) return known
  const kept: Kept = {
    mounted: ALWAYS,
    shown: ALWAYS,
    exiting: undefined,
    ask: undefined,
    instance: undefined,
    owner: null,
    when: undefined,
    next: undefined,
    each: undefined,
    on: undefined,
    ready: undefined,
    take: undefined,
    hold: undefined,
    exits: undefined,
    show: undefined,
    fresh: false,
    watched: undefined,
  }
  keepForHooks(ward, kept)
  return kept
}
