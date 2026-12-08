/**
 * `createStage` (ADR-0073 decisions 11–13): a Stage that runs a three.js scene for its owner. It's the
 * `Stage` the hooks under a `<WardicStage>` find (`ward(mesh, config)`, `createFrameEffect`, the sensors),
 * and the ref that mounts and sizes the renderer's canvas:
 *
 * ```tsx
 * const stage = createStage({ renderer: () => new WebGLRenderer({ antialias: true }), scene, camera })
 * <WardicStage value={stage}>
 *   <div class="viewport" ref={stage} />
 *   <Crate />
 * </WardicStage>
 * ```
 *
 * - **Its Host loop:** `renderer.setAnimationLoop`, the scene's raycast, then Wardic's frame, then the
 *   render. With `frameloop: "demand"`, it renders only when something moves, or after `invalidate()`.
 *   A render that throws is reported once until one draws, and the loop goes on.
 * - **Given as a ref,** an element mounts `renderer.domElement` and keeps it sized: `setSize`, and a
 *   perspective camera's `aspect`. `resize: false` leaves the size to the app.
 * - **`renderer`** is an instance, in client-only code, or a factory the browser calls once the page has
 *   settled. `{ wardic: made }` adopts a runtime made outside Solid, whose maker pumps its frames.
 * - **On a server** it does nothing: its ref renders nothing, and the hooks under it animate nothing.
 * - **It ends with its owner:** each exit still in flight lands, and the loop, the input and the runtime
 *   stop, though a landing throws; the renderer, scene and camera stay the app's.
 *
 * @module
 */
// #885's PR 1 (ADR-0073, *Amendment (#885)*, Q2–Q4).
import { isServer } from "@solidjs/web"
import * as InputFeed from "@wardic/core/InputFeed"
import type * as InputSource from "@wardic/core/InputSource"
import * as Report from "@wardic/core/unstable/Report"
import { type Stage, type StageDrag, type StageGraph, type StageMembers, stageMembersOf, type StageWard, stageWard, type StageWardEnvironment } from "@wardic/solid"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import { constUndefined, constVoid } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Atom from "effect/reactivity/Atom"
import * as UndefinedOr from "effect/UndefinedOr"
import { onCleanup, onSettled, untrack } from "solid-js"
import type { Camera, Object3D } from "three"
import * as ThreeColours from "../ThreeColours.ts"
import type { MembersOf, StageFeature, StageView } from "./feature.ts"
import * as ThreeInput from "../ThreeInput.ts"
import * as ThreeValues from "../ThreeValues.ts"
import * as WardicThree from "../WardicThree.ts"
import { memberOf, type ThreeStageMembers } from "./stage-member.ts"
import { DEV } from "@wardic/three/internal/dev"
import { standInsOn } from "./missing-members.ts"

/** What a Stage needs of a renderer: three's `WebGLRenderer` and `WebGPURenderer` both have it. */
export interface RendererLike {
  readonly domElement: HTMLCanvasElement
  readonly setSize: (width: number, height: number, updateStyle?: boolean) => void
  readonly setAnimationLoop: (callback: ((time: number) => void) | null) => unknown
  readonly render: (scene: Object3D, camera: Camera) => unknown
}

/** A Stage's options: the scene it draws, its camera, its renderer, its features, and the runtime's own options. */
export interface StageOptions<Features extends ReadonlyArray<StageFeature<object>> = ReadonlyArray<StageFeature<object>>> extends Omit<WardicThree.Options, "canvas" | "camera" | "scene" | "now"> {
  /** The scene it draws and a pointer hits. */
  readonly scene: Object3D
  /** The camera it draws with, or a function giving the one active now. */
  readonly camera: Camera | (() => Camera)
  /** The renderer, or a function making it, which the browser calls once the page has settled. */
  readonly renderer: RendererLike | (() => RendererLike)
  /** `"always"` renders every frame; `"demand"`, only when something moves, or after `invalidate()`. */
  readonly frameloop?: "always" | "demand" | undefined
  /** `false` leaves the canvas's size to the app. */
  readonly resize?: boolean | undefined
  /** What it does beyond a ward's motion, each its code only where it's given: `stageDrag`, `stageBatches`, `stageLists`. */
  readonly features?: Features | undefined
}

