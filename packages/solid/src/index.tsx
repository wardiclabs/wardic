/**
 * `@wardic/solid`: Wardic for Solid 2 (#209), its root since 2.0 (#566), when Solid 2 was stable and
 * its binding left `unstable/`. Solid 1's binding is `@wardic/solid/v1`, deprecated;
 * `@wardic/solid/unstable/v2` re-exports this entry, deprecated, for apps that adopted it before 2.0.
 *
 * @module
 */
export {
  createInstantLayoutTransition,
  createInstantTransition,
  createResetProjection,
  runScoped,
  useAnimateLayout,
  useWardicFiber,
  useWardicGate,
  useWardicRuntime,
} from "./provider.tsx"
// `<LazyWardic>` was deleted at the owner's word (probe: behaviour-runes, after the scopes round; the gap grill's
// Q46): a hook ward brings each Feature at its first use, `makeWard({ features })` a module's at once or by a
// loader, and `<WardicProvider features={load}>` loads a provider's. Solid 1's stays.
/** `<WardicProvider>`: a utility over the hooks' `createWardicScope` (probe: behaviour-runes, the scopes round's Q45). */
export { WardicProvider } from "./hooks/wardic-provider.tsx"
/**
 * **Features** (#511, ADR-0067): what a Slim element (`w.*`, `w.ward()`) has only when it's chosen, on
 * a `WardicProvider` (`features={[colors]}`) or a `makeWard`, each its own import so an app ships
 * only those it uses; a Complete element (`wardic.*`, `ward()`) has every one. `colors`: every CSS
 * colour space beyond a hex, `rgb()`, `hsl()` and the colour names. `layout`: layout animations, the
 * props `layout`, `layoutId`, `layoutScroll` and `layoutRoot` (`LayoutGroup` and `Reorder` bring it
 * themselves). `scroll`: a container's scroll, which `createScroll` brings itself (#518).
 */
export type { Feature, FeatureLoad, Features, FeaturesProp } from "@wardic/dom/unstable/Feature"
export { colors } from "@wardic/dom/unstable/features/Colors"
export { layout } from "@wardic/dom/unstable/features/Layout"
export { scroll } from "@wardic/dom/unstable/features/Scroll"
/**
 * The gestures (#511, ADR-0067 decision 3), a Feature each: `hover`, `press` (its Keyboard presses
 * included), `focus`, `inView`, `pan` and `drag` (`dragControls` and the release's inertia included).
 * Every one but `inView` stands on the gestures' input: the Environment's when it gives one, else the
 * DOM's. Motion's bundles: `domAnimation` (`hover`, `press`, `focus`, `inView`) and `domMax` (every
 * Feature).
 */
export { drag } from "@wardic/dom/unstable/features/Drag"
export { focus } from "@wardic/dom/unstable/features/Focus"
export { hover } from "@wardic/dom/unstable/features/Hover"
export { inView } from "@wardic/dom/unstable/features/InView"
export { pan } from "@wardic/dom/unstable/features/Pan"
export { press } from "@wardic/dom/unstable/features/Press"
export { domAnimation } from "@wardic/dom/unstable/features/DomAnimation"
export { domMax } from "@wardic/dom/unstable/features/DomMax"
// The Instant change and the Projection reset (#443): Motion's `useInstantTransition` and kin.
export type { InstantTransition } from "@wardic/dom/unstable/Instant"
// `WardicConfig`'s `transformPagePoint` helpers (#443, Motion's): a drag inside a transformed parent, or an SVG's viewBox.
export { correctParentTransform, transformViewBoxPoint } from "@wardic/dom/unstable/PagePoint"
export type { WardicEnv, WardicRuntime, WardicServices } from "./runtime.ts"
export type { AnimateLayout } from "./provider.tsx"

/**
 * `<WardicConfig>` (#434, Motion's `MotionConfig`): settings for the Wardic elements below it, its
 * **Config transition** their default `transition`. It nests anywhere under a `WardicProvider`. A
 * utility over the hooks' `createConfigScope` (probe: behaviour-runes, the scopes round's Q43).
 */
export { WardicConfig } from "./hooks/config.tsx"
export type { WardicConfigProps } from "./wardic-config.tsx"

