# Pipeable core API

How core's API is shaped: the way Effect organises its own modules, so `pipe` is how anything in core composes. Set in #93 and recorded, with the reasons and measurements, in [ADR-0028](../adr/0028-pipeable-core-api.md). How the code inside each function is written is [`effect-first.md`](effect-first.md).

**Scope.** `packages/core/src`. The bindings' Tier 1 (`createWard`, `wardic.create`, the `createX` primitives) is Effect-free Solid API and stays out; dom's own Effect-typed exports are #69's question. Rule 5 holds wherever code calls core.

**Where core stands.** #93's slices have moved core's existing API onto these rules: #94 (the `Machine` module), #95 (every other export in its module, and the lint), #96 (the Reorder group) and #97 (`Values`' operations). New API follows them. Breaking changes are taken outright: core is unpublished, so an old name or a positional signature goes with no deprecated alias.

## The rules

1. **Every export lives in a module,** one file per module at `packages/core/src/<Module>.ts`, in PascalCase, named for a data type or a CONTEXT.md term (`Machine`, `Frame`, `Values`, `Easing`, `Box`, `Reorder`, …).
   - Implementation that two or more modules share lives in `src/internal/`, which `package.json`'s `exports` keeps unimportable from outside core.
   - The root, `src/index.ts`, is `export * as Machine from "./Machine.ts"` lines and nothing else.
   - **A name doesn't repeat its module:** `Arc.Path`, `Stagger.Options`, `AutoScroll.State`, `Projection.KEY`, not `Arc.ArcPath`. The module's own type keeps the module's name, as effect's do: `Box.Box`, `Clock.Clock`, `Frame.Frame`.
2. **A data type core builds,** one a caller never writes as a literal (`Machine`, the Reorder group), is `Pipeable`, as `effect/Duration` and `effect/Option` are:
   - a `TypeId` string, `"~@wardic/core/<Module>"`, with a variance marker for its type parameters;
   - a prototype holding the `TypeId`, `pipe` (`pipeArguments`) and `Inspectable.BaseProto`, with a `toJSON` that shows what identifies the value;
   - `make` and the module's constructors, `Object.assign(Object.create(Proto), fields)`;
   - an `isX` guard (`hasProperty(u, TypeId)`);
   - no `Equal` or `Hash` unless the value compares structurally;
   - `Pipeable`, never `Effectable`: nothing on the per-frame path is an Effect (ADR-0027, decision 8).
3. **A plain shape stays plain.** A shape callers write (`Values`, an option bag, an `Easing`, an `InterpolatorEntry`), or one a step allocates every tick (`Frame`), has no prototype. Its module holds its type, its guards and its operations, as `effect/Record` does over plain records.
   - **A data type a caller may also write as a literal** is rule 2's, with its fields as its own properties: `Rune.make(config)` copies the config's property descriptors onto its prototype's object, so `fadesIn.pipe(…)` works and its keys read as a config's, and every operation that takes one takes a plain literal too. A spread of one is then a literal, still valid, so the spread pitfall below doesn't apply to it (ADR-0078, decision 2).
