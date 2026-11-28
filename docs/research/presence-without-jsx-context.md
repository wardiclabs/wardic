# Presence without JSX or context

2026-11-28, branch `probe/hooks-first`. The question: can a presence for what its author doesn't remove (a router's page, children handed in) be done in Solid 2 with no JSX and no context, so what's underneath is Environment-agnostic? I read the sources below and ran nothing. Solid paths are under `node_modules/.bun/solid-js@2.0.1/node_modules/@solidjs/signals/dist/` (shortened to `signals/`) and `packages/solid/node_modules/` (`solid-js/`, `@solidjs/web/`, `@solidjs/router-2/`).

## Short answer

**Partly.** Solid 2 can't keep a swapped-out branch's owner alive except by holding the whole frame, which only gives `wait`. So on the DOM, something at the render position has to keep the leaving node in the output after its wards are disposed. That keeper can be a plain function over accessors, with no JSX.

Context isn't the DOM's. It's the reactive core's owner tree, and the Stage uses it already. Wards only need it for what they decide as they're made (`enter: false`, the server); finding exits by containment needs no context. On a Stage, presence with no JSX and no context exists already: a Scene object exits past its owner. What the Stage lacks is a scope that keeps a leaving parent in the scene until everything inside it has landed.

## 1. Disposal

**No API defers, intercepts or re-parents a disposal.**

- **An owner's death is synchronous and total.** `disposeChildren` recurses through the children and runs every cleanup. It strips each child's auto-dispose, since "Owner teardown is death regardless of the child's own lifecycle" (`signals/prod/core/owner.js:64-139`, `:89-96`). The only owner that outlives its creator is a detached root (`owner.js:325-365`), and that route is already ruled out.
- **Dormancy isn't keep-alive.** A lazy or ownerless memo (`core.js:479`) is torn down when its last reader goes (`graph.js:33-42`), and its children are rebuilt fresh on the next read (`owner.js:94-95`). A direct disposal is "death, not dormancy" (`owner.js:29-38`). `unobserved` is only a callback (`signals/types/signals.d.ts:170-171`, `:213-214`).
- **None of the other candidates keeps a swapped-out owner.** `createLoadingBoundary` keeps the same children alive behind a fallback (`boundaries.d.ts:112-113`), which hides content rather than swapping it. `createRevealOrder` only orders reveals (`reveal.d.ts:4-18`). `mapArray` disposes the rows it removes (`map.js:175`, `:483`), with no option to keep them (`map.d.ts`). `setSwapHook` and `isHidden` are `@internal` (`signals/types/index.d.ts:24`).
- **The one exception is the parked frame.** When a branch is swapped, its old children "park until this pass commits" (`core.js:187-196`, `parkChildren` at `:620-629`, `owner.js:13-19`). The commit waits while a pending read holds the frame: "the run on screen stays live until its replacement lands" (`solid-js/CHEATSHEET.md:617-620`). Router 2 holds a navigation this way when the new page reads something pending (`@solidjs/router-2/dist/routing.js:262-268`).

**How a presence could use the parked frame.** Its own memo, between `children()` and the output, sees the change. It starts the exits of the old children, which are still alive, and returns a promise of their landing. The router needs to do nothing: any pending read in the frame holds it. The limits:

- **`wait` only.** The new content *is* the held frame, so `pop` and the default (both on the page at once) can't be done this way.
- **The whole frame is held.** Every write in the same synchronous frame waits with it (`.claude/skills/solid-2.0/SKILL.md:67-70`). `isPending` reads true, and links show as pending, for as long as the exit runs.
- **Solid tells the leaving branch nothing.** Its cleanups run at the commit, after the exit. Awaiting them inside the hold deadlocks (`CHEATSHEET.md:620`). So the exits are started from a compute, where:
  - writing a ward's `show` is a write in an owned scope (it needs `ownedWrite`);
  - a later navigation can supersede the pass.
- **Unverified.** The parking paths are internal (`CONFIG_STAGED`, lanes). It needs a probe before anything rests on it.

The hold is Environment-agnostic in effect: a held frame keeps a Stage's Scene objects in the scene too, because their cleanups haven't run yet.

## 2. Registration without context

How each use of the context today would fare with a registry keyed by Subject (`PresenceController.ts` shortened to `PC`):

| Use today | Read when | Without context |
| --- | --- | --- |
| `register` (`ward.tsx:1534-1538`) | mount | A `WeakMap` by Subject. A leave already walks the leaving node (`PC:1025-1028`). |
| `wait`'s hold (`ward.tsx:1478-1483`) | mount | Already by containment (`PC:862`, `contains`): walk up to the held child, look it up. |
| `made`, `takeOverOf` (keys; `Spine.ts:100`, `ward.tsx:1555`) | element made, mount | `WeakMap`s by Subject. |
| `custom` (`PC:1673`) | the leave | The presence's own: no ward reads it. |
| `propagate` (`presence.tsx:111`, `:132`; `PC:1748-1779`) | creation, through the parent's `watch` | Find the parent by walking up from `anchor` at the first `present`. |
| Nested presences (nearest context) | creation | Each boundary marks its child roots, and a record belongs to the nearest marked ancestor: O(depth) per record at a leave. |
| `enter: false` (`blocksInitial`, `ward.tsx:1128-1132`) | the ward's creation | **Can't.** The ward has no Subject yet. A ref runs before the element is inserted (`CHEATSHEET.md:490`). A server has no tree (`presence.tsx:162-175`). |