/**
 * `ward(config)`: a **Ward**, one element's motion, as a ref that carries its props. Make it once and
 * spread it (`const card = ward(config)`, then `<div {...card} />`, its Starting style in server HTML),
 * or give it to `ref` inline (`ref={ward(config)}`, client-only). A spread runs again on each change
 * of the element's props, so an inline `{...ward(config)}` would make a new one each time, and throws.
 * A kept ward has `.Provider` for its Variant children, `.read(key)` and `.atom(key)` for its values.
 */
// `ward(config)`, `wardic.*`, `w.*` and what serves them alone, the main entry's presence handle, `reorderGroup`,
// `reorderItem`, drag controls and the four sensors go at 3.0, `@deprecated` until then, each naming what takes
// its place (the 3.0 bar's Q10, Q11 and Q13). TypeScript reads the tag on an export specifier, so each carries its own.
export {
  /** @deprecated `ward(config)` goes at 3.0: `createWard(...runes)` from `@wardic/solid/hooks` takes its place. */
  type AnyWard,
  /** @deprecated `ward(config)` goes at 3.0: `createWard(...runes)` from `@wardic/solid/hooks` takes its place. */
  type Ward,
  /** @deprecated `ward(config)` goes at 3.0: `createWard(...runes)` from `@wardic/solid/hooks` takes its place. */
  type WardChecked,
  /** @deprecated `ward(config)` goes at 3.0: `createWard(...runes)` from `@wardic/solid/hooks` takes its place. */
  type WardConfig,
  /** @deprecated `ward(config)` goes at 3.0: `createWard(...runes)` from `@wardic/solid/hooks` takes its place. */
  type WardOptions,
  /** @deprecated `ward(config)` goes at 3.0: `createWard(...runes)` from `@wardic/solid/hooks` takes its place. */
  type WardProps,
  /** @deprecated `ward(config)` goes at 3.0: `createWard(...runes)` from `@wardic/solid/hooks` takes its place. */
  type WardRead,
  /** @deprecated `ward(config)` goes at 3.0: `createWard(...runes)` from `@wardic/solid/hooks` takes its place. */
  type WardStyle,
  /** @deprecated `ward(config)` goes at 3.0: `createWard(...runes)` from `@wardic/solid/hooks` takes its place. */
  type WardWithProps,
} from "./ward.tsx"
export {
  /** @deprecated `ward(config)` goes at 3.0: `createWard(...runes)` from `@wardic/solid/hooks` takes its place. */
  ward,
} from "./complete.tsx"
export type {
  /** @deprecated `ward(config)` goes at 3.0: `createWard(...runes)` from `@wardic/solid/hooks` takes its place. */
  HeldWard,
} from "./ward-first.ts"
/** A Stage (#884, ADR-0073 decisions 12 and 20): what runs a scene, found through its own Solid context. */
export {
  type SceneObjectEvent,
  type SceneObjectEvents,
  type SceneObjectExit,
  type SceneWard,
  type Stage,
  type StageBatch,
  type StageBatchBinding,
  type StageBatchEvents,
  type StageBatchHooks,
  type StageBatchMemberInfo,
  type StageBatchMembers,
  type StageBatchTarget,
  type StageBatchValues,
  type StageCountBatchConfig,
  type StageDrag,
  type StageDragConfig,
  type StageDragHandlers,
  type StageDragRange,
  type StageDragTransition,
  type StageEvent,
  type StageEvents,
  type StageKeyedBatchConfig,
  type StageRead,
  type StageReadKey,
  type StageReads,
  type StageSubject,
  type StageSubjectOf,
  type StageSubjects,
  type StageTargetValues,
  type StageValueKey,
  type StageValueOf,
  type StageValues,
  type StageWard,
  type StageWardChecked,
  type StageWardConfig,
  type StageWardConfigValues,
  WardicStage,
} from "./stage.ts"
export { stageSceneObject, type StageMembership, stageWard, type StageWardEnvironment } from "./stage-ward.tsx"
// A Stage's hooks alone (#927), for an Environment's binding to re-export under the hooks' own names.
export { createBatchOnStage, createDragOnStage, createHoverOnStage, createPressOnStage, wardOnStage } from "./stage-hooks.ts"
// A scene's hooks as its Stage's members (the Stage round, Q10, Q19), for an Environment's Stage to give as its
// own; its runes, for its binding to re-export under the hooks' own names.
export {
  createRuneOnStage,
  createRuneWithOnStage,
  type StageGripMembers,
  type StageGripOf,
  type StageGripRune,
  stageGripsOf,
  type StageHookWard,
  type StageListMembers,
  stageListsOf,
  type StageMembers,
  stageMembersOf,
  type StageRowWard,
} from "./hooks/stage.ts"
export type { StageGraph } from "./stage-graph.ts"
export type { WardDragEndInfo, WardDragInfo, WardElement, WardEvent, WardEvents, WardFocusInfo, WardGestures, WardPoint, WardPointInfo, WardPressInfo, WardSettled } from "./lifecycle.ts"
export type { WardicAnimationDefinition } from "@wardic/dom/unstable/WardConfig"
export type { AnimatedKey, WardKey, WardValueOf } from "./ward-keys.ts"