/** A Stage over a runtime made outside Solid: its maker pumps its frames and draws. */
export interface AdoptOptions<Features extends ReadonlyArray<StageFeature<object>> = ReadonlyArray<StageFeature<object>>> {
  readonly wardic: WardicThree.WardicThree
  /** Its features: `stageBatches`, `stageLists`; `stageDrag` drags nothing with no view of its own. */
  readonly features?: Features | undefined
}

/** A three.js Stage, whatever its features: the `Stage` the hooks find, its members, the ref that mounts its canvas, and its own calls. */
export interface ThreeStageBase extends Stage, StageMembers, ThreeStageMembers {
  /** Mount the renderer's canvas in `element`, kept sized: give the Stage to an element's `ref`. */
  (element: HTMLElement): void
  /** Draw a frame under `frameloop: "demand"`: the scene changed in a way Wardic didn't. */
  readonly invalidate: () => void
  /** The runtime, for code outside Solid: `stage.wardic.batch(…)`, `stage.wardic.hover(…)`. */
  readonly wardic: WardicThree.WardicThree | undefined
}

/**
 * A three.js Stage, with the members its features add, `Members` (the Stage round's Q19): every Stage's
 * `createWard` and `createFrameEffect`, and `stageLists`' `createWards` and `createPresence` where it was
 * given them. A component that takes a Stage says which it needs: `ThreeStage<StageListMembers>`.
 */
export type ThreeStage<Members = unknown> = ThreeStageBase & Members

/** Whether `value` is one of a scene's Subjects: an `Object3D` or a `Material`, by three's flags. */
export const isThreeSubject = (value: unknown): boolean =>
  Predicate.isObject(value) && ((value as { readonly isObject3D?: unknown }).isObject3D === true || (value as { readonly isMaterial?: unknown }).isMaterial === true)

/**
 * An `InputSource` the Stage's hooks can watch before its canvas is made (a renderer made once the page
 * has settled): each feed connects to the scene's input as it's attached. Internal; exported for its test.
 */
export const lateInput = (): { readonly source: InputSource.InputSource["Service"]; readonly attach: (source: InputSource.InputSource["Service"]) => void } => {
  let real: InputSource.InputSource["Service"] | undefined
  const waiting = new Set<(given: InputSource.InputSource["Service"]) => void>()
  const later =
    <A>(feedOf: (source: InputSource.InputSource["Service"]) => InputFeed.InputFeed<A>): InputFeed.InputFeed<A> =>
    (emit, end) => {
      if (Predicate.isNotUndefined(real)) return feedOf(real)(emit, end)
      let cancel: () => void = constVoid
      const connect = (given: InputSource.InputSource["Service"]): void => {
        cancel = feedOf(given)(emit, end)
      }
      waiting.add(connect)
      return () => {
        waiting.delete(connect)
        cancel()
      }
    }
  const source: InputSource.InputSource["Service"] = {
    pointer: (target) => later((given) => given.pointer(target)),
    keyboard: () => InputFeed.empty,
    focus: () => InputFeed.empty,
    adoptPointer: () => Option.none(),
    pointerAmong: (memberOf) => later((given) => UndefinedOr.match(given.pointerAmong, { onUndefined: () => InputFeed.empty, onDefined: (among) => among(memberOf) })),
  }
  const attach = (given: InputSource.InputSource["Service"]): void => {
    real = given
    const connecting = Arr.fromIterable(waiting)
    waiting.clear()
    Arr.forEach(connecting, (connect) => connect(given))
  }
  return { source, attach }
}

/**
 * `subject`, a Subject or an accessor of one, as the Subject now: an accessor read untracked, since the
 * colour split only looks up which keys are a colour on it, often in the component's body, and the ward
 * follows the Subject itself.
 */
