/**
 * A three.js Stage, wards first (the Stage API rethink's Q2, Q5, Q10, Q29, Q41): what an element's `ref`
 * takes, `attach`, and its scene, camera and canvas.
 *
 * ```tsx
 * function Scene() {
 *   const vase = createWard({ whileHover: { y: 0.12 } })
 *   const stage = createStage({ renderer: () => new WebGLRenderer({ antialias: true }), scene, camera })
 *   stage.attach(vase, piece)
 *   return <div class="viewport" ref={stage} />
 * }
 * ```
 *
 * - **`stage.attach(ward, subject, options?)`** is the only way a ward gets its Subject: at once, until
 *   the owner it's called under ends, and it returns nothing. One Subject a ward and one ward a Subject;
 *   the Subject may be an accessor, which the ward follows.
 * - **`stage.attach(rows, (row) => subject, options?)`** attaches a list's rows, each to the Subject the
 *   function gives for it: one call, what's attached first, for a ward and for rows (the owner's choice
 *   after the build's check-in, in place of a method of its rows' own).
 * - **Coming and going.** A ward with a `show` has its Subject hidden (`visible = false`) once its exit has
 *   landed, and shown again as it comes back: never as it's attached, and never as its component ends, so a
 *   Subject that never leaves is never touched. Given `parent`, its Subject joins that object while it's on
 *   show and leaves once its exit has landed, and `dispose: true` then disposes its geometries and materials.
 * - **On a server** it attaches nothing, and its component hydrates: what a Stage and an attach make in a
 *   browser takes none of its component's hydration ids, a server having made none of it (`withOwnIds`).
 *
 * Its loop, its input and its canvas are `@wardic/three/solid`'s `createStage`'s until that entry is deleted.
 *
 * @module
 */
import { type AdoptOptions, createStage as createThreeStage, type StageOptions, type ThreeStage as RoundStage } from "@wardic/three/solid"
import { isServer } from "@solidjs/web"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createEffect, DEV, untrack } from "solid-js"
import type { Camera, Object3D } from "three"
import { attachRows, type AttachStage, attachWard, comesAndGoes, isRows, type SceneRef, type SceneWard, type WardFor } from "../hooks/scene.ts"
import type { RowsFor, SceneRows } from "../hooks/scene-lists.ts"
import { ON_SHOW } from "../hooks/stage.ts"
import type { Row } from "../hooks/wards.ts"
import { CLIENT_ONLY, withOwnIds } from "../solid-reactivity.ts"
import type { StageSubject } from "../stage.ts"

/** Where an attached Subject sits in the scene (Q3, Q5). */
export interface AttachOptions {
  /** The object its Subject joins while it's on show, and leaves once its exit has landed. Without it, the scene's graph is left alone, and a Subject that goes is hidden. */
  readonly parent?: Object3D | undefined
  /** Dispose its geometries and materials, and its descendants', once it has left. */
  readonly dispose?: boolean | undefined
}

/** What `attach` is told where it's given neither a ward nor a list's rows: where what's attached was. */
type NotAttached = "attach takes a ward `createWard` made, or the rows `createWards` gave"

/**
 * What's attached, checked by the Subject `S` it's given (Q9, Q26): a list's rows as rows are, a ward as a
 * ward is. A name `S` doesn't take is that name's text in its place, so the error is on what's attached.
 */
type Attached<X, S> =
  X extends SceneRows<infer T, infer A extends ReadonlyArray<unknown>, ThreeStage>
    ? RowsFor<T, A, S, ThreeStage>
    : X extends SceneWard<infer A extends ReadonlyArray<unknown>, ThreeStage>
      ? WardFor<A, S, ThreeStage>
      : NotAttached

/** Where what's attached goes: for a list's rows, a function of the row giving its Subject; for a ward, its Subject or an accessor of it. */
type SubjectFor<X, S> = X extends SceneRows<infer T, ReadonlyArray<unknown>, ThreeStage> ? (row: Row<T>) => S : S | Accessor<S | undefined>

/**
 * `stage.attach` (Q2, Q6, Q9): a ward to its Subject, or a list's rows each to its own, what's attached
 * first. One signature, not an overload each: TypeScript reports only the last overload's error, which
 * blamed a list's Subject for a name its rows took. A row is typed by the rows written before it.
 */