A module-level "current scope" set around `within` doesn't survive Solid's deferred creation (lazy routes, `<Loading>` content, rows made later): that is the job owner context does.

**What a registry by Subject costs and gains:**

- **Cost.** Today a ward outside any presence keeps no record (`ward.tsx:1534`), and its frame write to a record is a no-op (`Spine.ts:1778-1780`). With a registry, every ward keeps a record. Each one updates it every frame, unless the record refers to the spine's snapshot instead of copying it. This is not measured.
- **Gain.** It finds wards made under another owner but rendered inside the leaving child, for example children that a library resolved above the boundary.

**Context isn't the DOM's.** `setContext` and `getContext` belong to `@solidjs/signals` (`index.d.ts:1`), and an owner takes its context from its parent as it's made (`owner.js:315`). The provider is a plain function (`solid-js/dist/solid.js:21-36`), so `within` can call it with no JSX. The Stage itself is found by context (`stage.ts:352`, `three/src/solid/scene-object.ts:101`).

## 3. Keeping leaving nodes without JSX

**Prior art: solid-primitives' transition group** ([source](https://github.com/solidjs-community/solid-primitives/blob/main/packages/transition-group/src/index.ts)).

- `createListTransition<T extends object>(source: Accessor<readonly T[]>, { onChange })` returns `Accessor<T[]>`. `createSwitchTransition` does the same for one value.
- It works on plain objects, with no context and no DOM call (only `isServer`).
- A leaving item stays in the list until its `done` or `finishRemoved` is called.

Solid's `children()` is two lazy memos and a `flatten` (`solid.js:40-54`): it resolves children and keeps nothing.

**Wardic already has this shape.** `rowsOf` (`hooks/wards.ts:189-394`) returns what's current plus what's leaving, over any item, with a ward per row. Both Environments use it (`hooks/stage.ts:314-319`). Q9 planned `<Presence>` as `children()`, plus `createWards` keyed by element, plus `subject` rows (`hooks-first-probe.md:1921`).

**Today's `AnimatePresence` works the other way.** It returns only the current children (`presence.tsx:139-150`, `PC:1706-1709`). Solid's renderer removes nodes outright (`@solidjs/web/dist/web.js:1879-1897`), and the controller puts each leaver back by hand afterwards (`PC:1321-1356`, `:1379-1381`). A keeper that returns current plus leaving lets the renderer keep them in place.

**A Stage has no rendered list.** Joining and leaving the scene are Wardic's own (`stage-ward.tsx:80-92`, `scene-object.ts:124-133`). A Scene object runs its exit on its own spine past its owner (`stage-ward.tsx:311-345`, `:634-650`).

**How generic the controller is:**

- **Core's protocol is generic** over the Subject (`core/unstable/PresenceRecord.ts:26`, `:117`).
- **The controller is DOM-typed:** maps keyed by `Element` (`PC:752-821`); walks by `getElementsByTagName` (`:1027`), `querySelectorAll` (`:1528`) and `parentElement` (`:1062-1068`, `:1450-1456`); `contains` (`:862`); `isConnected` and putting nodes back (`:1266-1356`); `popLayout`'s measuring (`:351-500`); the projection (`:720-733`).
- **In substance it's generic:** the exit drive over records and the variant tree (`:1056-1101`, but for one `parentElement` walk), the counting and events (`:760-847`), and keys and seeds by Subject (`:1511-1617`, apart from boxes).

## 4. Prior art in other frameworks