const subjectNowOf = (subject: unknown): (() => unknown) => {
  if (Predicate.isFunction(subject)) return () => untrack(subject as () => unknown)
  return () => subject
}

/** A Subject's parent in three's graph: an object's, none for a material or at the root. */
const graphParentOf = (subject: object): object | undefined => {
  const parent = (subject as { readonly parent?: Object3D | null }).parent
  if (Predicate.isNullish(parent)) return undefined
  return parent
}

/** The object directly below `ancestor` on `descendant`'s path up: none when `ancestor` isn't above it. */
const branchOf = (descendant: Object3D, ancestor: object): Object3D | undefined => {
  const parent = descendant.parent
  if (Predicate.isNull(parent)) return undefined
  if (parent === ancestor) return descendant
  return branchOf(parent, ancestor)
}

/**
 * three.js's graph, as a Stage ward reads it (#885's PR 3; ADR-0073 decision 17): an object's parent,
 * its `added` and `removed` events, its branch's index among an ancestor's `children`, and its descendants.
 */
export const THREE_GRAPH: StageGraph = {
  parentOf: graphParentOf,
  onMoved: (subject, moved) => {
    if (Bool.not(isThreeSubject(subject)) || Predicate.isUndefined((subject as Partial<Object3D>).isObject3D)) return constVoid
    const object = subject as Object3D
    object.addEventListener("added", moved)
    object.addEventListener("removed", moved)
    return () => {
      object.removeEventListener("added", moved)
      object.removeEventListener("removed", moved)
    }
  },
  orderOf: (descendant, ancestor) =>
    UndefinedOr.match(branchOf(descendant as Object3D, ancestor), {
      onUndefined: () => Number.MAX_SAFE_INTEGER,
      onDefined: (branch) => (ancestor as Object3D).children.indexOf(branch),
    }),
  below: (subject, visit) => {
    if (Predicate.isUndefined((subject as Partial<Object3D>).isObject3D)) return
    ;(subject as Object3D).traverse((descendant) => {
      if (descendant !== subject) visit(descendant)
    })
  },
}

/** Where a three.js Stage keeps what `createSceneObject` needs of it: not the `Stage` interface's. */
export const SCENE: unique symbol = Symbol.for("@wardic/three/solid/scene")

/**
 * What `createSceneObject` needs of a Stage (#885): what its wards run on, its scene, and its exits in
 * flight. `createSceneObject` makes its own ward on it, so a Stage app that never calls it carries none.
 */
export interface SceneOf {
  /** What its wards run on. */
  readonly environment: StageWardEnvironment
  /** A config's colours split into their channels on `subject`, as the Stage's ward splits them. */
  readonly split: <C>(subject: unknown, config: C) => C
  /** The scene a Scene object with no parent joins: none on a Stage adopting a runtime. */
  readonly scene: Object3D | undefined
  /** Each exit in flight, by what lands it now: the Stage lands them as it ends. */
  readonly exits: Set<() => void>
}

/** A three.js Stage, with its members and what `createSceneObject` needs of it. */
export type SceneStage = Stage & StageMembers & ThreeStageMembers & { readonly [SCENE]: SceneOf }

/**
 * `stage` with its members: every Stage's, its membership rune over `scene` (the Stage round's Q16, Q19),
 * a leave's throw reported on `report`, and each of `features`'. In development, a stand-in for each
 * member a feature not given would bring, which names it.
 */
const withMembers = <S extends Stage>(stage: S, features: ReadonlyArray<StageFeature<object>>, scene: Object3D | undefined, report: (defect: unknown) => void): S & StageMembers & ThreeStageMembers => {
  const membered = Object.assign(
    stage,
    stageMembersOf(stage),
    { member: memberOf(scene, report) },
    ...Arr.map(features, (feature) => UndefinedOr.match(feature.members, { onUndefined: () => ({}), onDefined: (make) => make(stage) })),
  )
  if (DEV) standInsOn(membered)
  return membered
}