/** The variant context (ADR-0007): what a ward's `.Provider` and a `wardic.*` element hand their children. */
export {
  /** @deprecated What a 2.x ward's `.Provider` and `wardic.*` hand their children, going at 3.0 with them: a hook ward's child follows it by the rune key `follow`. */
  useVariantContext,
  /** @deprecated What a 2.x ward's `.Provider` and `wardic.*` hand their children, going at 3.0 with them: a hook ward's child follows it by the rune key `follow`. */
  WardicVariantContext,
} from "./variant-node.ts"
export type {
  /** @deprecated What a 2.x ward's `.Provider` and `wardic.*` hand their children, going at 3.0 with them: a hook ward's child follows it by the rune key `follow`. */
  WardicVariantContextValue,
} from "@wardic/core/unstable/VariantTree"
export type {
  WardicOrchestration,
  WardicReducedMotion,
  WardicSkipAnimations,
  WardicInertia,
  WardicStagger,
  WardicPath,
  WardicPropagate,
  WardicTransformShorthands,
  WardicTransition,
  WardicTransitionEntries,
  WardicValueKey,
  WardicValueTransition,
  WardicKeyframes,
  WardicTargetValues,
  WardicValues,
  WardicVariant,
  WardicVariantLabels,
  WardicVariantResolver,
  WardicVariants,
  WardicVariantTransition,
} from "@wardic/dom/unstable/WardConfig"

/**
 * `wardic.<tag>` and `wardic.create(tag | Component)` (ADR-0008): Motion's components, with the
 * element's own props and the motion props; a `wardic.create(Component)` component forwards its `ref`.
 */
