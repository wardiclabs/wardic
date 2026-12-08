/**
 * A three.js Stage's host (ADR-0073 decisions 11–13): what runs a scene for its owner, as the hooks' `Stage`
 * has it (its Subjects, its ward, `animate`, its Frame effects, its input, its drag and its Batches), with
 * its Host loop, its pointer input and its canvas. `./stage.ts` makes of it the Stage an app holds, wards
 * first.
 *
 * - **Its Host loop:** `renderer.setAnimationLoop`, the scene's raycast, then Wardic's frame, then the
 *   render. With `frameloop: "demand"`, it renders only when something moves, or after `invalidate()`.
 *   A render that throws is reported once until one draws, and the loop goes on.
 * - **Given as a ref,** an element mounts `renderer.domElement` and keeps it sized: `setSize`, and a
 *   perspective camera's `aspect`. `resize: false` leaves the size to the app.
 * - **`renderer`** is an instance, in client-only code, or a factory the browser calls once the page has
 *   settled. `{ wardic: made }` adopts a runtime made outside Solid, whose maker pumps its frames.
 * - **On a server** it does nothing: its ref renders nothing, and it runs no loop.
 * - **It ends with its owner:** the loop, the input and the runtime stop; the renderer, scene and camera
 *   stay the app's.
 *
 * @module
 */
// #885's PR 1 (ADR-0073, *Amendment (#885)*, Q2–Q4). The Stage API rethink's step 7: moved here from
// `@wardic/three/solid`, whose Stage carried its hooks as members; those are imports now, and gone from it.
import { isServer } from "@solidjs/web"
import * as InputFeed from "@wardic/core/InputFeed"
import type * as InputSource from "@wardic/core/InputSource"
import * as Report from "@wardic/core/unstable/Report"
import * as ThreeColours from "@wardic/three/ThreeColours"
import * as ThreeInput from "@wardic/three/ThreeInput"
import * as ThreeValues from "@wardic/three/ThreeValues"
import * as WardicThree from "@wardic/three/WardicThree"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import { constUndefined, constVoid } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Atom from "effect/reactivity/Atom"
import * as UndefinedOr from "effect/UndefinedOr"
import { onCleanup, untrack } from "solid-js"
import type { Camera, Object3D } from "three"
import { onSettledClientOnly } from "../solid-reactivity.ts"
import type { Stage, StageDrag, StageWard } from "../stage.ts"
import type { StageGraph } from "../stage-graph.ts"
import { stageWard, type StageWardEnvironment } from "../stage-ward.tsx"
import type { StageFeature, StageView } from "./feature.ts"

/** What a Stage needs of a renderer: three's `WebGLRenderer` and `WebGPURenderer` both have it. */
export interface RendererLike {
  readonly domElement: HTMLCanvasElement
  readonly setSize: (width: number, height: number, updateStyle?: boolean) => void
  readonly setAnimationLoop: (callback: ((time: number) => void) | null) => unknown
  readonly render: (scene: Object3D, camera: Camera) => unknown
}

/** A Stage's options: the scene it draws, its camera, its renderer, its features, and the runtime's own options. */
export interface StageOptions extends Omit<WardicThree.Options, "canvas" | "camera" | "scene" | "now"> {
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
  /** What it does beyond a ward's motion, each its code only where it's given: `stageDrag`, `stageBatches`. */
  readonly features?: ReadonlyArray<StageFeature> | undefined
}

/** A Stage over a runtime made outside Solid: its maker pumps its frames and draws. */
export interface AdoptOptions {
  readonly wardic: WardicThree.WardicThree
  /** Its features: `stageBatches`; `stageDrag` drags nothing with no view of its own. */
  readonly features?: ReadonlyArray<StageFeature> | undefined
}