/**
 * Every exit still in flight landed: its Subject taken out, as the Stage ends. A landing that throws (an
 * app's `removed` or `dispose` listener) is reported, and the others still land.
 */
// *Amendment (#885)* Q5; #979, group A (ADR-0074): before, one landing's throw skipped the later exits and
// the rest of the Stage's end, `runtime.dispose` among them.
export const landExits = (stage: { readonly [SCENE]: SceneOf }): void =>
  Arr.forEach(Arr.fromIterable(stage[SCENE].exits), (land) => {
    try {
      land()
    } catch (defect) {
      stage[SCENE].environment.runtime.runFork(Report.failure("wardic.stage: an exit's landing failed", Cause.die(defect)))
    }
  })

/** The first of `features` that gives `pick`'s. */
const firstOf = <A,>(features: ReadonlyArray<StageFeature>, pick: (feature: StageFeature) => A | undefined): A | undefined =>
  Option.getOrUndefined(Option.flatMap(Arr.findFirst(features, (feature) => Predicate.isNotUndefined(pick(feature))), (feature) => Option.fromUndefinedOr(pick(feature))))

/**
 * The Stage over `runtime`: its Subjects three's, its ward the Stage ward on the runtime, each colour of
 * its config split into its channels in linear light as three's `animate` splits a call's, its input
 * `input`. `scene` is what a Scene object with no parent joins. Its drag and its Batches are its
 * `features`' (#885's PR 5): `stageDrag` drags on `view`'s camera and canvas.
 */
export const stageOver = (
  runtime: WardicThree.WardicThree,
  input: InputSource.InputSource["Service"],
  scene: Object3D | undefined,
  view: StageView | undefined,
  features: ReadonlyArray<StageFeature> = [],
): SceneStage => {
  const parts = { runtime, view, scene }
  const drag = UndefinedOr.match(firstOf(features, (feature) => feature.drag), { onUndefined: (): StageDrag | undefined => undefined, onDefined: (make) => make(parts) })
  const environment: StageWardEnvironment = { ...runtime.stageEnvironment, input, graph: THREE_GRAPH, drag }
  const ward = stageWard(environment)
  const split = <C,>(subject: unknown, config: C): C => ThreeColours.splitConfig(subjectNowOf(subject), config as Readonly<Record<string, unknown>>) as C
  const stage = {
    isSubject: isThreeSubject,
    ward: (subject, config, options) => ward(subject, split(subject, config), options),
    animate: runtime.animate as unknown as Stage["animate"],
    frameEffects: runtime.stageEnvironment.frameEffects,
    input,
    drag,
    batch: UndefinedOr.map(firstOf(features, (feature) => feature.batch), (make) => make(parts, environment)),
    [SCENE]: {
      environment,
      split,
      scene,
      exits: new Set(),
    },
  } satisfies Stage & { readonly [SCENE]: SceneOf }
  // A member's leave that throws (an app's `removed` or `dispose` listener), reported as a Scene object's is (#981).
  return withMembers(stage, features, scene, (defect) => environment.runtime.runFork(Report.failure("wardic.stage: a Subject's leave failed", Cause.die(defect))))
}

/** No input: a runtime made with no canvas, on a server. */
const NO_INPUT: InputSource.InputSource["Service"] = {
  pointer: () => InputFeed.empty,
  keyboard: () => InputFeed.empty,
  focus: () => InputFeed.empty,
  adoptPointer: () => Option.none(),
}

/** A ward that does nothing, reading nothing. */
const INERT_WARD: StageWard = {
  held: undefined,
  settled: constUndefined,
  tapped: constUndefined,
  next: () => new Promise(() => {}),
  each: () => ({ [Symbol.asyncIterator]: () => ({ next: () => new Promise(() => {}) }) }),
  when: () => constUndefined as never,
  on: () => constVoid,
  read: (() => constUndefined) as unknown as StageWard["read"],
  atom: () => Atom.make<unknown>(undefined),
}