export type AttachOf = <S extends StageSubject, X>(attached: X & Attached<X, S>, subject: SubjectFor<X, S>, options?: AttachOptions) => void

/** A three.js Stage, wards first (Q10): what an element's `ref` takes, `attach`, and its scene, camera and canvas. */
export interface ThreeStage {
  /** Mount the renderer's canvas in `element`, kept sized: give the Stage to an element's `ref`. */
  (element: HTMLElement): void
  /** Attach a ward to its Subject, or a list's rows each to its own. */
  readonly attach: AttachOf
  /** Draw a frame under `frameloop: "demand"`: the scene changed in a way Wardic didn't. */
  readonly invalidate: () => void
  /** The runtime, for code outside Solid. */
  readonly wardic: RoundStage["wardic"]
  /** The scene it draws: none on a Stage adopting a runtime. */
  readonly scene: () => Object3D | undefined
  /** The camera it draws with now: none on a Stage adopting a runtime. */
  readonly camera: () => Camera | undefined
  /** Its canvas, once its renderer is made. */
  readonly canvas: () => HTMLCanvasElement | undefined
}

const NOT_IN_A_SCENE =
  "[wardic] stage.attach(ward, subject): this Subject is in no scene, so nothing draws it. Add it to the Stage's scene first, or say where it joins: `stage.attach(ward, subject, { parent })`."

/** Whether `value` is an object in three's graph: what joins a scene and can be hidden. */
const isObject3D = (value: unknown): value is Object3D => Predicate.isObject(value) && (value as { readonly isObject3D?: unknown }).isObject3D === true

/** The Subject `given` is now: itself, or what its accessor gives. */
const subjectNow = (given: unknown): unknown => {
  if (Predicate.isFunction(given)) return untrack(given as () => unknown)
  return given
}

/** The object at the top of `object`'s graph. */
const rootOf = (object: Object3D): Object3D => {
  if (Predicate.isNull(object.parent)) return object
  return rootOf(object.parent)
}

/** In development: what's said of a Subject attached in no scene with nowhere to join. A camera draws from outside one. */
const checkInScene = (subject: unknown, scene: Object3D | undefined, options: AttachOptions | undefined): void => {
  if (!isObject3D(subject) || Predicate.isUndefined(scene)) return
  if ((subject as { readonly isCamera?: unknown }).isCamera === true) return
  if (Predicate.isNotUndefined(UndefinedOr.map(options, (given) => given.parent))) return
  if (rootOf(subject) !== scene) console.warn(NOT_IN_A_SCENE)
}

/** Whether `options` say where the Subject joins the scene, or that it's disposed as it leaves it. */
const joins = (options: AttachOptions | undefined): options is AttachOptions =>
  UndefinedOr.match(options, { onUndefined: () => false, onDefined: (given) => Predicate.isNotUndefined(given.parent) || given.dispose === true })

/** What joins a Subject to the scene while it's on show and takes it out after (Q5): none where `options` name no `parent` and no `dispose`. */
const joiningOf = (stage: Pick<RoundStage, "member">, options: AttachOptions | undefined): ReadonlyArray<SceneRef<AttachStage>> => {
  if (!joins(options)) return []
  return [stage.member(options).ref as unknown as SceneRef<AttachStage>]
}

/** `subject` hidden, and kept as one this attach hid: what it shows again as it comes back. */
const hide = (subject: unknown, hidden: WeakSet<object>): void => {
  if (!isObject3D(subject)) return
  subject.visible = false
  hidden.add(subject)
}

/**
 * A ward's Subject hidden once it's off show, its exit landed, and shown again as it comes back (Q5,
 * Q29): `visible` written at those two moments alone. It follows the Subject the ward has on show: one
 * that's there no more is hidden, a presence's last value's as the next one's takes its place too, and
 * one it hid is shown as it's back. A ward on show from the start writes nothing, one off show from the
 * start has its Subject hidden at once, and nothing is written as its owner ends.
 */