export {
  /** @deprecated `wardic.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  type GivenWard,
  /** @deprecated `wardic.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  type Wardic,
  /** @deprecated `wardic.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  type WardicBeside,
  /** @deprecated `wardic.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  type WardicComponent,
  /** @deprecated `wardic.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  type WardicMotion,
  /** @deprecated `wardic.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  type WardicProps,
  /** @deprecated `wardic.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  type WardicWrappable,
  /** @deprecated `wardic.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  type WardicWrapped,
  /** @deprecated `wardic.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  type WardNodeKey,
  /** @deprecated `wardic.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  type WardRefCallback,
  /** @deprecated `wardic.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  wardic,
} from "./wardic.tsx"
/**
 * `w` (#511, ADR-0067; Motion's `m`): the **Slim element**'s forms, `w.<tag>`, `w.create` and
 * `w.ward()`, each as its Complete form but with only the Features chosen above it.
 */
export {
  /** @deprecated `w.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  type W,
  /** @deprecated `w.*` goes at 3.0: a hook ward, `createWard(...runes)` from `@wardic/solid/hooks`, spread on the element. */
  w,
} from "./w.tsx"
// #516: a Wardic instance, its `w` and its ward typed to its Features: what `makeWard({ features, elements })`
// gives. `createWardic` was deleted at the owner's word (probe: behaviour-runes, after the scopes round); Solid 1's stays.
export type { WardConfigOf, WardicInstance } from "./wardic-instance.ts"
export type {
  /** @deprecated `w.*`'s and `wardic.*`'s, going at 3.0 with them: a hook ward (`createWard` from `@wardic/solid/hooks`) takes runes, not motion props. */
  WardicMotionPropsV2 as WardicMotionProps,
} from "./motion-props.ts"
// #443 (Motion's): `wardic.create`'s options; whether a component is a Wardic element's and what it
// wraps; whether a prop is a motion prop, Solid 2's own list.
export {
  /** @deprecated `w.*`'s and `wardic.*`'s, going at 3.0 with them: a hook ward (`createWard` from `@wardic/solid/hooks`) is spread on its element, no component of its own. */
  isWardicComponent,
  /** @deprecated `w.*`'s and `wardic.*`'s, going at 3.0 with them: a hook ward (`createWard` from `@wardic/solid/hooks`) is spread on its element, no component of its own. */
  unwrapWardicComponent,
  /** @deprecated `w.*`'s and `wardic.*`'s, going at 3.0 with them: a hook ward (`createWard` from `@wardic/solid/hooks`) is spread on its element, no component of its own. */
  type WardicCreateOptions,
} from "./wardic-component.ts"
export {
  /** @deprecated `w.*`'s and `wardic.*`'s, going at 3.0 with them: a hook ward (`createWard` from `@wardic/solid/hooks`) takes runes, not motion props. */
  isValidWardicPropV2 as isValidWardicProp,
} from "./motion-props.ts"

/**
 * A presence (ADR-0007): each child's exit before it's removed, from its ward's `exit`. `<AnimatePresence>`
 * was deleted from the exports at the owner's word (probe: behaviour-runes, after the scopes round): the
 * hooks' `<Presence>` and `createPresenceScope` are built on it, and take its place. Solid 1's stays. A
 * presence handle, `createPresence()`, is what a `<Presence ref>` is given.
 */
export {
  /** @deprecated The main entry's presence handle goes at 3.0: `createPresenceRef()` from `@wardic/solid/hooks`, for `<Presence ref>`. */
  createPresence,
  /** @deprecated The main entry's presence handle goes at 3.0: `createPresenceRef()` from `@wardic/solid/hooks`, for `<Presence ref>`. */
  type Presence,
  type PresenceEvent,
  type PresenceEvents,
} from "./presence-handle.ts"
export type { PresenceMode, PresenceRecord } from "@wardic/dom/unstable/PresenceController"
// `usePresence`, `useIsPresent`, `usePresenceData`, `PresenceContext` and `usePresenceContext` were deleted at the owner's
// word (probe: behaviour-runes, after the scopes round; the gap grill's Q52): what cares about leaving has a ward, one with
// no motion if it needs none, and reads its `exiting()` and takes its `hold()`. Solid 1's stay.

/**
 * Layout (ADR-0009, ADR-0010): a ward's `layout`, `layoutId`, `layoutScroll`, `layoutRoot` and
 * `layoutAnchor` register its projection node; `<LayoutGroup layoutDependency>` re-measures them all.
 * `<LayoutGroup>` is a utility over the hooks' `createLayoutGroup` (probe: behaviour-runes, the scopes
 * round's Q44).
 */
export { LayoutGroup } from "./hooks/group.tsx"
export { measureLayoutBox } from "@wardic/dom/ProjectionSystem"

/**
 * Sensors (#209 PR 3's Q1): each a ref that's also its reading. `createHover`, `createPress`,
 * `createFocus`, `createInView` and `createDrag` attach to the element they're given as a ref;
 * `createReducedMotion` follows the user's preference, `createReducedMotionConfig` the nearest config's
 * setting over it, and `createPageInView` whether the page is shown (#443).
 */
export {
  /** @deprecated `createDrag` goes at 3.0: a hook ward's `dragging()` and its `drag` events (`when("drag")`), `createWard` from `@wardic/solid/hooks`. */
  type CreateDragOptions,
  createInView,
  createPageInView,
  createReducedMotion,
  createReducedMotionConfig,
  type Sensor,
} from "./sensors.tsx"
export {
  /** @deprecated `createDrag` goes at 3.0: a hook ward's `dragging()` and its `drag` events (`when("drag")`), `createWard` from `@wardic/solid/hooks`. */
  createDrag,
} from "./drag-sensor.tsx"
export {
  /** @deprecated `createFocus` goes at 3.0: a hook ward's `focusing()`, `createWard` from `@wardic/solid/hooks`, spread on its element or handed one by a rune's `subject`. */
  createFocus,
} from "./focus-sensor.tsx"
export {
  /** @deprecated `createHover` goes at 3.0: a hook ward's `hovering()`, `createWard` from `@wardic/solid/hooks`, spread on its element or handed one by a rune's `subject`. */
  createHover,
} from "./hover-sensor.tsx"
export {
  /** @deprecated `createPress` goes at 3.0: a hook ward's `pressing()`, `createWard` from `@wardic/solid/hooks`, spread on its element or handed one by a rune's `subject`. */
  createPress,
} from "./press-sensor.tsx"
// `createCycle` (#443, Motion's `useCycle`): one of a list of states at a time, stepped through.
export { createCycle, type Cycle } from "./cycle.ts"

/** Reactive bridges (ADR-0006): a core `Stream` or an Effect `Atom` as an accessor. */
export { fromAtom, streamToSignal } from "./bridge.tsx"
export type { WardicDragTransition, WardicLayoutBox, WardicScaleCorrector, WardicTransformPoint, WardicTransformTemplate, WardicViewport } from "@wardic/dom/unstable/WardConfig"
export type { WardicBoundingBox, WardicDragConstraints, WardicMeasureDragConstraints } from "@wardic/dom/unstable/DragConstraints"
// Drag controls (#431, Motion's `useDragControls`): a drag started from a handle or a track.
export {
  /** @deprecated `createDragControls` goes at 3.0: `createGrip(row)` from `@wardic/solid/hooks`, a rune of the grip's own ward. */
  createDragControls,
  /** @deprecated `createDragControls` goes at 3.0: `createGrip(row)` from `@wardic/solid/hooks`, a rune of the grip's own ward. */
  type WardicDragControls,
  /** @deprecated `createDragControls` goes at 3.0: `createGrip(row)` from `@wardic/solid/hooks`, a rune of the grip's own ward. */
  type WardicDragControlsOptions,
} from "@wardic/dom/unstable/DragControls"
// Imperative animation (#433, Motion's `useAnimate`): an Animation scope with `settled()`, its `animate` and its Playback controls.
// `WardicAnimationScope` on both bindings, each its own (#618, P1), as `isValidWardicProp` is.
export {
  createAnimate,
  type WardicAnimate,
  type WardicAnimationScopeV2 as WardicAnimationScope,
  type WardicAnimationSequence,
  type WardicAnimationSubject,
  type WardicElementSegment,
  type WardicScopeLanding,
  type WardicSegment,
} from "./create-animate.tsx"
export {
  createBatch,
  type WardicBatch,
  type WardicBatchConfig,
  type WardicBatchEvents,
  type WardicBatchMember,
  type WardicBatchMemberProps,
  type WardicBatchPointInfo,
  type WardicBatchPressInfo,
  type WardicKeyedBatch,
  type WardicKeyedBatchConfig,
} from "./create-batch.tsx"
export type {
  WardicBatchExit,
  WardicBatchGesture,
  WardicBatchKey,
  WardicBatchLanding,
  WardicBatchSegmentTarget,
  WardicBatchSegmentValue,
  WardicBatchStop,
  WardicBatchSubject,
  WardicBatchTarget,
  WardicBatchTransition,
  WardicBatchValues,
} from "@wardic/dom/unstable/BatchMembers"
export type {
  WardicAnimateOptions,
  WardicAnimationEnd,
  WardicBatchSegment,
  WardicFunctionSegment,
  WardicPlaybackControls,
  WardicPlayState,
  WardicSegmentOptions,
  WardicSegmentTarget,
  WardicSequenceLabel,
  WardicSequenceOptions,
  WardicSequenceTime,
} from "@wardic/dom/unstable/Imperative"
export { createAnimationControls } from "./create-animation-controls.ts"
export type { WardicAnimationControls, WardicControlsDefinition } from "@wardic/core/unstable/AnimationControls"


/**
 * Live values (#130, ADR-0043; #209 PR 3's Q2): core's `LiveValue` helpers as accessors. One derived
 * on an Atom (a ward's `read(key)`, another helper's) carries it, so a `style` given it is written in
 * the frame its source moves. `createAnimationFrame` tells a callback each frame, and `createWillChange` makes a
 * `willChange` that turns on as its element animates (#443).
 */
export {
  createAnimationFrame,
  createFollowValue,
  createSpring,
  createTime,
  createTransform,
  createVelocity,
  createWillChange,
} from "./live-value.tsx"
export { createScroll, type ElementSource, type ScrollOptions, type ScrollValues } from "./live-scroll.tsx"
/** Frame effects (#884, ADR-0073 decision 19): an app's own code in Wardic's frame, after its writes and before paint. */
export { createFrameEffect } from "./frame-effect.tsx"
export type { FollowAccessor, FollowValueOptions, Live, LiveSource, SpringAccessor, WillChange } from "@wardic/dom/unstable/LiveStyle"

/**
 * `<Reorder>` (ADR-0020, ADR-0037; #209 PR 3b): `reorderGroup(config)` and `reorderItem(list, config)`,
 * refs carrying their props as a ward is, and Motion's `Reorder.Group` / `Reorder.Item`, the hooks'
 * utilities over `createReorder` (probe: hooks-first, the Reorder round).
 */
export { Reorder } from "./reorder-components.tsx"
// `ReorderGroup`, `ReorderGroupEvents` and `ReorderElementTag` the Batch pair names too, so the Batch round decides them.
export {
  /** @deprecated `reorderGroup` and `<Reorder.Group>` go at 3.0: `createReorder({ each, onReorder })` from `@wardic/solid/hooks`, spread on the list. */
  type AnyReorderGroup,
  /** @deprecated `reorderItem` and `<Reorder.Item>` go at 3.0: `list.item(value)`, a rune of the row's ward (`createReorder` from `@wardic/solid/hooks`). */
  type AnyReorderItem,
  /** @deprecated `reorderGroup` and `<Reorder.Group>` go at 3.0: `createReorder({ each, onReorder })` from `@wardic/solid/hooks`, spread on the list. */
  type GroupRefCallback,
  type ReorderElementTag,
  type ReorderGroup,
  /** @deprecated `reorderGroup` and `<Reorder.Group>` go at 3.0: `createReorder({ each, onReorder })` from `@wardic/solid/hooks`, spread on the list. */
  type ReorderGroupComponentProps,
  /** @deprecated `reorderGroup` and `<Reorder.Group>` go at 3.0: `createReorder({ each, onReorder })` from `@wardic/solid/hooks`, spread on the list. */
  type ReorderGroupConfig,
  type ReorderGroupEvents,
  /** @deprecated `reorderGroup` and `<Reorder.Group>` go at 3.0: `createReorder({ each, onReorder })` from `@wardic/solid/hooks`, spread on the list. */
  type ReorderGroupOf,
  /** @deprecated `reorderGroup` and `<Reorder.Group>` go at 3.0: `createReorder({ each, onReorder })` from `@wardic/solid/hooks`, spread on the list. */
  type ReorderGroupProps,
  /** @deprecated `reorderGroup` and `<Reorder.Group>` go at 3.0: `createReorder({ each, onReorder })` from `@wardic/solid/hooks`, spread on the list. */
  reorderGroup,
  /** @deprecated `reorderItem` and `<Reorder.Item>` go at 3.0: `list.item(value)`, a rune of the row's ward (`createReorder` from `@wardic/solid/hooks`). */
  type ReorderItem,
  /** @deprecated `reorderItem` and `<Reorder.Item>` go at 3.0: `list.item(value)`, a rune of the row's ward (`createReorder` from `@wardic/solid/hooks`). */
  type ReorderItemComponentProps,
  /** @deprecated `reorderItem` and `<Reorder.Item>` go at 3.0: `list.item(value)`, a rune of the row's ward (`createReorder` from `@wardic/solid/hooks`). */
  type ReorderItemConfig,
  /** @deprecated `reorderItem` and `<Reorder.Item>` go at 3.0: `list.item(value)`, a rune of the row's ward (`createReorder` from `@wardic/solid/hooks`). */
  type ReorderItemLayout,
  /** @deprecated `reorderItem` and `<Reorder.Item>` go at 3.0: `list.item(value)`, a rune of the row's ward (`createReorder` from `@wardic/solid/hooks`). */
  type ReorderItemOf,
  /** @deprecated `reorderItem` and `<Reorder.Item>` go at 3.0: `list.item(value)`, a rune of the row's ward (`createReorder` from `@wardic/solid/hooks`). */
  reorderItem,
  type ReorderBatchColumnSize,
  type ReorderBatchGap,
  type ReorderBatchGroup,
  type ReorderBatchGroupProps,
  type ReorderBatchItemProps,
  type ReorderBatchItemSize,
  type ReorderBatchSizing,
} from "./reorder.tsx"

/**
 * Motion's easing functions, by Motion's names (#360, ADR-0052), so a port's imports carry over:
 * `import { easeOut, cubicBezier } from "@wardic/solid"`. An `ease` also takes the names as
 * strings (`ease: "easeOut"`) and a bézier's four numbers. The Penner set and `Easing.spring` are
 * in `@wardic/core/Easing`.
 */
export {
  anticipate,
  backIn,
  backInOut,
  backOut,
  circIn,
  circInOut,
  circOut,
  cubicBezier,
  easeIn,
  easeInOut,
  easeOut,
  steps,
} from "@wardic/core/Easing"
export { stagger, type WardicStaggerOptions } from "./stagger.ts"
export { arc, type WardicArcOptions } from "./arc.ts"