/**
 * A ward on `given` that does nothing: a server's, and a server's Scene object's. Its `read` gives its
 * Subject's own value, as a ward's does before it moves a key (#939): what a scene's object holds as it's made.
 */
export const inertWardOn = (given: unknown): StageWard => ({
  ...INERT_WARD,
  read: ((key: string) => () =>
    Option.getOrUndefined(
      Option.flatMap(Option.liftPredicate(subjectNow(given), Predicate.isObject), (subject) =>
        Option.flatten(Option.liftThrowable(() => ThreeValues.startLinksOf(subject).ownValue(key))()),
      ),
    )) as unknown as StageWard["read"],
})

/** The Subject `given` is now: itself, or what its accessor gives. */
const subjectNow = (given: unknown): unknown => Bool.match(Predicate.isFunction(given), { onTrue: () => (given as () => unknown)(), onFalse: () => given })

/** A Stage on a server: its ref renders nothing, its hooks animate nothing, and it runs no loop. Its members are there, its features' too, and make wards that do nothing. */
// ADR-0073 decision 13: the host `<div>` renders empty, so hydration matches.
export const inertStage = (features: ReadonlyArray<StageFeature<object>> = []): ThreeStage =>
  withMembers(
    Object.assign((_element: HTMLElement) => undefined, {
      isSubject: isThreeSubject,
      ward: inertWardOn,
      animate: (): never => {
        throw new Error("A Stage animates nothing on a server: call animate in the browser, in an event or once the page has settled.")
      },
      frameEffects: { add: () => constVoid, addMade: () => constVoid, request: constVoid },
      input: NO_INPUT,
      invalidate: constVoid,
      wardic: undefined,
    }),
    features,
    // A server's member joins nothing: its `ref` never runs there.
    undefined,
    constVoid,
  )

/** `options.renderer`'s renderer, made: a factory is called, an instance is itself. */
const rendererOf = (renderer: StageOptions["renderer"]): RendererLike => {
  if (Predicate.isFunction(renderer)) return (renderer as () => RendererLike)()
  return renderer
}

/** The camera now: one given, or the one a function gives. */
const cameraOf = (camera: StageOptions["camera"]): Camera => {
  if (Predicate.isFunction(camera)) return (camera as () => Camera)()
  return camera
}

/** A Stage over `made`, a runtime made outside Solid: its maker pumps its frames and draws; it adopts no loop. */
const adopted = (made: WardicThree.WardicThree, features: ReadonlyArray<StageFeature<object>> | undefined): ThreeStage =>
  Object.assign((_element: HTMLElement) => undefined, stageOver(made, UndefinedOr.match(made.input, { onUndefined: () => NO_INPUT, onDefined: (given) => given }), undefined, undefined, features), {
    invalidate: constVoid,
    wardic: made,
  }) as ThreeStage

/**
 * A Stage that runs `options.scene` for its owner: its Host loop, its pointer input, and its canvas's size.
 * Make it in a component's body; it ends with its owner. Given `{ wardic }`, it adopts that runtime. Its
 * members are its features' too (the Stage round's Q19): `stage.createWards` with `stageLists`.
 *
 * @example
 * const stage = createStage({ renderer: () => new WebGLRenderer({ antialias: true }), scene, camera })
 * <WardicStage value={stage}>
 *   <div class="viewport" ref={stage} />
 * </WardicStage>
 */