4. **An operation that takes its module's type first, and more arguments besides, is `dual`:** `Machine.map(m, f)` and `m.pipe(Machine.map(f))` both work.
   - Fixed arity: `dual(2, (self, f) => …)`.
   - Optional arguments: tell the forms apart by the first argument, `dual(isMachine, …)`, as `Stream.withSpan` does (`effect/Stream.js:7181`).
   - **The per-frame path stays positional.** `dual` and `pipe` run when a value is built, never per step: math, the easings, the steppers, `Box`'s geometry, the blenders keep plain positional signatures, inside their modules (ADR-0028, decision 7).
   - **Core's `dual`, not Effect's** (#460, ADR-0028 *Amendment (#460)*): `import { dual } from "./internal/dual.ts"`, the same two forms, told apart without `arguments`, so a data-first call allocates nothing. By arity, `dual(2, …)` / `dual(3, …)`, when the last argument is never `undefined` (one that is reads as data-last); else by the first argument, `dual(isMachine, …)`, which an optional argument needs too. Core's own code calls an operation data-first on the hot path ([`effect-first.md`](effect-first.md), *The hot path*).
5. **Code in the repo imports subpaths:** `import * as Machine from "@wardic/core/Machine"`, as core imports `effect/Option`. The root's namespaces are for users.
   - **Inside core, a module imports another relatively,** as a namespace: `import * as Clock from "./Clock.ts"`. The bench copies a core's `src` without its `package.json`, where `@wardic/core/Clock` would resolve to the working tree's core (#95).
   - **A local name that a module's would hide** takes `Core` before it: solid's `Reorder` component sits beside `import * as CoreReorder from "@wardic/core/Reorder"`.
   - **A local name that a dom module's would hide** gives that module `Dom` before it, in a binding (#777): solid's `LayoutGroup` component sits beside `import * as DomLayoutGroup from "@wardic/dom/unstable/LayoutGroup"`, and its drag sensor, which names core's `Drag`, takes dom's `unstable/features/Drag` as `DomDrag`. The prefix is the local name's only: the module keeps its own name, with no `Dom`, as the `unstable/` section below says.

Services keep Effect's own shape, a `Context.Service` and its `Layer`, which already composes through Effect.

## Machines

A Primitive is its machine, built by its constructor in the `Machine` module (`Machine.tween`, `Machine.springValues`, …; `springBlend` and `animateValues` return an `Effect` needing the `InterpolatorRegistry`). It has two drivers: `Machine.toStream` (a `Stream` over `Clock.ticks`) and `Machine.run(sink)` (the Frame loop). Each opens the machine's one span per run.

- **Compose with the combinators,** `dual` where they take more than the machine: `map`, `concat`, `delay`, `holdAfter`, `clampDt`, `withSpan`, and `run`; `concatAll` takes an array of machines, and `forever` the machine alone.
- **A combinator's `start()` starts its inner machine and resolves everything once; its step makes plain calls only,** in effect-first.md's per-frame forms. It allocates only the Frame it returns, and only when it changes it.
- **Defaults add no layer:** `delay(0)`, `holdAfter(0)` and a one-interval `concatAll` return their input.
- **A Frame handed to a sink is the run's until the next tick.** A sink that keeps a Frame, its `value` or its `velocity` copies it: `springValues`, a tween, the blends and `keyframesValues` rewrite one Frame per run each tick (ADR-0030, decision 11 and *Amendments (#895, #1031)*). `Machine.run`'s settled Frame is stable, and `Machine.toStream` hands each Stream consumer its own.
- **`withSpan` replaces the span,** it doesn't nest one: a machine's span is data until a driver opens it.
- **A combinator needs a caller.** Add one when something uses it, not before.
- **A layer is a call per element per frame.** Each combinator's step is one function shared by every machine, so V8 doesn't inline the call inside it. A constructor keeps a per-step concern inline in its leaf rather than as a layer: the `MAX_DT` clamp is each leaf's `Math.min` and `delay`'s hold, not `clampDt` (ADR-0028, *Implementation in #94*). Count a constructor's layers against main's, and run the bench.

## dom (ADR-0041)

`@wardic/dom` follows the same rules, for binding authors (#132):
- **One module per concept,** at `@wardic/dom/<Module>`. The root re-exports each as a namespace and keeps `DomLive`, `CheckFrames` (core's, #586), `FrameLoopMetrics` (core's `FrameLoop.layerMetrics`, #518), `WardicSpans` (core's `Spans.layer`, #746) and `VERSION` for an app. Repo code imports the subpaths, and `internal/` isn't exported.
- **The DOM's implementations of core's services** take Effect's platform prefix and hold their Layer: `DomRenderer.layer`, `DomInput`, `DomProbe`, `DomScrollSource`, `DomClock`, `DomAnnouncer`, `DomInterpolators`, `DomPositionalKeys`, `DomDefaultTransition`. `DomKeyRules` takes the prefix too, but holds no Layer: its Key rules are what `DomInterpolators.layer` installs.
- **dom's own concepts** take the glossary's names: `FlushGate`, `ProjectionSystem`, `ReorderController`, `Style`, `Svg`, `Color`, `Variables`, `OwnValues`, `KeyboardPress`, `Report`. No dom module repeats a core module's name.
- **A member drops its module's noun:** `FlushGate.make`, `FlushGate.inert`, `Style.starting`.

## `unstable/` modules (ADR-0071, decision 5; #672)

Core's and dom's `unstable/<Module>` subpaths hold the code a second binding needs, lifted out of `@wardic/solid`: public, with no semver promise, for Wardic's own packages. A module there keeps the shape it had where it came from (#672's build grill, Q5): its names, its exports and its signatures, so rules 1–4 and dom's naming above don't reshape it until it leaves `unstable/`, if it ever does.
- **Named for its file,** in PascalCase (`spine.ts` → `Spine`), with no `Dom` prefix; a file that splits is named for each half (`Stops`, `Config` and `WardConfig`). Its members keep their names, the module's noun included (`DragControls.createDragControls`).
- **A Tier 2 face may re-export one under its own name:** `@wardic/dom/Report` re-exports `@wardic/core/unstable/Report`, `@wardic/dom/Style` re-exports `unstable/Stops`, so dom repeats core's `Report` there by design.
- **Imported as any subpath is** (rule 5): `import * as WardicServices from "@wardic/core/unstable/WardicServices"`, relatively inside core.
- **A port** (an Environment member core's `unstable/` names, #672) is named for its glossary term, beside a dom Tier 2 module of the same concept that holds the DOM's functions: core's `unstable/OwnValues` is the member, dom's `OwnValues` what the DOM reads with. The DOM's implementations of core's ports take the `Dom` prefix, as ADR-0041's do, in one module given together: `@wardic/dom/unstable/DomValues` (PR2-Q2), which a DOM binding's element code falls back to (PR2-Q4).
- **Long-lived parts are services built by Layers,** ended by their Scope, with plain functions per frame. A part made per use, such as a Reorder group's controller, is a scoped constructor over the context (`ReorderController.make`). A server's stand-ins are values (`FlushGate.inert`), plus a Layer for an Effect-run server.
- **Pure helpers are `dual` functions over plain records,** read left to right, the top layer first: `pipe(user, Style.over(defaults))` lays the user's style over the defaults.
- **A projector's patch is the projector's until its next call** (`unstable/Projector`): the Flush gate commits it before then, and a caller that keeps one copies it (ADR-0034, *Amendment (#1030)*). `Renderer.project`'s patch is the caller's.

## Checks

- **`bun run lint`** (#95): the root re-exports namespaces only (`src/index.ts`: no `export *` without a name, no named export), and dom, solid and test (src and test) and the bench don't import `"@wardic/core"` itself. Lint covers those packages for that one rule; the Effect-first rules reach them with #69.
- **`bun run typecheck`:** a data type written as a literal fails (TS2739: its `[TypeId]` and `pipe` are required), and an import of `@wardic/core/internal/…` doesn't resolve (`exports`, from #94). Each operation's two forms are pinned by a type test.
- **Review:** whether an operation is `dual`, whether a data type follows the pattern, and whether a per-frame function stayed positional.
- **`bun run bench:core --base main`** on the bench server, for anything on the per-frame path.

## Pitfalls

- **Never spread a data type.** `{ ...machine, span }` typechecks as a `Machine`, but a spread copies own properties only: the result has no prototype, so no `pipe`, and `isMachine` says false. Use the module's combinator (`Machine.withSpan`).
- **`andThen` is Effect's word for passing a value on.** A machine's sequencing is `Stream.concat`'s, so it's `Machine.concat`.
- **A machine built with a service is an `Effect<Machine>`:** compose it under the Effect, `Machine.springBlend(a, b).pipe(Effect.map(Machine.delay(0.1)))`, and run it with `Effect.flatMap(Machine.run(sink))`.
- **`Machine.delay` isn't the stepper's `delay`.** It holds, then passes the leftover time to an undelayed step, so a Frame after the hold can differ from the stepper's in its last bit (ADR-0028, decision 9). A leaf's own `delay` stays in its stepper.