| | Keeps leaving content by | Boundary | Leaver's code |
| --- | --- | --- | --- |
| Svelte 5 | `pause_effect` marks the block `PAUSED`/`INERT` and destroys it once every outro has called back ([effects.js](https://github.com/sveltejs/svelte/blob/main/packages/svelte/src/internal/client/reactivity/effects.js)). Elements stay "until every transition in the block has been completed"; transitions are local unless `\|global` ([docs](https://svelte.dev/docs/svelte/transition)). | none | paused, not destroyed |
| Vue 3 | The renderer's `remove` hands `performRemove` to `transition.leave` ([renderer.ts](https://github.com/vuejs/core/blob/main/packages/runtime-core/src/renderer.ts)). `BaseTransition` is in runtime-core, renderer-agnostic. Only the root element's hooks run; nested elements need CSS and a `duration` ([docs](https://vuejs.org/guide/built-ins/transition.html)). | `<Transition>` sets hooks on the vnode | stopped first (`scope.stop()`) |
| Motion | `AnimatePresence` keeps exiting children's elements in its rendered list by key ([index.tsx](https://github.com/motiondivision/motion/blob/main/packages/framer-motion/src/components/AnimatePresence/index.tsx)). `PresenceChild` provides `isPresent`, `onExitComplete` and `register`, and waits for every registered descendant ([PresenceChild.tsx](https://github.com/motiondivision/motion/blob/main/packages/framer-motion/src/components/AnimatePresence/PresenceChild.tsx)). | component and context | alive: React keeps an instance its element still renders |
| Angular 20.2 | `animate.leave` on the element; Angular removes the element once the animation ends. Nested ones in the same template run first, but not inside a child component ([docs](https://angular.dev/guide/animations)). | none | — |

Svelte and Angular need no boundary because the framework itself defers the removal. Solid 2 has none of the three things they rely on:

- no third state for an owner, between alive and disposed (the parked frame ends at a commit, not at a callback);
- no deferred removal in `@solidjs/web`;
- JSX that makes its nodes once, so keeping an element doesn't keep its instance.

Wardic is where Vue is: the component is dead and its element is animated from a record. On top of that it has Motion's boundary.

## 5. Conclusion: the minimal core

- **On the DOM:**
  - no JSX: yes;
  - no keeper at the render position: no;
  - no context: yes, except for `enter: false` and the server.
- **On a Stage:** yes, already, one object at a time.

**The Environment-agnostic core:**

1. **A scope in core, over Subject `S`.** It registers records by Subject, and `leave(root, done)` runs every record inside `root` and calls `done` once all have landed. It also owns the counting, the events, the hold, and the keys and seeds. This is the generic half of dom's controller, moved.
2. **An Environment's tree.** On the DOM, elements, `getElementsByTagName` and `parentElement`. On three, `traverse` and `graphParentOf` (`three/src/solid/stage.ts:139`).
3. **A keeper, per Environment.** On the DOM, a function over a node list, with `popLayout`'s pinning as an option. On a Stage, holding back `membership.leave`.
4. **How a ward reaches its scope.** Through Solid's context, set by calling the provider: no JSX. Read once as the ward is made.

```ts
// core: no DOM, no JSX, no Solid
interface Tree<S> { readonly within: (root: S) => Iterable<S>; readonly parentOf: (s: S) => S | undefined }
interface ExitScope<S> {
  readonly register: (record: PresenceRecord<S>) => () => void
  readonly leave: (root: S, done: () => void) => void // every exit inside root, then done
  readonly blocksInitial: () => boolean
}
declare const makeExitScope: <S>(tree: Tree<S>, options: ScopeOptions) => ExitScope<S>

// the keeper, generic over the node: current plus leaving, as rowsOf and transition-group
declare const keepLeaving: <N>(source: Accessor<ReadonlyArray<N>>, leave: (node: N, done: () => void) => void) => Accessor<ReadonlyArray<N>>

// DOM `within`: Solid's provider called as a function, no JSX
const within = (build: () => JSX.Element) =>
  ScopeContext({ value: scope, get children() {
    const nodes = children(build)
    return keepLeaving(() => nodes.toArray().filter(isElement), (el, done) => scope.leave(el, done))
  } })

// Stage: no list. An object's removal waits for what's leaving inside it
membership.leave = (object) => scope.leave(object, () => object.removeFromParent())
```

**Trade-offs:**

- **Scope by context (recommended).** Wards outside any scope pay nothing. `enter: false` and the server work. Nested scopes resolve to the nearest. It misses wards made under another owner and rendered inside.
- **Registry by Subject.** It finds those wards. It costs every ward a record and its frame writes (unmeasured), and `enter: false` and the server break.
- **The parked frame.** It keeps leaving wards alive, so they could run their own exits. It only gives `wait`, holds the whole frame, and is unverified.

**What the current design gets wrong for a Stage:**

- **Nothing of the presence engine is usable by a Stage.** The engine is dom's. `within` returns JSX over `AnimatePresence` (`presence-scope.tsx:115-133`). A Stage ward registers with nothing (`stage-ward.tsx:20-22`).
- **Scene objects leave one by one.** Two cases, read from the code:
  - a parent that lands first takes its children out of the scene mid-exit;
  - a child with no `exit` is removed at once while its parent is still leaving (`stage-ward.tsx:331-332`, `scene-object.ts:132`).

  Dom's controller keeps a leaving root until everything inside it has landed (`PC:760-763`, `:941`).
- **A Stage has no scope features.** There are no scope events, no `wait` (the next page's objects join at once) and no `propagate`.
- **The shared hooks import the DOM.** `rowsOf` imports `popBoxOf` from dom (`wards.ts:47`, `:355-361`).

## Open questions

1. Does a pending read in a presence's memo hold a Router 2 navigation, with the old page parked and alive? An HP test would settle it. If it does, should `wait` use it, so the leaving wards run their own exits, see `shown()` false and hear their events?
2. What would a registry by Subject cost per ward? Measure it with `bench:solid` before choosing.
3. On a Stage, one scope per Stage (the scene graph is the containment), or one per `within`?
4. Should a ward registered with no scope be found by containment as a fallback, for children resolved above the boundary?
5. Can `popLayout` live in the DOM keeper alone? It measures before the change applies (`PC:1285-1298`), and the keeper sees the change first.
6. Is `enter: false` on a server kept? It's the one thing that makes context necessary.