export const createStage = <const Features extends ReadonlyArray<StageFeature<object>> = []>(
  options: StageOptions<Features> | AdoptOptions<Features>,
): ThreeStage<MembersOf<Features>> => {
  if (isServer) return inertStage(options.features) as ThreeStage<MembersOf<Features>>
  if ("wardic" in options) return adopted(options.wardic, options.features) as ThreeStage<MembersOf<Features>>
  const { scene, camera, frameloop = "always", resize = true, renderer: given, features, ...rest } = options
  const runtime = WardicThree.make({ ...rest, scene, camera })
  const late = lateInput()
  let renderer: RendererLike | undefined
  let input: ThreeInput.SceneInput | undefined
  let host: HTMLElement | undefined
  let observer: ResizeObserver | undefined
  // The first frame draws, as does each one after `invalidate()`.
  let invalidated = true
  // A render threw (an object's `onBeforeRender`, a shader's compile), reported, since one last drew.
  let renderFailing = false

  /** The canvas in `element`, kept sized to it: the renderer's size, and a perspective camera's aspect. */
  const mount = (element: HTMLElement, made: RendererLike): void => {
    if (made.domElement.parentElement !== element) element.append(made.domElement)
    if (Bool.not(resize)) return
    UndefinedOr.map(observer, (last) => last.disconnect())
    const sized = new ResizeObserver(() => {
      const width = Math.max(1, element.clientWidth)
      const height = Math.max(1, element.clientHeight)
      made.setSize(width, height)
      const now = cameraOf(camera) as Camera & { readonly isPerspectiveCamera?: boolean; aspect?: number; readonly updateProjectionMatrix?: () => void }
      if (now.isPerspectiveCamera === true) {
        now.aspect = width / height
        UndefinedOr.map(now.updateProjectionMatrix, (update) => update.call(now))
      }
      invalidated = true
    })
    sized.observe(element)
    observer = sized
  }

  /** The renderer made: its input attached, its canvas mounted, and its loop started. */
  const start = (made: RendererLike): void => {
    renderer = made
    const madeInput = ThreeInput.make({ canvas: made.domElement, camera, scene, hitTest: rest.hitTest, window: rest.window })
    input = madeInput
    late.attach(madeInput.source)
    UndefinedOr.map(host, (element) => mount(element, made))
    made.setAnimationLoop((time) => {
      // A frame asked for before it runs draws: a Frame effect's apply can move the scene with nothing
      // animating, and its request is spent by the frame that runs it (#885's PR 6, CS9).
      const asked = runtime.wantsFrame()
      // The raycast first, against what was last drawn; then Wardic's writes; then the render.
      madeInput.frame()
      runtime.frame(time)
      if (frameloop === "demand" && Bool.not(Bool.some([invalidated, asked, runtime.wantsFrame(), madeInput.wantsFrame()]))) return
      invalidated = false
      // #979, group A (ADR-0074): a render that throws is reported once until one draws, and the loop
      // goes on. Its frame's writes are made; a demand loop draws again once something moves.
      try {
        made.render(scene, cameraOf(camera))
        renderFailing = false
      } catch (defect) {
        if (renderFailing) return
        renderFailing = true
        runtime.stageEnvironment.runtime.runFork(Report.failure("wardic.stage: a render failed", Cause.die(defect)))
      }
    })
  }

  // A factory waits for the page to settle, so a server never calls it and hydration makes no canvas.
  Bool.match(Predicate.isFunction(given), {
    onTrue: () => onSettled(() => start(rendererOf(given))),
    onFalse: () => start(given as RendererLike),
  })

  const over = stageOver(runtime, late.source, scene, { camera, canvas: () => UndefinedOr.map(renderer, (made) => made.domElement) }, features)
  onCleanup(() => {
    // Exits still in flight land first: their Subjects leave the scene, which stays the app's.
    landExits(over)
    UndefinedOr.map(renderer, (made) => {
      made.setAnimationLoop(null)
      made.domElement.remove()
    })
    UndefinedOr.map(observer, (sized) => sized.disconnect())
    UndefinedOr.map(input, (madeInput) => madeInput.dispose())
    runtime.dispose()
  })

  const ref = (element: HTMLElement): void => {
    host = element
    UndefinedOr.map(renderer, (made) => mount(element, made))
  }
  const made: ThreeStage = Object.assign(ref, over, {
    invalidate: () => {
      invalidated = true
    },
    wardic: runtime,
  })
  // Its features' members were added with the rest of `over`, which its type can't follow.
  return made as ThreeStage<MembersOf<Features>>
}