/** A three.js Stage's host: the hooks' `Stage`, the ref that mounts its canvas, and its own calls. */
export interface HostStage extends Stage {
  /** Mount the renderer's canvas in `element`, kept sized. */
  (element: HTMLElement): void
  /** Draw a frame under `frameloop: "demand"`: the scene changed in a way Wardic didn't. */
  readonly invalidate: () => void
  /** The runtime, for code outside Solid: none on a server. */
  readonly wardic: WardicThree.WardicThree | undefined
}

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
 * The Subject `given` is now: itself, or what its accessor gives, read untracked. What looks a Subject up
 * once, often in a component's body, goes by it: the colour split, which only asks which keys are a colour
 * on it, and an attach, which joins or hides the one its ward has now. The ward follows the Subject itself.
 */
export const subjectNow = (given: unknown): unknown => {
  if (Predicate.isFunction(given)) return untrack(given as () => unknown)
  return given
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

/** The first of `features` that gives `pick`'s. */
const firstOf = <A,>(features: ReadonlyArray<StageFeature>, pick: (feature: StageFeature) => A | undefined): A | undefined =>
  Option.getOrUndefined(Option.flatMap(Arr.findFirst(features, (feature) => Predicate.isNotUndefined(pick(feature))), (feature) => Option.fromUndefinedOr(pick(feature))))

/** A Stage over a runtime, and what reports for it: a Subject's leave that throws is told there. */
export interface StageOver {
  readonly stage: Stage
  /** Reports `defect`, with `what` failed, on the Stage's runtime. */
  readonly report: (what: string, defect: unknown) => void
}

/**
 * The Stage over `runtime`: its Subjects three's, its ward the Stage ward on the runtime, each colour of
 * its config split into its channels in linear light as three's `animate` splits a call's, its input
 * `input`. Its drag and its Batches are its `features`' (#885's PR 5): `stageDrag` drags on `view`'s
 * camera and canvas, and `stageBatches`' Batches join `scene`.
 */
export const stageOver = (
  runtime: WardicThree.WardicThree,
  input: InputSource.InputSource["Service"],
  scene: Object3D | undefined,
  view: StageView | undefined,
  features: ReadonlyArray<StageFeature> = [],
): StageOver => {
  const parts = { runtime, view, scene }
  const drag = UndefinedOr.match(firstOf(features, (feature) => feature.drag), { onUndefined: (): StageDrag | undefined => undefined, onDefined: (make) => make(parts) })
  const environment: StageWardEnvironment = { ...runtime.stageEnvironment, input, graph: THREE_GRAPH, drag }
  const ward = stageWard(environment)
  const split = <C,>(subject: unknown, config: C): C => ThreeColours.splitConfig(() => subjectNow(subject), config as Readonly<Record<string, unknown>>) as C
  const stage: Stage = {
    isSubject: isThreeSubject,
    ward: (subject, config, options) => ward(subject, split(subject, config), options),
    animate: runtime.animate as unknown as Stage["animate"],
    frameEffects: runtime.stageEnvironment.frameEffects,
    input,
    drag,
    batch: UndefinedOr.map(firstOf(features, (feature) => feature.batch), (make) => make(parts, environment)),
  }
  return { stage, report: (what, defect) => void environment.runtime.runFork(Report.failure(what, Cause.die(defect))) }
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

/** The Subject `given` is as it's read: itself, or what its accessor gives, followed by what reads it. */
const subjectFollowed = (given: unknown): unknown => Bool.match(Predicate.isFunction(given), { onTrue: () => (given as () => unknown)(), onFalse: () => given })

/**
 * A ward on `given` that does nothing: a server's. Its `read` gives its Subject's own value, as a ward's
 * does before it moves a key (#939): what a scene's object holds as it's made.
 */
export const inertWardOn = (given: unknown): StageWard => ({
  ...INERT_WARD,
  read: ((key: string) => () =>
    Option.getOrUndefined(
      Option.flatMap(Option.liftPredicate(subjectFollowed(given), Predicate.isObject), (subject) =>
        Option.flatten(Option.liftThrowable(() => ThreeValues.startLinksOf(subject).ownValue(key))()),
      ),
    )) as unknown as StageWard["read"],
})

/** A host on a server: its ref renders nothing, it animates nothing, and it runs no loop. */
// ADR-0073 decision 13: the host `<div>` renders empty, so hydration matches.
const inertHost = (): Host => ({
  stage: Object.assign((_element: HTMLElement) => undefined, {
    isSubject: isThreeSubject,
    ward: inertWardOn,
    animate: (): never => {
      throw new Error("A Stage animates nothing on a server: call animate in the browser, in an event or once the page has settled.")
    },
    frameEffects: { add: () => constVoid, addMade: () => constVoid, request: constVoid },
    input: NO_INPUT,
    invalidate: constVoid,
    wardic: undefined,
  }) as HostStage,
  // Nothing to report on: a server's host runs nothing.
  report: constVoid,
})

/** `options.renderer`'s renderer, made: a factory is called, an instance is itself. */
const rendererOf = (renderer: StageOptions["renderer"]): RendererLike => {
  if (Predicate.isFunction(renderer)) return (renderer as () => RendererLike)()
  return renderer
}

/** The camera now: one given, or the one a function gives. */
export const cameraNow = (camera: Camera | (() => Camera)): Camera => {
  if (Predicate.isFunction(camera)) return (camera as () => Camera)()
  return camera
}

/** A Stage's host, and what reports for it. `canvas`: its renderer's, once that's made. */
export interface Host extends Omit<StageOver, "stage"> {
  readonly stage: HostStage
  readonly canvas?: (() => HTMLCanvasElement | undefined) | undefined
}

/** A host over `made`, a runtime made outside Solid: its maker pumps its frames and draws; it adopts no loop. */
const adopted = (made: WardicThree.WardicThree, features: ReadonlyArray<StageFeature> | undefined): Host => {
  const over = stageOver(made, UndefinedOr.match(made.input, { onUndefined: () => NO_INPUT, onDefined: (given) => given }), undefined, undefined, features)
  return {
    stage: Object.assign((_element: HTMLElement) => undefined, over.stage, { invalidate: constVoid, wardic: made }) as HostStage,
    report: over.report,
  }
}

/**
 * A Stage's host that runs `options.scene` for its owner: its Host loop, its pointer input, and its
 * canvas's size. Made in a component's body; it ends with its owner. Given `{ wardic }`, it adopts that
 * runtime. On a server it's inert.
 */
export const hostFor = (options: StageOptions | AdoptOptions): Host => {
  if (isServer) return inertHost()
  if ("wardic" in options) return adopted(options.wardic, options.features)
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
      const now = cameraNow(camera) as Camera & { readonly isPerspectiveCamera?: boolean; aspect?: number; readonly updateProjectionMatrix?: () => void }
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
        made.render(scene, cameraNow(camera))
        renderFailing = false
      } catch (defect) {
        if (renderFailing) return
        renderFailing = true
        runtime.stageEnvironment.runtime.runFork(Report.failure("wardic.stage: a render failed", Cause.die(defect)))
      }
    })
  }

  // A factory waits for the page to settle, so a server never calls it and hydration makes no canvas. Its
  // wait takes none of its component's hydration ids, a server's host having made no effect to match it.
  Bool.match(Predicate.isFunction(given), {
    onTrue: () => onSettledClientOnly(() => start(rendererOf(given))),
    onFalse: () => start(given as RendererLike),
  })

  const canvas = (): HTMLCanvasElement | undefined => UndefinedOr.map(renderer, (made) => made.domElement)
  const over = stageOver(runtime, late.source, scene, { camera, canvas }, features)
  onCleanup(() => {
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
  const stage = Object.assign(ref, over.stage, {
    invalidate: () => {
      invalidated = true
    },
    wardic: runtime,
  }) as HostStage
  return { stage, report: over.report, canvas }
}
