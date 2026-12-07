/**
 * A three.js Stage, wards first (the Stage API rethink's Q2, Q5, Q10, Q29, Q41): what an element's `ref`
 * takes, `attach`, and its scene, camera and canvas.
 *
 * ```tsx
 * function Scene() {
 *   const vase = createWard({ whileHover: { y: 0.12 } })
 *   const stage = createStage({ renderer: () => new WebGLRenderer({ antialias: true }), scene, camera })
 *   stage.attach(piece, vase)
 *   return <div class="viewport" ref={stage} />
 * }
 * ```
 *
 * - **`stage.attach(subject, ward, options?)`** is the only way a ward gets its Subject: at once, until
 *   the owner it's called under ends, and it returns nothing. One Subject a ward and one ward a Subject;
 *   the Subject may be an accessor, which the ward follows.
 * - **Coming and going.** A ward with a `show` has its Subject hidden (`visible = false`) once its exit has
 *   landed, and shown again as it comes back: never as it's attached, and never as its component ends, so a
 *   Subject that never leaves is never touched. Given `parent`, its Subject joins that object while it's on
 *   show and leaves once its exit has landed, and `dispose: true` then disposes its geometries and materials.
 * - **On a server** it attaches nothing.
 *
 * Its loop, its input and its canvas are `@wardic/three/solid`'s `createStage`'s until that entry is deleted.
 *
 * @module
 */
import { type AdoptOptions, createStage as createThreeStage, type StageFeature, type StageOptions, type ThreeStage as RoundStage } from "@wardic/three/solid"
import { isServer } from "@solidjs/web"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createEffect, DEV, untrack } from "solid-js"
import type { Camera, Object3D } from "three"
import { attachRows, type AttachStage, attachWard, comesAndGoes, type SceneRef, type WardFor } from "../hooks/scene.ts"
import type { RowsFor } from "../hooks/scene-lists.ts"
import type { Row } from "../hooks/wards.ts"
import type { StageDrag, StageSubject } from "../stage.ts"

/** Where an attached Subject sits in the scene (Q3, Q5). */
export interface AttachOptions {
  /** The object its Subject joins while it's on show, and leaves once its exit has landed. Without it, the scene's graph is left alone, and a Subject that goes is hidden. */
  readonly parent?: Object3D | undefined
  /** Dispose its geometries and materials, and its descendants', once it has left. */
  readonly dispose?: boolean | undefined
}

/** `stage.attach` (Q2, Q9): a ward to its Subject, its runes checked by that Subject. */
export type AttachOf = <S extends StageSubject, A extends ReadonlyArray<unknown>>(subject: S | Accessor<S | undefined>, ward: WardFor<A, S, ThreeStage>, options?: AttachOptions) => void

/**
 * `stage.attachEach` (Q6, Q38): a list's rows, each row's ward to the Subject `subjectOf` gives for it, their
 * runes checked by that Subject. Each row is attached as it's made, and its attach ends as the row goes.
 */
export type AttachEachOf = <T, S extends StageSubject, A extends ReadonlyArray<unknown>>(rows: RowsFor<T, A, S, ThreeStage>, subjectOf: (row: Row<T>) => S, options?: AttachOptions) => void