const hiding = (ward: { readonly [ON_SHOW]: Accessor<object | undefined> }, given: unknown): void => {
  const hidden = new WeakSet<object>()
  let last: object | undefined
  // What it has on show, read as the effect is made: off show from the start, its Subject is hidden now.
  if (Predicate.isUndefined(untrack(ward[ON_SHOW]))) hide(subjectNow(given), hidden)
  createEffect(
    () => ward[ON_SHOW](),
    (now) => {
      if (last !== now) hide(last, hidden)
      last = now
      if (Predicate.isNotUndefined(now) && hidden.delete(now) && isObject3D(now)) now.visible = true
    },
    CLIENT_ONLY,
  )
}

/** What a wards-first Stage reads of its scene: the scene, its camera now and its canvas. */
export interface Viewing {
  readonly scene: () => Object3D | undefined
  readonly camera: () => Camera | undefined
  readonly canvas: () => HTMLCanvasElement | undefined
}

/** `made`, one of `@wardic/three/solid`'s Stages, wards first: `attach`, and its scene, camera and canvas. */
export const wardsFirst = <M extends Pick<RoundStage, "member">>(made: M, viewing: Viewing): M & Pick<ThreeStage, "attach" | "scene" | "camera" | "canvas"> => {
  /** One ward to its Subject. */
  const attachOne = (ward: unknown, subject: unknown, options: AttachOptions | undefined): void => {
    attachWard(made as unknown as AttachStage, ward, subject, joiningOf(made, options))
    // With nowhere to join, a Subject that goes is hidden, where it is.
    if (!joins(options) && comesAndGoes(ward)) hiding(ward as { readonly [ON_SHOW]: Accessor<object | undefined> }, subject)
    if (DEV) checkInScene(subjectNow(subject), viewing.scene(), options)
  }
  const attach = (attached: unknown, subject: unknown, options?: AttachOptions): void => {
    // A server's Stage runs nothing: its wards stay as they were made.
    if (isServer) return
    // So what an attach makes takes none of its component's hydration ids, a server having made none of it.
    withOwnIds(() => {
      // A list's rows: each row's ward as one is, where its row is made, so what joins it and what hides it are a ward's.
      if (isRows(attached)) return attachRows(attached, subject as (row: never) => unknown, (ward, each) => attachOne(ward, each, options))
      attachOne(attached, subject, options)
    })
  }
  return Object.assign(made, { attach: attach as AttachOf, scene: viewing.scene, camera: viewing.camera, canvas: viewing.canvas })
}

/** The camera now: one given, or the one a function gives. */
export const cameraNow = (camera: Camera | (() => Camera)): Camera => {
  if (Predicate.isFunction(camera)) return (camera as () => Camera)()
  return camera
}

/**
 * `@wardic/three/solid`'s Stage for `options`. In a browser it's made under an owner of its own hydration
 * ids, as an attach is: its wait for the page to settle is an effect, and a server's Stage, which runs
 * nothing, makes none.
 */
const stageFor = (options: StageOptions | AdoptOptions): RoundStage => {
  if (isServer) return createThreeStage(options) as RoundStage
  return withOwnIds(() => createThreeStage(options) as RoundStage)
}

/**
 * A Stage that runs `options.scene` for its owner, wards first: make it in a component's body, give it to
 * an element's `ref`, and `attach` each ward to its Subject. See the module.
 */
export const createStage = (options: StageOptions | AdoptOptions): ThreeStage => {
  if ("wardic" in options) return wardsFirst(stageFor(options), { scene: () => undefined, camera: () => undefined, canvas: () => undefined }) as unknown as ThreeStage
  let canvas: HTMLCanvasElement | undefined
  /** The renderer, its canvas kept for `canvas()`. */
  const rendering = (given: StageOptions["renderer"]): StageOptions["renderer"] => {
    if (!Predicate.isFunction(given)) {
      canvas = given.domElement
      return given
    }
    return () => {
      const made = given()
      canvas = made.domElement
      return made
    }
  }
  const made = stageFor({ ...options, renderer: rendering(options.renderer) })
  return wardsFirst(made, {
    scene: () => options.scene,
    camera: () => untrack(() => cameraNow(options.camera)),
    canvas: () => canvas,
  }) as unknown as ThreeStage
}
