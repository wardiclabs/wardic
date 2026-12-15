# Rune and Ward in core: a Rune is a description, and a Ward is one run of it

ADR-0075 put one language under every binding: a **rune** says one thing about an animation, and a **ward** joins runes and drives one Subject. It gave the code for that layer to the Solid 2 session (its decision 7), and the code never reached core:
- the join is in solid-next's `packages/solid/src/hooks/rune.ts`;
- the ward is in `hooks/ward.ts`;
- both files' headers call themselves throwaway.

With Solid 2's hooks largely done, the owner moved the layer into core from the Effect UI session. The ask: a rune should give "animation and behaviour as a composable value", with "dual utilities which allow a Rune and a Ward to work similar to an Effect", following functional programming's practice and Effect 4's forms, so that the idea is reused across bindings.

**What the grill read:**
- solid-next at `64184d2f`:
  - the hooks' join (`rune.ts`), ward (`ward.ts`) and reads (`reads.ts`);
  - the page's base ward (`ward.tsx`, `wardWith`) and the Stage's (`stage-ward.tsx`, `wardOn`);
  - core's `Spine` and `unstable/Reactivity`.
- The storefront's runes: 166 `createWard` calls, for which utilities have callers.
- `effect@4.1.4`'s `Reducer` and `Arbitrary`.
- `effect@4.2.1`, the first release with Effect UI's `Renderer.onFlush` and `HtmlHead.style` (ADR-0076, *Amendment (#1124)*).
- One measurement: an Effect run for each ward's start.
- For PR 3's grill (the same day, P1 to P13), after solid-next's ADR-0077 made a scene's ward first: how the page's and the scene's wards live before, between and after their Subjects (`ward.tsx`'s `wardWith`, the hooks' `ward.ts`, `scene.ts`'s attach, `stage-ward.tsx`'s `wardOn`), what `@wardic/object` runs in Node, and how core keeps development's code out of a build today (`Spine`'s `diagnostics`).

## Decisions (grilled 2026-12-08, #1124)

The grill's Q6 and Q7 are Effect UI's alone and amend ADR-0076. This ADR records the rest, and PR 3's grill (P1 to P13), written into the decisions it changed.

### The model

1. **A Rune is a description, and a Ward is one run of it on a Subject** (Q2), as an Effect is to a Fiber.

   | Effect | Wardic |
   |---|---|
   | `Effect<A, E, R>`, a program | `Rune<A, R>`, mostly data: keys a ward reads. Only a behaviour holds an Effect, run once as its ward starts. |
   | `Effect.all` | `Rune.joinAll`: a list of runes joins into one rune, so a ward always runs one rune |
   | `Effect.runFork` → `Fiber` | `Ward.make(rune)` → `Ward`, then `Ward.attach(ward, subject)`. Each binding hides these steps: Solid's `createWard(...runes)` and its spread, Effect UI's keyed call and its mount. |
   | a Fiber finishes | a ward lives until its Scope closes, given its Subjects one at a time, reading its rune's changing keys and answering gestures |
   | `Fiber.await`, interrupt | its reads and events; `Ward.animate`, an Effect |

   - **The Rune is the only value you compose.** A ward's config is the rune it started from.
   - **The Ward is the glossary's:** one Subject's binding, made from a rune before it has a Subject, and given one by an attach (P1, decision 9), as ADR-0077 makes a scene's.
   - **Rejected:** a Ward definition as well (`Ward.define(...runes)`, with a third type for a run). It duplicates Rune, and the glossary's Ward would have to move to that third type. `Ward.make` makes the run itself. Effect UI's `Ward.make("Card", ...runes)` stays its binding's named headless component around one joined rune (ADR-0076 decision 5), which makes core's ward in its mount.

2. **A Rune is a Pipeable data type whose keys are its own fields** (Q3).

   ```ts
   const fadesIn = Rune.make({ initial: { opacity: 0 }, animate: { opacity: 1 } })
   fadesIn.animate                                      // still reads as a config
   fadesIn.pipe(Rune.join(lifts))                       // .pipe, like Effect's own types
   Rune.joinAll([fadesIn, { whileHover: { y: -4 } }])   // a plain literal is still a rune
   ```

   - **How it's built:** `Rune.make` copies the config's property descriptors onto `Object.create(RuneProto)`, so a getter stays live, then freezes it.
   - **The prototype:** the `TypeId` (`"~@wardic/core/Rune"`), `pipe`, `toJSON` and Inspectable's base. No `Equal` or `Hash`.
   - **A plain object literal counts as a rune** wherever one is taken. So `{ ...fadesIn }` is still a rune, with no "a spread loses the prototype" trap as a Machine has.
   - **Cost:** one prototype link per `Rune.make`, made once per module or hook. Nothing per frame. A made rune and a literal are two object shapes at the join's reads, which `bench:solid`'s mount gate watches.
   - **Rejected:**
     - a plain shape with a module of duals, as pipeable.md's rule 3 stood, which gives no `fadesIn.pipe(…)`;
     - an opaque value with the config in a hidden field, which makes a literal no rune and changes how every binding reads one.

3. **`Rune<A, R = never>`** (Q4): `Effect<A, E, R>` without the `E`.
   - **`A` is its keys,** as solid-next's `Rune` type already is: "its keys and no others". An Environment's declaration checks it (ADR-0075 decision 3): a key the Environment doesn't take is a type error where the rune is given to a ward.
   - **`R` is what its behaviours need.** Joining unions it, and starting a ward needs it, as `Effect.all` does.
   - **No `E`:** a behaviour's failure is a defect of its own ward (ADR-0074).
   - **No Environment parameter:** a rune fits an Environment by its keys.

4. **The join is a monoid** (Q5). ADR-0075's rule is associative, and the empty rune joins to nothing. The rule:
   - a later rune wins a key;
   - targets, `transition` and `style` merge key by key;
   - variants merge by name;
   - every `ref` runs, in order;
   - `props` join name by name.

   ```ts
   Rune.join(self, that)   // dual: fadesIn.pipe(Rune.join(lifts)); lifts wins a key both give
   Rune.joinAll(runes)     // Iterable<Rune> → Rune, left to right
   Rune.empty              // the rune that joins to nothing
   Rune.Reducer            // Reducer.Reducer<Rune>, as effect's Ordering.Reducer is
   ```

   - **The laws are property tests:** `join(join(a, b), c)` equals `join(a, join(b, c))`, and `join(empty, a)`, `a` and `join(a, empty)` are equal, by the keys they read.
   - **The name is the glossary's word** ("a Ward joins its Runes"). Effect's `Combiner` says `combine`, and `zip` there means a tuple.
   - **The joined rune reads across its parts when it's read,** as the hooks' join does today, and a ward keeps the hooks' fast path inside (the first rune, and overrides, `joinedOver`).

5. **A key's value may change: a value, a `Reactivity.Accessor` or a getter, read through the binding's Reactivity** (Q9).
   - Core's `unstable/Reactivity` (#672) is what each binding gives the binding-free modules: Solid's over its graph; Foldkit's getters over the latest delivery, re-checked once a patch (ADR-0071 decision 17).
   - **Solid tracks such a key.** Effect UI reads it again after each patch, as Foldkit did, though its idiom stays `props` from the Model (ADR-0076 decision 6).
   - **One `Rune` type serves both.** Otherwise Solid would need a wider one, and the key check would handle two.
   - **Still Solid's alone:** a signal made in a rune's body, the function rune, and the spread.
   - Amends ADR-0075 decision 2.

   ```ts
   // One rune, written once, works in both bindings
   export const opens = (open: () => boolean) =>
     Rune.make({ animate: () => (open() ? "open" : "closed"), variants: { open: { height: "auto" }, closed: { height: 0 } } })
   ```

6. **A behaviour is handed its ward, and its rune fills its place in the join when it returns** (Q10, Q25).

   ```ts
   const tilt = (degrees: number) =>
     Rune.behaviour(Effect.fnUntraced(function* (ward) {
       const rotateX = LiveValue.spring(0)
       yield* Ward.listen(ward, "hover", (point) => rotateX.set((0.5 - point.within.y) * degrees))
       return Rune.make({ style: { rotateX } })
     }))
   ```

   - **Its form is ADR-0075 decision 6's:** `Rune.behaviour((ward) => Effect<Rune, never, Scope | R>)`, written with `Effect.fnUntraced`.
     - The ward is an argument, so it's typed by its Environment, and `R` stays what the app needs.
     - Rejected: the ward as a service found in `R` (`yield* Ward.Current`), which would carry `Ward.Current` in every behaviour's `R` until the ward starts.
   - **Each behaviour has a slot** at its place in the runes' order, `Rune.empty` until the behaviour returns. Then its rune joins in place, so a later rune still wins a key, and the ward Retargets as it does when a key changes.
   - **A behaviour runs as its ward is made,** once, before any Subject, and ends with the ward's Scope. `Ward.makeUnsafe` runs it at once, as far as it goes.
     - One that returns without waiting is in the first frame: a spring and a listener, the usual case.
     - One that waits fills its slot later. Meanwhile its keys start from `initial`, or from the key's identity, as on a server, where no behaviour runs (ADR-0075 decision 6).
   - **On Effect UI,** behaviours run from the ward's Subscription (ADR-0076 decision 15), so their slots fill after the first render.
   - **A binding's own runes use the same slots** (P9). A part core reads no keys of, and that isn't a core behaviour, is a slot the binding fills: `Ward.fill(ward, part, rune)` (dual) joins `rune` in the part's place. Solid's function rune (`{ [RUNE]: fn }`) is one: the ward is made first, then each function rune is called with the real ward and fills its slot, still in `createWard`'s body, so before the first frame. Filled later, the ward Retargets.
     - That retires the hooks' stand-in ward (`holderWard`, `earlyListening`), measured at about 0.5 KB and 3 µs a row, if `bench:solid` holds.
     - If it doesn't, the stand-in stays inside Solid's binding, and this rule is unchanged.

7. **A rune that carries an API: `Rune.withApi`** (Q8), `createRuneWith` in core.

   ```ts
   const carousel = Rune.make({ get animate() { return { x: `${-index() * 100}%` } } })
     .pipe(Rune.withApi({ index, next, prev }))   // Rune<{ animate }> & { index; next; prev }
   createWard({ drag: "x" }, carousel)            // the ward sees a rune
   carousel.next()                                // the app sees its API
   ```

   - **The API's members are non-enumerable and read-only.** The join and an Environment's key check never see them.
   - **Refused:** a member named like one of the rune's keys, or `pipe`. It's a type error, and throws in development (`WARDIC_RUNE_WITH_INVALID`).
   - **Every other operation returns a plain Rune, without the API,** as an Effect operation returns a new Effect. So `withApi` goes last in a pipe.
   - **On Solid,** `createRuneWith(rune, api)` is `Rune.withApi(Rune.make(rune), api)`.
   - **On Effect UI,** a utility with state is still a headless component (ADR-0076 decision 13), since setters don't fit TEA. `withApi` serves a rune whose API holds plain values.

8. **The first utilities: those with callers** (Q11). Each is `dual` and returns a new rune.

   | Utility | Meaning | Callers today |
   |---|---|---|
   | `make`, `empty`, `isRune`, `join`, `joinAll`, `Reducer` | decisions 2 and 4 | the join itself |
   | `behaviour(f)`, `withApi(api)` | decisions 6 and 7 | 10 function runes, 2 `createRuneWith` |
   | `transition(t)` | lays a transition over the rune's own, key by key | ~20 wards pair a motion rune with a transition-only rune |
   | `named({ initial: "closed", animate: "open" })` | moves the rune's targets under a leader's variant names, for a follower | ~8 runes rewrite "rises in" for each leader's names |

   ```ts
   const risesIn = Rune.make({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 } })
   const softRise = risesIn.pipe(Rune.transition({ type: "spring", bounce: 0 }))
   const risesWithMenu = risesIn.pipe(Rune.named({ initial: "closed", animate: "open" }))
   // → { variants: { closed: { opacity: 0, y: 12 }, open: { opacity: 1, y: 0 } } }
   ```

   **Left out until something calls them** (pipeable.md: "a combinator needs a caller"):
   - `mirror`: a ward the hooks show already exits by its `initial`, and the five negated copies each negate different keys;
   - `delay`: one caller;
   - `with`/`patch`: that's `join` with a literal;
   - `map`, `when`: no callers;
   - `provide`: waits for the first core behaviour that needs a service.

### The ward

9. **A ward is made from a rune, then attached to its Subject: Effects, with the same code run at once beneath them** (Q14, P1, P4, P5).

   ```ts
   Ward.make(rune, { parent, id }): Effect<Ward, never, Scope | Ward.Environment | R>
   Ward.makeUnsafe(rune, context, { parent, id }): Ward              // ended by Ward.endUnsafe(ward)
   Ward.attach(ward, subject, { fresh }?): Effect<void, never, Scope>   // detached as its Scope closes
   Ward.attachUnsafe(ward, subject, { fresh }?): () => void              // the detach handed back
   ```

   - **Wards first** (P1), as ADR-0077 has a scene's: the page's hooks already make a ward in a component's body and hand it its element at mount, and Effect UI's mount does the same.
   - **What's built where** (P5). Whatever depends on the runes alone is built at make: the join and its slots, the start, its Snapshot and the target, `show`'s state, the reads' rest values, and the behaviours. Whatever depends on the Subject is built at the attach: its start links and own values, the spine, a scene's variant parent from its graph (which wins over the binding's, given at make), the gestures, and the `ref`s.
   - **Before the attach,** nothing moves. A read gives its rest value (decision 10), waits hear only what comes after, and `Ward.animate` resolves at once.
   - **One Subject at a time** (P4). Attaching another moves the ward: the first's spine ends, and its `ref`s are undone once the new one's have run, as the page does today. The Snapshot carries over, so motion goes on, unless the attach says `{ fresh: true }`, as a scene's accessor Subject does. A ward detached is kept, and can be attached again.
   - **One ward a Subject:** a second ward attached to a Subject that has one is a development report, on every Environment (decision 13).
   - **Why two forms of each:** measured on the development box (quiet host, indicative, Bun and Node), an Effect run for each ward costs:

     | | Bun | Node |
     |---|---|---|
     | a plain function | 6 ns | 8 ns |
     | `Scope.makeUnsafe` and `closeUnsafe` | 10 ns | 9 ns |
     | `Effect.runSyncWith(ctx)(Effect.sync(…))` | 104 ns | 208 ns |
     | `runSyncWith` of a generator reading two services and adding a finalizer, in a Scope | 507 ns | 889 ns |

     A five-rune hooks ward costs about 6 µs, and the hooks were held within 5% of the ward before them, about 0.3 µs. An Effect run for each Solid mount would cost 8% to 15% alone.
   - **Both forms run the same code.** `make` is `Effect.contextWith` around `makeUnsafe`, with the ward's end added to its Scope, and `attach` the same around `attachUnsafe`. The name is Effect 4's (`Scope.makeUnsafe`, `Ref.makeUnsafe`).
   - **Solid** calls the unsafe forms with the Context its runtime resolves once, and ends the ward with `Ward.endUnsafe` from its owner's cleanup.
   - **The unsafe form takes no Scope** (3a's build): Effect 4 adds a finalizer to a Scope only through an Effect, an Effect run for every ward that the two forms exist to keep off Solid's mount. Its binding ends it, as `Scope.makeUnsafe`'s caller closes its own. Only a ward with behaviours makes a Scope, for them.
   - **Effect UI** calls `make` and `attach` in its mount's Effect, already a fiber, so with no `runSync` of its own.
   - **A server makes no ward** (P7). A binding rendering there writes its Environment's `starting(rune, …)` (decision 13) into its markup, and no behaviour, `ref` or feed exists there; on hydration it makes the ward and attaches it to the element it adopts, which starts from the look in the markup.

10. **The Ward is a Pipeable data type: its reads are members, tracked through the binding's Reactivity, and what does something is a module dual** (Q15, P5, P10).

    ```ts
    ward.shown(); ward.exiting(); ward.mounted(); ward.animating(); ward.read("x"); ward.atom("x")   // always
    ward.hovering(); ward.pressing(); ward.focusing(); ward.viewing(); ward.dragging()               // by its Environment
    ward.pipe(Ward.on("exitComplete", f))
    ```

    - **The data type:** `TypeId` `"~@wardic/core/Ward"`, a prototype holding the reads and `pipe`, no `Equal` or `Hash`, `Ward.isWard` (pipeable.md rule 2).
    - **Before the attach** (P5), `read(key)` gives the key's rest value: its `initial`, else what the Environment gives at rest (the page, its `style`), else the key's identity. `atom(key)` is a Live value made at once and fed once a Subject is drawn.

    - **How a read is tracked:** on its first read it makes a `Reactivity.trigger()`; each read calls `track()`, and a change calls `notify()`.
      - On Solid, `ward.hovering()` is a tracked read with no memo around it.
      - On Effect UI, the binding's Reactivity re-checks after each patch, and the Model still gets Messages (ADR-0076 decision 8).
    - **A ward has only the reads its Environment takes,** by type: a scene's ward has no `focusing` or `viewing`.
    - **Reads are calls on the ward,** as the hooks hand them out. What does something is a module dual (decisions 11 and 12).
    - Amends ADR-0075 decision 5: the reads come tracked, and the events are still wrapped by each binding.

11. **Events: one Input feed, three forms** (Q16).

    ```ts
    Ward.on(ward, "exitComplete", f): () => void                       // dual; called in the dispatch; a binding's form
    Ward.listen(ward, "hoverStart", f): Effect<void, never, Scope>     // a behaviour's, until its Scope closes
    Ward.events(ward, "tap"): Stream<TapInfo>                          // through InputFeed.toStream
    ```

    - **Each event is one core `InputFeed`** (ADR-0075 decision 5): no fiber, and nothing allocated per event.
    - **The names are the hooks':**
      - `hover`, `hoverStart`, `hoverEnd`, `pressStart`, `tap`, `tapCancel`;
      - drag's and pan's, `focusStart`, `focusEnd`;
      - `viewportEnter`, `viewportLeave`, `layoutStart`, `layoutComplete`;
      - `settled`, `error`, `exitStart`, `exitComplete`, `ready`.

      Only those the Environment takes exist, by type.
    - **Their payloads name no Environment's types.** `subject` replaces `element`, a pointer comes as `within` (a fraction of the Subject), and anything more is the Environment's own field.
    - **Each binding's wrapper is built on `Ward.on`:** Solid's `on`, `when`, `next` and `each`, and Effect UI's Messages.

12. **Driving a ward: `Ward.animate`, an Effect** (Q17).
    - `Ward.animate(ward, values, options): Effect<void>` is dual. It succeeds when the animation lands, and stops where it is when interrupted. Before the attach it starts nothing and succeeds at once (P1).
    - Effect UI's `Ward.Animate` Command wraps it (ADR-0076 decision 18).
    - The hooks don't drive a ward from outside today, and that doesn't change.

13. **`Ward.Environment`: one contract every Environment provides** (Q18, P3, P6, P8). It's a `Context.Service` grown from the Stage's `StageWardEnvironment`, which already extends core's `Imperative.AnimateEnv`, and each binding makes it once, from its Environment's constructor and its own pieces.

    | Member | What it gives | The DOM's today | The Stage's today |
    |---|---|---|---|
    | `AnimateEnv`'s fields | runtime, gate, reducedMotion, skip, positionalKeys, defaultTransition, and the own, measured and variable values | the provider's context and `valueReadsOf` | object's `stageEnvironment` |
    | `words` | the declaration: a runtime list, and a type `Ward.Environment<Words>` carries, which a rune's fit (decision 3), the reads and the events follow | `WARD_KEYS`, `PageKeys` | `STAGE_KEYS`, `StageKeys` |
    | `input`, `gesture(word)` | the Recognizers' feeds; a gesture's code may arrive late | dom's Features, through `GestureFeatures.serviceIn` | `env.input` and core's Recognizers |
    | `startLinksOf(subject)`, `leave(subject)`, `enter(subject)` (3a); its live routes and own words with 3b | per Subject: its start links, its live routes, its own words (`style`, `props`, `layout`, `pop`, `drag`), and its leave: what "off show" and "on show" again mean for it (P6) | `ElementSetup.startLinksOf`, `LiveStyle`, projection, `display: none` and `pop` | `baseHeld(startLinksOf)`, and the attach's hiding, `parent` and `dispose` (ADR-0077, decision 4) |
    | `starting(rune, tag)` | pure and safe on a server: the look a Subject starts with, before any Subject exists, which a binding writes as it renders | `Style.starting`, `drawnAtRest`, Appear, noscript | none |

    - **3a's build** (2026-12-08): the per-Subject member is three, each a function of the Subject (`startLinksOf`, `leave`, `enter`), as a binding gives them, where one `attach(subject, ward)` would hand a ward's insides to the Environment. With them `animate(subject, values, transition)`, the Environment's animation from code, which `Ward.animate` plays through; `reactivity`; and `diagnostics`, given in development alone. `Spine.heldOnce` is the Stage's `baseHeld`, now core's, which `ObjectWard` and the Stage's ward share.
    - **The binding gives its own pieces once, as services, and each Environment's layer reads them** (P8, amended by L1 on 2026-12-08). The binding's reactivity is `Reactivity.Reactivity`, a service it provides; its checks are `WardDiagnostics.WardDiagnostics`, a reference that's none unless a development build provides `WardDiagnostics.layer()`, so a production build ships none. Each Environment's layer (`ObjectWard.layer(runtime)`, 3b's `DomWard.layer`) reads them as it builds, into the one `Ward.Environment` a ward reads: a make still reads one service. A binding with two Environments, Solid's page and its scene, builds each one's layer into its own context, a ward being one Environment's, with the same pieces provided (`Layer.provide(binding)`): one reactivity and one set of checks across them. `ObjectWard.make(runtime, { reactivity, diagnostics })` stays for a binding that builds by hand. P8 had rejected a second service beside the Environment (`Ward.Binding`) as two things to provide for one setup; these are provided once for every Environment, not once each. Not done: the app-wide settings `Imperative.AnimateEnv` carries (`defaultTransition`, `positionalKeys`, `reducedMotion`) already come from each runtime's own services, and stay there.
    - **Each ward is given** (P8) its variant parent from the component tree, unless the Environment has one, a scene graph; its id, the same on a server and a client (Solid's `createUniqueId`, Effect UI's instance path); and its Scope.
    - **`show` is core's, leaving the Environment's** (P6). Core's ward holds `show`'s state (`shown()`, `exiting()`, `mounted()`), `exitStart` and `exitComplete`, the exit laid over the target it was shown at (`VariantTarget.exitOver`, `exit` defaulting to `initial`), and its `ref`s undone once the exit lands. What "off show" means for a Subject is the Environment's leave: the DOM's `display: none` or `pop`'s pin, nothing on `@wardic/object`, a scene's hiding or leaving its graph.
    - **Development checks are an input, never a flag** (P3). Core reads no `DEV` or `NODE_ENV`, as `Spine.makeSubjectSpine`'s `diagnostics` already has it. The ward's checks live in `@wardic/core/unstable/WardDiagnostics` (a second ward on a Subject; a read before the attach is no misuse, P5) and pass the spine its diagnostics in turn. They come through `Ward.Environment`, given in development or not at all, as each binding's build says: Solid's `DEV`, Effect UI's own. A production build ships none of it. Rejected: a `development` export condition on core (two builds of core, and Bun's `bun build` picks `development` by default), and `process.env.NODE_ENV` (not every bundler replaces it). `Rune.withApi`'s refusals stay in every build, having no Environment (decision 7).
    - **Code that arrives late:** a ward whose gesture, drag or layout code hasn't loaded starts without it and takes it once it lands, as the hooks' `features.pending` does. A page's first frame never waits.
    - **The spine's DOM-tinted options go behind `attach`,** where core never reads them: `tag`, `styleNow`, `live`, `projected`, `handoff` and `builtFeatures`. `dragAxis` becomes the `drag` word's own, so a scene's has `z`.
    - **Who provides it:** dom gives `DomWard.layer`, `@wardic/object` gives `ObjectWard.layer` for its plain Subjects.
    - **The name:** the glossary's Environment is the whole set of services, and `Ward.Environment` is the part of it a ward takes.

### Where, and in what order

14. **Modules in `unstable/`, re-exported by each binding** (Q12).
    - **The modules:** `@wardic/core/unstable/Rune`, `@wardic/core/unstable/Ward` and `@wardic/core/unstable/WardDiagnostics`, the DOM's `@wardic/dom/unstable/DomWords` and `DomWard`, and `@wardic/object/ObjectWard`, with no semver promise while Solid's hooks are a prerelease and Effect UI is 0.x. Their changesets are patches, so the fixed group's roadmap minors stay as they are.
    - **Apps never import core:** `import { Rune } from "@wardic/solid/hooks"`, or from `"@wardic/effect-ui"`. It's the same module, so a rune made through one is the other's.
    - **They move to stable** `@wardic/core/Rune` and `@wardic/core/Ward` when solid-next merges to main, which is its own milestone. A design system that targets both bindings imports core's then.
    - **Effect UI imports core's as `CoreWard`** beside its own `Ward`, its headless component (pipeable.md rule 5).
    - Amends ADR-0075 decision 8, which left `unstable/` open.

15. **This session builds the layer, on solid-next, and Solid's page wards move onto it** (Q1, Q21).
    - **Where:** on solid-next, since that's where the ward to move and core's newest Frame effects are.
    - **The page's wards move onto core in the same series,** so the layer has two users from day one.
    - **The Stage's ward follows in #1125:** `wardOn`, three's raycast input, a drag with `z` outside the spine, the attach's joining and leaving (ADR-0077, decision 4), and three's colour split (`@wardic/solid/three`'s host) as the Environment's `prepare(rune)`.
    - **Core is tested over `@wardic/object`'s plain Subjects from the start,** as ADR-0075 decision 4 asks.
    - **Rejected:**
      - the core layer first, with Solid moving later, which leaves two joins to drift;
      - Effect UI's binding building its own, which ADR-0075 rejected.
    - Amends ADR-0075 decision 7.

16. **The PRs and their seams** (Q22, Q23), each on solid-next under #1124:
    1. **Docs:** this ADR, ADR-0075's and ADR-0076's amendments, CONTEXT.md and pipeable.md.
    2. **`unstable/Rune`:**
       - the merge rules, moved out of `hooks/rune.ts`;
       - dom's declaration (object's comes with 3a, which first calls it);
       - Solid's `createRune` and `createRuneWith` on it, and `Rune` re-exported from `@wardic/solid/hooks`;
       - the `wardic/core-doc-words` lint over the layer's keys, with ADR-0036's amendment;
       - the site's runes reference and the `wardic-solid` skill.

       Seams:
       - the monoid laws, by `Arbitrary.checkEffect` (effect 4.1.4, no new dependency);
       - the join's rules, one case each;
       - the types: a rune's fit per Environment, `R` through the join, `withApi`'s refusals, and each dual's two forms.
    3. **`unstable/Ward` in two** (P2), with no Solid change:
       - **3a, the ward over `@wardic/object`, in Node** (P12): `unstable/Ward` (`make`, `attach`, `fill`, the reads, the events, `show` and exits, `ref`s, `animate`), `unstable/WardDiagnostics`, `Rune.behaviour` and its slots, `ObjectWard` with object's declaration, ADR-0055's amendment, and `wardic/layer-words` over the new modules. Seams (P13), red first, over object's plain Subjects with a test clock and a test Reactivity: W1 before the attach; W2 attach, move and detach, the Snapshot carried or `fresh`; W3 one ward a Subject, reported when diagnostics are given; W4 the join by object's words and tracked reads; W5 slots, `Ward.fill` and behaviours; W6 `show`; W7 the events' three forms; W8 `animate`; W9 every case through both forms; and the types.
       - **3b, the page and gestures:** `DomWard`, the gestures through `input` and `gesture(word)`, code that arrives late, `follow` and `followers`, `starting`, and the same cases through `DomWard` in a browser. It has a build grill of its own once 3a lands.
    4. **Solid's page `createWard` on `Ward.makeUnsafe` and `Ward.attachUnsafe`.** `wardWith`'s pulls from Solid's context become `DomWard`.

       Gates: every hooks suite unchanged and green (node, browser, server, hydration, three's Solid tests), `bun run size`, and `bench:solid` against `origin/solid-next` on a quiet host.

    PRs 2 and 3 are written red first. PR 4 is a move: the suites are its net, and a few are mutation-checked against the new wiring.

## Consequences

- **ADR-0075, *Amendment (#1124)*:** decisions 2 (decision 5 here), 5 (decision 10), 6 (decision 6), 7 (decision 15) and 8 (decisions 2 and 14).
- **ADR-0076, *Amendment (#1124)*:**
  - Effect UI in `effect@4.2.1`;
  - layout through `Renderer.onFlush`;
  - Appear through `HtmlHead.style`;
  - `Ward.animate` in core.
- **When PR 2's lint lands,** ADR-0036 gets its amendment. **When 3a's feeds land,** ADR-0055 gets its amendment, as ADR-0075's consequences said.
- **pipeable.md:** a data type a caller may also write as a literal (decision 2).
- **CONTEXT.md:**
  - **Rune** is a description a Ward runs;
  - **Ward** is one run of a Rune on a Subject;
  - **Behaviour** fills its place in the join when it returns;
  - **Ward environment** is new.
- **The diagnostic codes `WARDIC_RUNE_*` keep their names,** raised from core.
- **Runes stay frozen** as they are on the hooks: the rune itself, and in development the data inside it.
- **ADR-0077, wards first in a scene** (solid-next, the same day), makes a scene's ward with no Subject and gives it one at `stage.attach`, as a page's gets its own when its spread mounts. Core's `Ward` takes that shape (PR 3's grill, decision 9): made from a rune, then attached. A scene rune's `ref` is handed its Stage after its Subject, so a `ref` joined in core passes every argument on.

**Not decided here:**
- Effect UI's binding-level forms (ADR-0076);
- the Stage's move (#1125);
- `mirror`, `delay`, `map`, `when` and `provide`, until something calls them;
- the move to stable, with solid-next's merge.