/** A three.js Stage, wards first (Q10): what an element's `ref` takes, `attach`, and its scene, camera and canvas. */
export interface ThreeStage {
  /** Mount the renderer's canvas in `element`, kept sized: give the Stage to an element's `ref`. */
  (element: HTMLElement): void
  /** Attach a ward to its Subject. */
  readonly attach: AttachOf
  /** Attach a list's rows, each to its own Subject. */
  readonly attachEach: AttachEachOf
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
  "[wardic] stage.attach(subject, ward): this Subject is in no scene, so nothing draws it. Add it to the Stage's scene first, or say where it joins: `stage.attach(subject, ward, { parent })`."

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

/**
 * A ward's Subject hidden once its exit has landed, and shown again as it comes back (Q5, Q29): `visible`
 * written at those two moments alone, on the Subject it has then. A ward on show from the start writes
 * nothing; one hidden from the start is hidden at once.
 */
const hiding = (ward: { readonly mounted: Accessor<boolean> }, given: unknown): void => {
  const hidden = new WeakSet<object>()
  createEffect(
    () => ward.mounted(),
    (mounted) => {
      const subject = subjectNow(given)
      if (!isObject3D(subject)) return
      if (!mounted) {
        subject.visible = false
        hidden.add(subject)
        return
      }
      if (hidden.delete(subject)) subject.visible = true
    },
  )
}

/** What a wards-first Stage reads of its scene: the scene, its camera now and its canvas. */
export interface Viewing {
  readonly scene: () => Object3D | undefined
  readonly camera: () => Camera | undefined
  readonly canvas: () => HTMLCanvasElement | undefined
}

/** `made`, one of `@wardic/three/solid`'s Stages, wards first: `attach`, and its scene, camera and canvas. */
export const wardsFirst = <M extends Pick<RoundStage, "member">>(made: M, viewing: Viewing): M & Pick<ThreeStage, "attach" | "attachEach" | "scene" | "camera" | "canvas"> => {
  const attach = (subject: unknown, ward: unknown, options?: AttachOptions): void => {
    // A server's Stage runs nothing: its wards stay as they were made.
    if (isServer) return
    attachWard(made as unknown as AttachStage, subject, ward, joiningOf(made, options))
    // With nowhere to join, a Subject that goes is hidden, where it is.
    if (!joins(options) && comesAndGoes(ward)) hiding(ward as { readonly mounted: Accessor<boolean> }, subject)
    if (DEV) checkInScene(subjectNow(subject), viewing.scene(), options)
  }
  const attachEach = (rows: unknown, subjectOf: (row: never) => unknown, options?: AttachOptions): void => {
    if (isServer) return
    // Each row's ward by the Stage's own attach, where its row is made: what joins it and what hides it are a ward's.
    attachRows(rows, subjectOf, (subject, ward) => attach(subject, ward, options))
  }
  return Object.assign(made, { attach: attach as AttachOf, attachEach: attachEach as AttachEachOf, scene: viewing.scene, camera: viewing.camera, canvas: viewing.canvas })
}

/** Whether `subject` is `ancestor` or below it in three's graph: what a grip inside its row is told by, with no drag's code. */
const within = (subject: object, ancestor: object): boolean => {
  if (subject === ancestor) return true
  const parent = (subject as { readonly parent?: object | null }).parent
  if (Predicate.isNullish(parent)) return false
  return within(parent, ancestor)
}

/**
 * A Stage's drag whose code is fetched the first time a ward that drags is attached (Q11): its watch
 * starts once the chunk has arrived, a moment after the attach. Given last, so a drag given up front
 * (`features: [stageDrag]`) is the Stage's, from its first frame.
 */
const dragOnFirstUse: StageFeature = {
  drag: ({ runtime, view }) =>
    UndefinedOr.map(view, (given): StageDrag => {
      let loaded: StageDrag | undefined
      let loading: Promise<StageDrag> | undefined
      const load = (): Promise<StageDrag> => {
        if (Predicate.isNotUndefined(loading)) return loading
        const fetched = import("./drag.ts").then((chunk) => {
          const made = chunk.dragOf(runtime, given)
          loaded = made
          return made
        })
        loading = fetched
        return fetched
      }
      return {
        // A Stage's ward starts its watch at once (`runSync`): the wait for the chunk is a fiber of the watch's own Scope.
        watch: (subject, config, handlers) => Effect.asVoid(Effect.forkScoped(Effect.flatMap(Effect.promise(load), (drag) => drag.watch(subject, config, handlers)))),
        hitOf: (down) => UndefinedOr.map(loaded, (drag) => drag.hitOf(down)),
        within,
      }
    }),
}

/** `given` features with the drag fetched on first use last: one given up front is found first. */
export const withDragOnFirstUse = (given: ReadonlyArray<StageFeature<object>> | undefined): ReadonlyArray<StageFeature<object>> =>
  Arr.append(UndefinedOr.match(given, { onUndefined: (): ReadonlyArray<StageFeature<object>> => [], onDefined: (features) => features }), dragOnFirstUse)

/** The camera now: one given, or the one a function gives. */
export const cameraNow = (camera: Camera | (() => Camera)): Camera => {
  if (Predicate.isFunction(camera)) return (camera as () => Camera)()
  return camera
}

/**
 * A Stage that runs `options.scene` for its owner, wards first: make it in a component's body, give it to
 * an element's `ref`, and `attach` each ward to its Subject. See the module.
 */
export const createStage = (options: StageOptions | AdoptOptions): ThreeStage => {
  const features = withDragOnFirstUse(options.features)
  if ("wardic" in options) return wardsFirst(createThreeStage({ ...options, features }) as RoundStage, { scene: () => undefined, camera: () => undefined, canvas: () => undefined }) as unknown as ThreeStage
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
  const made = createThreeStage({ ...options, renderer: rendering(options.renderer), features }) as RoundStage
  return wardsFirst(made, {
    scene: () => options.scene,
    camera: () => untrack(() => cameraNow(options.camera)),
    canvas: () => canvas,
  }) as unknown as ThreeStage
}
