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
- For 3b's build grill (2026-12-09, cited here as 3b's Q1 to Q38):
  - Solid 2's page ward as it stands: `wardWith`, `wardMakerOf`, the hooks' Lifecycle and `variant-node.ts`;
  - dom's per-element pieces: `ElementSetup`, `LiveStyle`, `GestureFeatures`, `DragTrack`, the layout member, `PresenceController` and `AppearAnimations`;
  - Foldkit's element setup, the one page ward with no framework.

## Decisions (grilled 2026-12-08 and 2026-12-09, #1124)

The grill's Q6 and Q7 are Effect UI's alone and amend ADR-0076. This ADR records the rest, PR 3's grill (P1 to P13) and 3b's build grill (3b's Q1 to Q38), each written into the decisions it changed.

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
   - `props` join name by name;
   - `followers`, how a leader times its followers, merge key by key, and a ward reads them into `transition`'s `staggerChildren`, `delayChildren`, `staggerDirection` and `when`, and a variant's own into its own (`Rune.acrossConfig`, 3b's review, a1). The hooks read through core's.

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
     - **Its ward is typed by what its Environment takes** (3b's review, a2): `Rune.behaviour<T extends Ward.Takes = Ward.Base, R>`, named (`Rune.behaviour<DomWard.Takes>(…)`) or read off a typed ward, so a behaviour for the page's wards reads `hovering()`.
   - **Each behaviour has a slot** at its place in the runes' order, `Rune.empty` until the behaviour returns. Then its rune joins in place, so a later rune still wins a key, and the ward Retargets as it does when a key changes.
   - **A behaviour runs as its ward is made,** once, before any Subject, and ends with the ward's Scope. `Ward.makeUnsafe` runs it at once, as far as it goes.
     - One that returns without waiting is in the first frame: a spring and a listener, the usual case. Its ward's start, its Animation controls and its variant node are read once it has returned, so they see what it gave (3b's review, c2).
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
   Ward.make(rune, options?): Effect<Ward, never, Scope | Ward.Environment | R>   // options: decision 13's MakeOptions
   Ward.makeUnsafe(rune, context, options?): Ward                                 // ended by Ward.endUnsafe(ward)
   Ward.attach(ward, subject, { fresh }?): Effect<void, never, Scope>   // detached as its Scope closes
   Ward.attachUnsafe(ward, subject, { fresh }?): () => void              // the detach handed back
   ```

   - **Wards first** (P1), as ADR-0077 has a scene's: the page's hooks already make a ward in a component's body and hand it its element at mount, and Effect UI's mount does the same.
   - **What's built where** (P5). Whatever depends on the runes alone is built at make: the join and its slots, `show`'s state, and the behaviours. A slot filled before its first need gives its `show` again at once, off there with no leave, as at its make (PR 4's step 3: a Solid function rune fills its slot in the component's body, and the binding's watch of `show` may run after the first attach; the hooks' SO30). Its start, its Snapshot, its variant node and its Animation controls are worked out at their first need, its first read, its first attach or the first ward to follow it (PR 4's Q2), so what fills its slots before then is part of them; a follower takes its place with its leader at its make, so its leader counts it from its first Retarget. Whatever depends on the Subject is built at the attach: its start links and own values, the spine, a scene's variant parent from its graph (which wins over the binding's, given at make), the gestures, and the `ref`s.
   - **Before the attach,** nothing moves. A read gives its rest value (decision 10), waits hear only what comes after, and `Ward.animate` resolves at once.
   - **One Subject at a time** (P4). Attaching another moves the ward: the first's spine ends, and its `ref`s are undone once the new one's have run, as the page does today. The Snapshot carries over, so motion goes on, unless the attach says `{ fresh: true }`, as a scene's accessor Subject does. A ward detached is kept, and can be attached again.
   - **What an attach reads of the ward is read untracked; its `ref`s are not** (PR 4's step 2). They run as the binding's reactivity finds them, so a read in one is its author's to say, as the hooks' `wardWith` mount ran them and Solid reports a signal read there (their HR21). A binding attaches with no `untrack` of its own around it.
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
   - **A server makes no ward** (P7). A binding rendering there writes the look its Environment's module gives, pure (`DomWard.starting`, decision 13), into its markup, and no behaviour, `ref` or feed exists there; on hydration it makes the ward and attaches it to the element it adopts, which starts from the look in the markup.
     - The hooks' (PR 4's step 5): a ward core's ward runs in a browser renders on a server as `DomWard.starting` gives it, from its runes once its function runes have filled their slots, with its own style, its drag's defaults and its Appear slot over it, and hidden at rest where its `show` is off, as the hooks' `show` hid one there; it takes the one hydration id the browser's ward takes. Hydrating, the browser's ward's Starting style is the server's (the DOM's own projection, behind the page's `noscript` switch), so Solid, which writes none while it hydrates, has nothing else to write before the first commit; and a ward off show as the page opens has the server's `display: none` taken as its leave's, not its element's own, so it's on the page once it's shown.

10. **The Ward is a Pipeable data type: its reads are members, tracked through the binding's Reactivity, and what does something is a module dual** (Q15, P5, P10; amended by 3b's Q7, Q28 and Q36).

    ```ts
    ward.shown(); ward.exiting(); ward.mounted(); ward.animating(); ward.read("x"); ward.atom("x")   // always
    ward.hovering(); ward.pressing(); ward.focusing({ within: true }); ward.viewing(); ward.dragging()   // by its Environment
    ward.pipe(Ward.on("exitComplete", f))
    ```

    - **The data type:** `TypeId` `"~@wardic/core/Ward"`, a prototype holding the reads and `pipe`, no `Equal` or `Hash`, `Ward.isWard` (pipeable.md rule 2).
    - **Before the attach** (P5), `read(key)` gives the key's rest value: its `initial`, else what the Environment gives at rest (the page, its `style`), else the key's identity. `atom(key)` is a Live value made at once and fed once a Subject is drawn.
      - 3b built the `initial` and the identity. The Environment's rest value is one of PR 4's first seams (3b's Q36): an optional `restOf(key, config)` on the Environment, read past the Snapshot and before the identity, which `DomWard` answers from `style`, a Live value read as it is now (`ElementSetup.restingOf`). `@wardic/object` gives none.

    - **How a read is tracked:** on its first read it makes a `Reactivity.trigger()`; each read calls `track()`, and a change calls `notify()`.
      - **Its own state is told by three triggers** (PR 4's switch): its config's `changes`; its `show`'s state, `showing`, which `shown()`, `exiting()` and `mounted()` read, and its `animate` read off show, which is where its leave goes; and its motion, `motion`, which `animating()` reads. Its `show`'s watch writes `showing` and reads its config alone, its target's watch reads `changes` and `showing` and has its spine write `motion`, so no watch runs again on its own write (Solid's `EFFECT_WRITES_OWN_SOURCE`). Its node, reading its `animate` off show, hears `showing`, so its followers take the name it leaves by.
      - On Solid, `ward.hovering()` is a tracked read with no memo around it.
      - On Effect UI, the binding's Reactivity re-checks after each patch, and the Model still gets Messages (ADR-0076 decision 8).
    - **A ward is typed by what its Environment takes** (3b's Q7): `Ward<Takes>`, where `Takes` is the Environment's gesture words, its pointer events' own fields and its own words' events (decision 11).
      - A ward has only the reads and events its Environment takes: a scene's has no `focusing` or `viewing`, and `@wardic/object`'s none.
      - An Environment's own `make` types the ward it hands out through `Ward.typed` (`DomWard.make` gives a `DomWard`). Every ward is a `Ward.Any`, which the module's duals take.
      - Why: one ward at run time for every Environment, its reads on one prototype, with the type alone narrowing them. No Environment builds a ward of its own.
    - **A read asks for its gesture** (3b's Q28 for `focusing()`, the rest for parity with the hooks before PR 4). `hovering()`, `pressing()`, `focusing()` and `viewing()` ask for their gesture at their first read, before an attach too, so a read alone starts its watcher, as the hooks' reads do. `dragging()` asks for nothing: a ward drags by its own `drag` key, so no read loads drag's code.
    - **Focus is three states** (3b's Q28), folded from the moves its Environment tells (`focusMove`, decision 11) as `Recognizer.focus` folds them: on the Subject, on it or inside it, and shown.
      - `focusing()` counts a focus on it. `{ within: true }` counts one inside it too, a move between two places inside staying on. `{ visible: true }` counts only one the Environment shows, a keyboard's.
      - An Environment that tells no moves has its focus events' start and end say where the focus is.
      - Why: the hooks' `focusing(options?)` reads all three, and only the Environment sees which focus is shown.
    - **A press a drag took over is over** at the release, with neither a tap nor a cancel (`Ward.PRESS_TAKEN_OVER`, decision 11), as `wardWith`'s press layer has it. The hooks' `pressing()`, false from a drag's start, stays the binding's read over core's.
    - **Reads are calls on the ward,** as the hooks hand them out. What does something is a module dual (decisions 11 and 12).
    - Amends ADR-0075 decision 5: the reads come tracked, and the events are still wrapped by each binding.

11. **Events: one Input feed, three forms** (Q16; amended by 3b's Q5, Q6, Q11, Q26, Q28 and Q33).

    ```ts
    Ward.on(ward, "exitComplete", f): () => void                       // dual; called in the dispatch; a binding's form
    Ward.listen(ward, "hoverStart", f): Effect<void, never, Scope>     // a behaviour's, until its Scope closes
    Ward.events(ward, "tap"): Stream<Ward.PressEvent>                  // through InputFeed.toStream
    ```

    - **Each event is one core `InputFeed`** (ADR-0075 decision 5): no fiber, and nothing allocated per event.
    - **Core's names are the hooks'** (3b's Q5). Every ward tells `settled`, `error`, `exitStart` and `exitComplete`, and each gesture word its own:
      - hover: `hoverStart`, `hover`, `hoverEnd`;
      - press: `pressStart`, `tap`, `tapCancel`;
      - pan: `panSessionStart`, `panStart`, `pan`, `panEnd`;
      - drag: `dragStart`, `drag`, `dragEnd`, `directionLock`, `dragTransitionEnd`;
      - focus: `focusStart`, `focusEnd`, `focusMove`;
      - inView: `viewportEnter`, `viewportLeave`.

      Only those the Environment takes exist, by type (decision 10). A listener asks for its word as a `while` key does: `Ward.on(ward, "tap", f)` watches the press. A drag's events ask for nothing (PR 4's Q49): a ward drags by its own keys (the page's `drag`; `whileDrag`'s ask, which the page answers only where `drag` drags, Q55, decision 13), and a drag's listener hears a drag they turned on, as `wardWith`'s listeners and Motion's drag callbacks turn on none. So `createPress(ward)`, which hears `dragStart` to know a drag took its press over, and a hooks ward's `on("dragStart", f)` or `when("dragEnd")` bring no drag to a ward that never drags; before, each fetched drag's code there. `dragging()` asked for nothing already (above).
    - **An Environment's own words have events of their own** (3b's Q5, Q33), typed by its `Takes` and told through each Subject's setup's `Feed` (decision 13). The page's are:
      - `layoutStart` and `layoutComplete`, `layout` being the page's word and none of core's;
      - `ready`, told once every Feature the ward's own runes use is on the page, as the hooks' `when("ready")` waits for. `DomWard` tells it through its feed (PR 4's Q33), once an attach: as the spine is made where everything is there, else as the last lands. It waits for the gestures the ward asks for, its runes', its reads' and its listeners' (`SetupAt.asked`), its layout's where it wants a layout node, and the Features its binding gave it; a load that fails counts. Keeping it for a listener that comes after is the binding's.

      Amended at 3b's Q33: `ready` was listed with core's, but only an Environment that loads code late has anything to wait for.
    - **`settled` says what landed** (3b's Q26): `{ subject, definition, target, gestures }`.
      - `definition` is the change as Motion names it: the name its `animate` changed to, else the name of a gesture that came on, else its values.
      - `target` is the values it landed on, and `gestures` the gestures on, by core's words.
      - It's made only where something hears it, so a ward nobody listens to makes nothing at a landing. A landing for a change a later one took over tells none.
      - Why: the hooks' `settled()` hands it out, and their Lifecycle made the same.
    - **`focusMove`** (3b's Q28) is a raw move of the focus: `{ type, fromTarget, visible, staysWithin }`, a focus or a blur, on the Subject or inside it, shown or not, and for a blur whether the focus stays inside. Core folds it into its focus states (decision 10).
    - **Their payloads name no Environment's types** (3b's Q6).
      - Every event carries its `subject`, in place of `element`.
      - A pointer's carries `within`, where it was on the Subject as a fraction of it; a press's its `input`, a pointer or a key; drag's and pan's their `offset`, `delta` and `velocity`, and at their end `endedBy`; a focus's `focusedWithin` and `focused`.
      - Anything more is the Environment's own field, typed by its `Takes`: the page's `point`, in the viewport, and the platform's `event`.
    - **A press a drag took over** is told as `Ward.PRESS_TAKEN_OVER`: it turns the press off and reaches no listener (decision 10).
    - **Its own focus beside a focus within** is told as `Ward.OWN_FOCUS` (`{ subject, on }`, PR 4's step 2): it turns `whileFocus`'s entry and reaches no listener. A ward with both keys draws `whileFocus` while the focus is on it and `whileFocusWithin` while it's inside, its look's `focusStart` and `focusEnd` following within, each told once a change, `focused` naming what had the focus (the hooks' FWS5, FWS6 and FWS8, as `wardWith` watched both).
    - **A drag's hold on its translate keys** is told as `Ward.DRAG_HELD` (`{ subject, on }`, PR 4's storefront fix): on as the drag starts, off as its release hands `x` and `y` back, at its end or as a new target takes them from it (#340). It turns the Override stack's `dragging`, the spine's strip (ADR-0004), and reaches no listener. Where an Environment tells it, a drag's end turns `whileDrag` off and leaves the hold to it; where none does, the drag's start and end are the hold. `dragging()` reads the drag from its start to its end, not the release after it, as the hooks' did. The page tells it from its track's `setDragging`, as `wardWith` held its spine's `dragging`: a drag's end had turned it off on core's ward while its release still drew `x`, so a fly-out its `dragEnd` started took nothing from a snap back that drew on under it, and showed once the fly-out landed.
    - **A drag its controls cancel** is told as `Ward.DRAG_CANCELLED` (`{ subject }`, PR 4's Q45): the drag is over, its `whileDrag` off and `dragging()` false, as a drag's end turns them, and no listener hears it, as Motion's `cancel` turns `whileDrag` off and calls no `onDragEnd`. Where the Environment tells the hold, the cancel leaves it to it, as a drag's end does; where none does, the cancel hands the translate keys back. The page tells it at a sample its controls ended (`endedBy: "controls"`), after its track has handed `x` and `y` back. A word of its own, not the hold's off read as an end: the hold runs past a drag's end through its release, and a layout node's goes off before its `dragEnd` is told, so its off can't tell a cancel from an end on its way; and an Environment that tells no hold would have nothing to end a cancelled drag with. Before it, a cancelled drag kept `whileDrag` on and `dragging()` true, past the pointer's up, until its next drag.
    - **An Environment's callback words are listeners core calls** (3b's Q11): `onHoverStart`, `onTap` and the rest on the page, each read from the ward's runes as its event is told (decision 13's `callbacks`). One that throws is reported, and the ward goes on.
    - **Each binding's wrapper is built on `Ward.on`:** Solid's `on`, `when`, `next` and `each`, and Effect UI's Messages.

12. **Driving a ward: `Ward.animate`, an Effect** (Q17).
    - `Ward.animate(ward, values, options): Effect<void>` is dual. It succeeds when the animation lands, and stops where it is when interrupted. Before the attach it starts nothing and succeeds at once (P1).
    - Effect UI's `Ward.Animate` Command wraps it (ADR-0076 decision 18).
    - The hooks don't drive a ward from outside today, and that doesn't change.

13. **`Ward.Environment`: one contract every Environment provides** (Q18, P3, P6, P8; as 3a and 3b built it, 3b's Q4 to Q9, Q11 to Q15 and Q21 to Q31). It's a `Context.Service` grown from the Stage's `StageWardEnvironment`, which already extends core's `Imperative.AnimateEnv`, and each binding makes it once, from its Environment's constructor and its own pieces.

    | Member | What it gives | The page's (`DomWard`) | `@wardic/object`'s (`ObjectWard`) |
    |---|---|---|---|
    | `AnimateEnv`'s fields | runtime, gate, reducedMotion, skip, positionalKeys, defaultTransition, and the own, measured and variable values | `DomWard.Page`, filled from the binding's provider | the runtime's `stageEnvironment` |
    | `words` | the declaration's runtime list, by which runes join (decision 4); its type side is the declaration's keys (decision 3) and the Environment's `Takes` (decision 10) | `DomWords` | object's |
    | `reactivity`, `diagnostics` | the binding's own pieces (below) | the binding's | the binding's |
    | `setup(subject, at)` | each Subject's own, at its attach (below) | its Live style, start links, gate entry with `onUpdate` and the Appear handoff, layout node, drag's track and `pop` | its held Own values |
    | `gesture(word, given, config)`, `wants(config)` | each gesture's watcher, tracked, none until its code arrives; the gestures its own words ask for | hover, press, focus, in view, pan and drag, over dom's Features; drag only where `drag` drags | none |
    | `callbacks`, `targeted(values, given)` | its callback words, as data; each target its wards run, as it's resolved | Motion's `on…` callbacks; `colors`, brought by a wide-gamut colour | none |
    | `animate`, `leave`, `enter` | a Subject animated from code, which `Ward.animate` plays through; what "off show" and "on show again" mean for it (P6) | dom's animation from code, none on `DomWard.layerUndriven` (PR 4's Q14); `display: none`, and back | the runtime's; what its maker gives |

    - **3a's build** (2026-12-08): the per-Subject members are functions of the Subject, as a binding gives them, where one `attach(subject, ward)` would hand a ward's insides to the Environment: 3a's `startLinksOf`, which 3b's `setup` replaced, and `leave` and `enter`. `Spine.heldOnce` is the Stage's `baseHeld`, now core's, which `ObjectWard` and the Stage's ward share.
    - **Each Subject's setup is one record** (3b's Q4, grown through Q14, Q25 and Q27). `setup(subject, at)` is handed a `SetupAt`:
      - `config`, the ward's, read across its runes; `feed`, which tells the events of the Environment's own words; `given`, what the binding gave the ward, unread; `reactivity`, the ward's, which the setup's own watches of it are made with (PR 4's Q35);
      - `parent`, the context the ward inherits names and its default transition from (its variant node's), which a layout node's transition reads;
      - `id`, its gate id, and `recordFrame`, which tells its presence's record a frame written past the spine, a drag's;
      - `reducedMotion` and `skipAnimations`, the ward's own, its tree's else its Environment's, read where they're used: the page's layout node and its drag's release read them (3b's review, c3);
      - `hold`, a hold on the leave under way (below);
      - `asked`, the gestures the ward asks for, growing as they're asked: what the page's `ready` waits for (PR 4's Q33).

      It returns a `SubjectSetup`:
      - `links`, where each key starts, and `entry` and `registered`, its gate entry and values, where what rendered it drew its start. Whoever renders the Subject writes its start, and its ward writes it at the attach only where nothing did (PR 4's Q35). The page's are given where its binding says it draws an element's start (`DomWard.Given.rendersStart`), as the hooks do, in the server's markup as the page hydrates and in their spread's Starting style until the first commit, and where a server's Appear animation draws it (PR 4's storefront fix). An element nothing rendered, one already on the page a ward is attached to, has its start written by its ward, as a Subject of `@wardic/object`'s has. Why: the hooks' start, written again at the attach, was a write more a mount, committed over their Starting style a frame before they moved, where `wardWith` wrote none; under a server's Appear animation, that commit, a frame callback asked for at the attach, came before the frame loop's first tick where nothing else moved, took the animation off before the first frame had read how far it had got (ADR-0044 decision 6), and a follower hydrated late played its entrance again;
      - `spine`, the spine's options that are the Environment's own (`Spine.SubjectExtras`: `tag`, `styleNow`, `live`, `builtFeatures`, `projected`, `dragAxis`, `drag`, `handoff`), laid into the spine's one record, and core reads none of them. What changes after the spine is made, its drag's `projected`, `dragAxis` and `drag`, is a function, read where it's used: a getter there gave every Subject's options a shape of its own (PR 4's speed pass, F1);
      - `started(spine, now)`, told the spine before its first Retarget, for its `follow`;
      - `exiting(on)`, told as the ward's leave starts, and as it's over or turns round: where the page pins a `pop` (P6: what "off show" means is the Environment's);
      - `lifted`, a tracked accessor ORed into the drag entry's `dragged`, never `dragging`, so its translate keys stay the ward's, and into what its followers are handed: a keyboard reorder's lift holds `whileDrag` on (3b's Q25);
      - `turnable`, read as `show` comes back on while it leaves: a leave past its turning runs on to its end, and the ward comes back on show then (the page's `layoutId` twins already home, 3b's Q27);
      - `stop`, at the detach.

      Why one record: each new need is a field that's nothing where it isn't given, not another member for core to call in order (3b's Q4). An Environment gives what it has: object's gives `links` alone.
    - **Gestures: core's state, the Environment's watchers** (3b's Q5). Core owns each gesture's state, the Override stack's entries it turns, its reads and its events. An Environment gives `gesture(word, given, config)`, a tracked accessor of a `Watcher`, `(subject, feed, config) => stop`: none while its code hasn't arrived, or while the ward's `config`, its runes read live, gives the gesture nothing it could start.
      - **A word asked is the Environment's to answer** (PR 4's Q55). Core's `whileDrag` asks for the drag, as `@wardic/object`'s Environment, which has no `drag` key, watches a drag by it. The page drags by `drag` alone, so `DomWard` answers a drag only where the ward's `drag` drags, read live in its accessor and in `gestureSettled` and `ready`: a shared look's `whileDrag` (`createRune({ whileHover, whileDrag })`) on cards none of which drags fetches no drag (it fetched drag's chunk for each, as neither solid-next's hooks nor Motion did), and a `drag` that turns on later brings it then and starts the drag's watch. Before, a ward whose `whileDrag` had asked started its drag's watch while its `drag` was off, the track found no axis, and nothing started it again: it never dragged.
      - The ward watches the accessor, starts the watcher on its Subject as it lands, and stops it at a move or a detach, the gesture's state reset with it.
      - **The words watched** are those core's `while` keys ask for, those the Environment's `wants(config)` says its own words do (the page's `drag`, its callbacks), and those a listener or a read asks for (decisions 10 and 11). They're re-read as the runes change, so a gesture is asked for only once its key is there: watched where they can change, a slot or a behaviour to fill, or a key that asks given with its word not asked yet (`EnvironmentShape.wantsKeys` names the Environment's, PR 4's speed pass).
      - A watcher folds its Environment's input and tells each event through the `Feed`, with its whole payload (decision 11).
      - Drag is a watcher too (3b's Q15): the page's is dom's track, its constraints, controls and momentum the page's, while `dragging()`, drag's events and its Override stack entry are core's.
      - Why: a gesture's state, its reads and the Override stack mean the same in every Environment. The input, and its recognizers' options (constraints, `transformPagePoint`, a Reorder item's keys), are each Environment's own.
    - **The binding gives its own pieces once, as services, and each Environment's layer reads them** (P8, amended by L1 on 2026-12-08). The binding's reactivity is `Reactivity.Reactivity`, a service it provides; its checks are `WardDiagnostics.WardDiagnostics`, a reference that's none unless a development build provides `WardDiagnostics.layer()`, so a production build ships none. Each Environment's layer (`ObjectWard.layer(runtime)`, 3b's `DomWard.layer`) reads them as it builds, into the one `Ward.Environment` a ward reads: a make still reads one service. A binding with two Environments, Solid's page and its scene, builds each one's layer into its own context, a ward being one Environment's, with the same pieces provided (`Layer.provide(binding)`): one reactivity and one set of checks across them. `ObjectWard.make(runtime, { reactivity, diagnostics })` stays for a binding that builds by hand. P8 had rejected a second service beside the Environment (`Ward.Binding`) as two things to provide for one setup; these are provided once for every Environment, not once each. Not done: the app-wide settings `Imperative.AnimateEnv` carries (`defaultTransition`, `positionalKeys`, `reducedMotion`) already come from each runtime's own services, and stay there.
    - **What the binding gives each ward: `MakeOptions`** (P8; 3b's Q8, Q12 and Q24). Its Scope is its make's, and the rest are fields:
      - `id`, its gate id, the same on a server and a client (Solid's `createUniqueId`, Effect UI's instance path);
      - `follow`, the ward it follows, else `parent`, its variant parent from the binding's tree, unless the Environment has one, a scene graph;
      - `presence`, the presence it's under, from the binding's tree. Core builds the ward's record from its own exit and Snapshot at the attach, registers it, tells the presence the Subject was made with its `key` and whether it's a twin (PR 4's step 1: core had told no `key`), and seeds the spine from a leaver it takes over from. A binding that hands a Subject before the attach, as Solid's ref does while the presence matches a child back under its key with its leaver, tells it then too (`Spine.madeWith`); a presence that holds its first render at `animate` (`initial={false}`) starts it there. A ward with a `show` of its own gives that record no `exit` of its own (`presenceExitOf`): it leaves by its `show` alone, and a boundary above it runs none for it, as the hooks' have it (PR 4's switch, their HP30); a name its leader hands down is still its to take. A presence's mode, its tree and its components stay the binding's and dom's `PresenceController` (3b's Q12);
      - `reducedMotion` and `skipAnimations`, its tree's, read at each Retarget over its Environment's;
      - `given`, its Environment's own per ward, handed to its setup, its watchers and `targeted` unread. The page's is `DomWard.Given`: `transformPagePoint`, its layout group, its element style, its own Features, a Reorder item's drag and layout pieces, and `affectsLayout`, a presence's word on whether its leave tells the page's layout as it pops and goes (PR 4's step 2, the hooks' HP57).

      - `enter`, `false` for a ward with no entrance (PR 4's Q8): its first start is at its `animate`, through the path a presence's held first render takes, its `initial` still where it leaves to and enters from as it's shown again. A `fresh` attach starts from its `initial`. The hooks' `enter: false` is it. Its node hands its followers no `initial` either, so they start where its `animate` names (`VariantNode`'s `enters`, PR 4's step 2, the hooks' HP58). Read at its first need, as its start is worked out, not at its make (PR 4's step 3): the hooks work it out from what their function runes fill, after the make (their SO29);
      - `reactivity`, its own (PR 4's Q35): what its triggers, memos, signals and watches are made with, its variant node's and its setups' among them (`SetupAt.reactivity`), its Environment's where none is given. A binding gives one under a scope of the ward's own, a Solid owner, so what the ward made ends with it. An Environment's own loads, which outlive a ward, stay on the Environment's.
        - What the ward watches for its whole life, its `show` and its asks, it watches with that reactivity's `watchScoped` (PR 4's Q24, an addition to L1's `Reactivity`): a watch with no stop and no root of its own, ended as the scope its reactivity is made under ends, which a re-run of the computation it's made in leaves. Solid gives it as an effect under the ward's owner itself. A binding that gives none gets core's `Reactivity.watchScopedOf`, a `watch` whose stop the ward's end calls, and a ward on its Environment's reactivity, which outlives it, watches with `watch` alone, so nothing it watched outlives it. `watch` keeps its root and its stop, for what ends sooner: a Subject's target, its gestures' code, a setup's watches.
    - **Code that arrives late:** a ward whose gesture, drag or layout code hasn't loaded starts without it and takes it once it lands, as the hooks' `features.pending` does. A page's first frame never waits.
      - Where the provider gives none, a ward its binding gives the Features' loads brings one from inside the ward the first time one needs it (3b's Q22: dom's own table of loads, one load a page): the hooks' `createWard`'s, given `DomWard.LOADS` as `Given.loads`. A ward given none brings none (PR 4's Q16 (b)): a `makeWard`'s reads only its own Features and the page's, as `wardWith`'s did, a key whose Feature it lacks does nothing, and development says so once a provider (`WARDIC_FEATURE_MISSING`, in the binding's words, through `DomWard.LayerOptions.missing`, which Solid gives under its `DEV`). Its `ready` is told once nothing that could give the Feature is on its way.
      - A ward's own Features (`DomWard.Given.features`, a `makeWard`'s) are read first, so a ward handed them loads none and its gestures start at once (3b's Q29). While a load of its own is on its way, it waits for it, with nothing brought meanwhile (PR 4's step 2, the hooks' HY1).
      - `targeted(values, given)` does the same for a value (3b's Q30): told each resolved target just before its spine Retargets, the page brings `colors` the first time a target shows a wide-gamut colour, for a ward given the loads; for one given none, development says so, as a leg that meets one at an end does (#1106).
    - **Callbacks are data** (3b's Q11): `callbacks` lists each callback word as `{ key, event, args }`. Core reads the key from the ward's runes as its event is told and calls it with `args(event)`, so a callback a slot or a behaviour gives later is heard, and a replaced one is the one called. The page's are Motion's, called with what Motion's are, and declared `given` in `DomWords`, so none is read as an accessor: drag's five among them since 3b's review (c1). A read of one that throws, a getter's, is reported as a throwing call is (`WARDIC_CALLBACK_THREW`), and the callbacks after it are called.
      - Why data: core calls them where it tells the event, in one place for every Environment, and an Environment needs no listener of its own per ward.
      - A binding whose wards hear gestures through their events alone builds the page's layer with none (`DomWard.layer(page, { callbacks: false })`, PR 4's Q1): Solid 2's, whose hooks hear them through `on` and `next`. Its wards call no rune's callback, and each event is still told to its listeners.
    - **A ward's place in variant orchestration is core's** (3b's Q8): `@wardic/core/unstable/VariantNode`, Solid's `variant-node.ts` moved over the binding's Reactivity. It holds the names a leader hands its followers, their stagger, `beforeChildren` and `afterChildren`, a Controls change's override, and a follower leaving with its leader.
      - **Solid 2's elements run it too** (3b's review, Q40): `createVariantNode` makes core's node over Solid's memos and signals, made under the owner current at each call (`reactivityHere`, `reactivityIn`'s pieces), so a plain node makes none. `WardicVariantContext`, `useVariantContext` and `createVariantNode` keep their signatures.
      - A ward makes its node at its first need, once its behaviours and its binding have filled what they will by then (3b's review, c2; PR 4's Q2). A follower takes its place with its leader as it's made (`VariantNode.join`), which is that leader's first need, and its node joins with it. Its spine's `canStart`, `extraDelay` and `onFrame` are the node's, and `Ward.provided(ward)` is what a binding gives its tree below the ward. A `when` gate that opens makes the Retarget it held again, as `wardWith`'s effect does by reading it (3b's review, a1).
      - Its settle, which its spine reports every frame, is written only as it changes.
      - **An `exit` given as a function leads** (PR 4's Q65 (b), Q67, Q71). Its value isn't read as the ward is attached, where one still loading held the attach or halted Solid, but as it leaves, in its `show`'s watch: so whether it names one of its followers' variants isn't known at its first need, and a ward whose exit is given as a function makes a node that leads from then (`VariantNode.make`'s `namesAsItLeaves`), as one naming its own does, and hands its followers the name it leaves by. One with no names of its own leads them itself: they register with it, default to its transition and its stagger, and its own leader's gestures aren't handed through it, where it passed its leader's context through before; its leader's names are, while it names none. A plain `exit`, a name among them, is read as it was.
      - Animation controls given as `animate` are read once from the joined runes at the ward's first need (3b's Q31; PR 4's Q2). Each change goes to the node, whose followers take its transition, and to the target's resolution, while the ward has a Subject.
      - The node's values are memos, so `Reactivity` gains two optional members, `memo` and `signal`. Solid 2 gives them as its node made its own (`createMemo` client-only, `createSignal` with `ownedWrite`). A binding with neither gets core's `Reactivity.memoOf` and `signalOf`, worked out at each read and made of a trigger: right, only uncached, for a binding with no graph to give.
      - Why core's: a ward's leader is part of its start, and every binding's wards follow one another as the page's do.
    - **`show` is core's, leaving the Environment's** (P6). Core's ward holds `show`'s state (`shown()`, `exiting()`, `mounted()`), `exitStart` and `exitComplete`, the exit laid over the target it was shown at (`VariantTarget.exitOver`, `exit` defaulting to `initial`), and its `ref`s undone once the exit lands. What "off show" means for a Subject is the Environment's leave: the DOM's `display: none` or `pop`'s pin, nothing on `@wardic/object`, a scene's hiding or leaving its graph.
    - **An exit still loading** (PR 4's Q65 (b), Q70). A `show` ward works its exit out in its watch's tracked half as it's turned off, so one still loading holds its leave until it lands, and it leaves by it then; a `createPresence`'s ward, whose `show` is its presence's, does too. A ward a `<Presence>` takes has no `show` of its own: its component ends as the presence takes it, so a value made there never lands, and one made above can't be told from it. Its presence's leave reads its exit where a watch made then tracks it: one still loading leaves at once, with no exit, and development says so: core tells the binding's checks (`WardDiagnostics.Options.exitStillLoading`), and the binding words it, as `DomWard.LayerOptions.missing` has a missing Feature worded (the review's Q74: core named Solid's `createPresence`). Solid's is `WARDIC_EXIT_STILL_LOADING`, naming the two fixes.
    - **A leave holds** (3b's Q27). It's over once its own exit has landed, every hold on it is let go, and its followers' leaves have landed. Only then is its Subject off show, its `exitComplete` told and its `ref`s undone.
      - `Ward.hold(ward)` takes a hold on the leave under way and hands back its release, as the hooks' `ward.hold()` does. An Environment holds through its setup (`SetupAt.hold`), for what's its own to wait for: the page's `layoutId` twins flying home. A turn round lets every hold go, so a release from an earlier leave does nothing.
      - A leader's leave waits for its followers' through its node, its own landing counted two frames on: a follower says it's moving the frame after it's told to leave, so one with nothing of its own to move would go before any moved.
      - A `wait` presence's hold, read at the attach, holds the ward's first Retarget until the presence lets it start.
    - **`layout` is the page's word, not core's** (3b's commit 2; `wardic/layer-words` keeps the layer's modules to core's words). Its node is the page's setup's: joined once the spine is made and the `layout` Feature is there, its transition inherited through `SetupAt.parent`, measured again at each commit its binding tells (`DomWard.layer(page, { commits })`, an Input feed, 3b's Q14) and at each `layoutDependency` change. Its events are the page's (decision 11).
      - Why: a layout is measured boxes, so far the page's alone.
    - **The page's layer** (3b's Q23): `DomWard.layer(page, { commits })`, a `Layer<Ward.Environment, never, Reactivity.Reactivity>` over a `DomWard.Page`. The page is `Imperative.AnimateEnv`, the provider's Features (`FeatureSection`) and their registry, which each page binding fills from the provider it already has.
      - dom makes no runtime for it: each binding's provider already builds one, and stays the one place that does.
      - `DomWard.environment(page, options)` is the same by hand. `DomWard.make` and `makeUnsafe` are core's, typed `DomWard` (decision 10).
      - `DomWard.layerUndriven(page, options)` is the same for a binding that never animates its wards' elements from code, Solid 2's hooks (decision 12): `Ward.animate` moves nothing there and lands at once, and its app ships none of the page's animation from code (PR 4's Q14).
      - `props` stay the binding's renderer's (3b's Q13): `DomWard` draws only the values its ward animates, and `ref`s are core's.
      - Each element's setup follows Foldkit's element setup, on dom's `ElementSetup` and `LiveStyle`. The element style a binding renders, which switches an element from its Starting style to the user's, moved from `@wardic/solid` to `@wardic/dom/unstable/ElementStyle`: the binding hands it to each ward (`given.elementStyle`), and the setup lays its hooks on the element's writes.
      - A binding that renders `style` itself hands the setup the Live style it feeds (`given.live`, PR 4's Q34): the element follows that one, and the setup makes and feeds none of its own.
    - **`starting` is off the Environment** (3b's Q9). It runs on a server, where no Environment is built, so it's the Environment's module's own pure function. `DomWard.starting(rune, tag, options)` gives `{ style, attrs, values, appear }`: the look an element starts with, behind the page's `noscript` switch, an SVG element's attribute keys, the values it starts at, and its entry in the render's Appear animations, read under its leader's context (a Variant child's alone: one naming states of its own takes none of its leader's names), its presence and its `enter` (PR 4's step 5, where the hooks' server render moved onto it).
    - **Development checks are an input, never a flag** (P3). Core reads no `DEV` or `NODE_ENV`, as `Spine.makeSubjectSpine`'s `diagnostics` already has it. The ward's checks live in `@wardic/core/unstable/WardDiagnostics` (a second ward on a Subject; a read before the attach is no misuse, P5) and pass the spine its diagnostics in turn. They come through `Ward.Environment`, given in development or not at all, as each binding's build says: Solid's `DEV`, Effect UI's own. A production build ships none of it. Rejected: a `development` export condition on core (two builds of core, and Bun's `bun build` picks `development` by default), and `process.env.NODE_ENV` (not every bundler replaces it). `Rune.withApi`'s refusals stay in every build, having no Environment (decision 7).
      - Solid 2 gives them under its `DEV`, each report a warning on Solid's channel. A second ward on one element warns on the page, where a scene's attach throws (3b's Q21).
    - **The spine's DOM-tinted options are the setup's** (`spine`, above), where core never reads them. A scene's drag, with `z`, is its setup's too, with #1125.
    - **Who provides it:** dom gives `DomWard.layer`, and `@wardic/object` gives `ObjectWard.layer` for its plain Subjects. The Stage's comes with #1125.
    - **The name:** the glossary's Environment is the whole set of services, and `Ward.Environment` is the part of it a ward takes.

### Where, and in what order

14. **Modules in `unstable/`, re-exported by each binding** (Q12).
    - **The modules:** `@wardic/core/unstable/Rune`, `@wardic/core/unstable/Ward`, `@wardic/core/unstable/WardDiagnostics` and `@wardic/core/unstable/VariantNode`, the DOM's `@wardic/dom/unstable/DomWords`, `DomWard` and `ElementStyle`, and `@wardic/object/ObjectWard`, with no semver promise while Solid's hooks are a prerelease and Effect UI is 0.x. Their changesets are patches, so the fixed group's roadmap minors stay as they are.
    - **Apps never import core:** `import { Rune } from "@wardic/solid/hooks"`, or from `"@wardic/effect-ui"`. It's the same module, so a rune made through one is the other's.
    - **Inside them** (3b's review, Q42): `Ward.ts` reads as the data type and its duals. Its gestures (`internal/wardGestures.ts`) and its leave's holds (`internal/wardLeave.ts`) are core's internal modules, with the state they share (`internal/wardState.ts`). `DomWard`'s server `starting` and its `pop` are dom's (`internal/ward-starting.ts`, `internal/ward-pop.ts`), re-exported from `DomWard`. No name changed.
    - **They move to stable** `@wardic/core/Rune` and `@wardic/core/Ward` when solid-next merges to main, which is its own milestone. A design system that targets both bindings imports core's then.
    - **Effect UI imports core's as `CoreWard`** beside its own `Ward`, its headless component (pipeable.md rule 5).
    - Amends ADR-0075 decision 8, which left `unstable/` open.

15. **This session builds the layer, on solid-next, and Solid's page wards move onto it** (Q1, Q21).
    - **Where:** on solid-next, since that's where the ward to move and core's newest Frame effects are.
    - **The page's wards move onto core in the same series,** so the layer has two users from day one.
      - Which (3b's Q10 (b)): the hooks', made by `createWard` and `createWards`. The 2.x forms (`ward()`, `w.div`, the components' Reorder) keep `wardWith`, frozen, and no public name changes. Solid 1 (`src/v1`) keeps its own engine either way.
      - Why: Solid 2's work is its hooks, and the 2.x forms are kept as they are, not moved.
    - **The Stage's ward follows in #1125:** `wardOn`, three's raycast input, a drag with `z` outside the spine, the attach's joining and leaving (ADR-0077, decision 4), and three's colour split (`@wardic/solid/three`'s host) as the Environment's `prepare(rune)`.
    - **Core is tested over `@wardic/object`'s plain Subjects from the start,** as ADR-0075 decision 4 asks.
    - **Rejected:**
      - the core layer first, with Solid moving later, which leaves two joins to drift;
      - Effect UI's binding building its own, which ADR-0075 rejected.
    - Amends ADR-0075 decision 7.

16. **The PRs and their seams** (Q22, Q23; amended by 3b's Q3, Q10, Q19 and Q38), each on solid-next under #1124:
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
    3. **`unstable/Ward` in two** (P2), with no change to how Solid behaves:
       - **3a, the ward over `@wardic/object`, in Node** (P12): `unstable/Ward` (`make`, `attach`, `fill`, the reads, the events, `show` and exits, `ref`s, `animate`), `unstable/WardDiagnostics`, `Rune.behaviour` and its slots, `ObjectWard` with object's declaration, ADR-0055's amendment, and `wardic/layer-words` over the new modules. Seams (P13), red first, over object's plain Subjects with a test clock and a test Reactivity: W1 before the attach; W2 attach, move and detach, the Snapshot carried or `fresh`; W3 one ward a Subject, reported when diagnostics are given; W4 the join by object's words and tracked reads; W5 slots, `Ward.fill` and behaviours; W6 `show`; W7 the events' three forms; W8 `animate`; W9 every case through both forms; and the types.
       - **3b, the page's Environment** (3b's grill, 2026-12-09, Q1 to Q38), closed at its green point, `1a9ed098` (Q38):
         - **Core's pieces an Environment gives a ward** (decision 13): the setup, the gestures' watchers and their late code, callbacks as data, `targeted`, `MakeOptions`, the holds, `lifted` and `turnable`. With them `settled`'s payload, `focusMove`, the reads typed by `Takes` and asking for their gestures, and a press a drag took over (decisions 10 and 11).
         - **`@wardic/core/unstable/VariantNode`,** with `Reactivity`'s `memo` and `signal`, and Animation controls as `animate`.
         - **`@wardic/dom/unstable/DomWard`:** its page and layer, each element's setup, the gestures, drag, layout, `pop`, a Reorder item's joining, `colors` and `starting`, with `ElementStyle` moved to dom.
         - **Solid, unchanged in what it does:** `reactivityIn` gives `memo` and `signal`, both bindings read `ElementStyle` from dom, and each runtime resolves the context its wards will run on (`ward-context.ts`), which nothing calls yet.

         Seams, red first and mutation-checked (3b's Q2, Q17): 3a's W1 to W10 as one suite (`packages/core/test/ward-cases.ts`), run by object in Node and by `DomWard` in Chromium; G1 to G22, core's ward over object's Subjects; V1 to V4, the variant node; D1 to D21, `DomWard` in the browser, D9 and D10 in Node; WC1 and WC2, Solid's ward context.
       - **Q3, and its reversal at Q38.** At 3b's Q3 the owner chose (c): Solid's hooks move in 3b as well, one large PR. The move's first step stopped on the seams the hooks rely on and core's ward lacked (3b's Q25 to Q32), each built as a commit of its own. At Q38 the owner closed 3b at that green point, with the move PR 4 again, stacked on it.
       - **Foldkit gets no more updates** (3b's Q3). Its element setup was `DomWard`'s pattern, and it stays as it is.
    4. **The switch: Solid's hooks onto core's ward and `DomWard`** (3b's Q10 (b), Q17 to Q20 and Q32 to Q37), stacked on 3b.
       - **First, the seams Q33 to Q36 named:**
         - `ready`, the page's event, told by `DomWard` through its feed (Q33, decision 11);
         - `given.live`, the binding's Live style, so `DomWard`'s setup makes none of its own where the binding has one (Q34);
         - `MakeOptions.reactivity`, a ward's own Reactivity, under an owner of its own, so what it made ends with it (Q35);
         - an optional `EnvironmentShape.restOf(key, config)`, a read's rest value before the attach, the page's from `style` (Q36, decision 10).
       - **Then the move:** the hooks' `createWard` and `createWards` (with `show`, `pop`, a presence, a list's rows, the reads, `on`, `when`, `next` and `each`, and the server's `DomWard.starting`) made with `DomWard.makeUnsafe` and attached with `Ward.attachUnsafe`. The hooks' glue goes: `auto.ts`, their use of the Lifecycle, the drag glue and the popping copy.
         - A presence's ward is one core ward (PR 4's Q10, revising Q37's one core ward per element): `createPresence` never shows two elements at once, its next value waiting for the last one's exit to land, so its ward is detached from the leaving element as its exit lands and attached afresh to the next value's, entered from its `initial` (`wardWith` refused a ward on two Subjects at once anyway, `WARDIC_WARD_ON_TWO_SUBJECTS`).
         - `WARDIC_WARD_ON_TWO_SUBJECTS` stays the hooks' own check, made before the attach (Q20).
         - Under a `<Presence>` (step 6), a ward with no `show` of its own ends with its owner, which ends with its child's, and the presence runs its exit from the ward's record, as `wardWith`'s did. The hooks keep what the ward said after that: a watch of the presence's (`PresenceWatch`) gives its `exiting()`, its exits and its `hold()` until its child has gone. Inside a child a `wait` presence holds off the page, its attach waits until that child is on the page, its `ref`s with it. A record resolves its exit untracked, as its presence starts the leave in an effect's apply.
         - One with no `show` of its own that follows a ward (step 6) is that leader's follower in the hooks too: with an `exit` of its own it's taken by its leader as that leaves, to run it, the leader's leave held until it lands (the gap grill's Q12), and a leaving row or value looks past it, as it leaves with its leader (Q20).
         - A `createWards` row whose item leaves before its element is ever on the page leaves at once (PR 4's Q13 (b)), as a ward with nothing to move: its `exitStart`, then its `exitComplete`, told together, gone from the list, and its ward and root ended then, not with the list's owner. `wardWith` kept it among the list's rows as leaving.
       - **The switch is complete** (step 6): every ward `createWard` and `createWards` make, on a server, hydrating and in a browser, runs on core's ward and `DomWard`, with no fallback to `wardWith`; the routing (`runsOnCore`) is gone. `wardWith` runs the 2.x forms alone (`ward()`, `w.<tag>`, the components' Reorder, Q10 (b)), with Solid 1 and the Stage on their own engines. The hooks' glue those forms still run stays with them (`wardWith`'s path in `wardMakerOf`, the Lifecycle's reads, `poppedOf`, the drag glue); what no hooks ward reaches went: `auto.ts`'s asking, since core's ward asks for its own Features, and `createPresence`'s and the page rows' `wardWith` branches.
       - **The size pass** (Q14): an app ships none of what it never runs that `wardWith`'s didn't ship either.
         - A drag's track comes with the `drag` Feature alone, as `wardWith`'s did: `DomWard` reads a track's config from a module of its own (dom's `internal/drag-track-config.ts`, which `DragTrack` re-exports), so an app whose wards drag nothing ships none of the track or its recognizer. `bun run size` holds it for the hooks' apps (`UNDRAGGED`).
         - Solid's page is `DomWard.layerUndriven(page, options)`: `DomWard.layer`'s, its wards driven by nothing from code, so `Ward.animate` moves nothing there and lands at once. The hooks drive no ward from outside (decision 12), and `DomWard.layer` built the page's animation from code (dom's and core's `Imperative`, core's `Sequence` and `Playback`, a Batch's members, about 45 KB minified) into every page as its layer was built, so every hooks app shipped it. `createAnimate` animates a hooks ward's element as before, through its spine, registered by core's ward at its attach: core's `Ward` reads `Imperative.registerAnimatable` alone, which `wardWith`'s apps shipped too. `bun run size` holds it for the hooks' apps (`HOOKS_NOT_BUNDLED`).
         - A `makeWard`'s `w.<tag>` wards are made by its `elements` (`elementWardOf`, which `wardWith` runs, Q10 (b)), now handed the `makeWard`'s Begun rather than its `createWard`: `makeWard` named `elementWardOf` itself, which kept `wardWith` (its `ward.tsx`, the Lifecycle and the hooks' rune reads, about 60 KB minified) in every `makeWard` app, `elements` or not, though none of its wards runs there.
         - A `makeWard` app ships no loads (Q16 (b)): `DomWard` reads a Feature's load from what a ward is given (`Given.loads`), which only the hooks' `createWard` gives, so an app whose wards are all a `makeWard`'s ships none of the loads, nor Vite's preload helper, and none of the code it shared with their chunks. `DomWard` brought a Feature a `makeWard`'s ward lacked since the switch, where `wardWith` brought none. Development's words on a missing Feature are the binding's, so a production build ships none of them.
         - Each engine's half of the hooks' glue comes with the makers of its wards (Q50): what a leaving row or presence value, or a leader, does with a ward inside it or following it, and what a list reads of its rows, is each engine's (`hooks/ward.ts`'s `Engine`: core's ward's, `wardWith`'s), given as a maker of that engine's wards is made (`wardOf`; a list's rows' with `rawWardOf`), with `wardWith`'s shared members (`SHARED`). So an app whose wards are all core's ships none of what it does with a `w.<tag>` element's or a Reorder item's ward, and one of `w.<tag>` elements alone none of core's: 4.8 to 5.1 KB gzip of every hooks app, 0.1 of a `w.<tag>` one.
         - A drag site's work comes with what makes a site hear anything (Q50, 2a): a function rune (`createRune(fn)`), whose ward's `ward.drag` adds its listeners, and a grip (`createGrip`), each giving it as it's made (`drag.ts`'s `siteWorks`): `ward.drag` and the keys rune, and what a mounted site hears, its element's keys, blur and presses and its grips' input. A ward that drags keeps its site, its grips' count and its `touch-action` as before, so a grip made later finds them; with neither a function rune nor a grip on the page, a site has nothing to hear. `ward.drag` stays the same object, read synchronously, made at its first read.
       - **The speed pass** (Q19, Q20): the hooks' bench page (1,000 `createWard`s of a fade, a hover, a press and a `show`) no slower to mount or end and no heavier than `wardWith`'s, each fix its own commit, measured head against `origin/solid-next`.
         - A spine's drag reads are functions (F1): `Spine.SubjectSpineOptions`' `projected`, `dragAxis` and `drag`, which every binding gives (`Spine.fixedRead` for one fixed as its Subject is made), and `DomWard`'s `SubjectExtras` give them over the element's drag record. Core's ward lays its Environment's into one record, where it laid their descriptors over its own, which put the spine's options in dictionary mode.
         - A hooks ward is made of its runes' parts alone (F2, `Rune.partsOnly`): `Rune.joinAll`'s getters, one a key on a frozen rune, were made for each ward and never read, as core's ward reads its parts.
         - A ward watches only what can change (F3; Q20: a part's keys are its own as it's made, each value read live): its asks where a slot or a behaviour fills later, or a key that asks (core's `while` keys, and the Environment's `wantsKeys`) is given with its word not asked yet; `DomWard`'s layout node and commits where its runes give a layout key, its `layoutDependency` where they give one, each also where a slot fills later (`SetupAt.fillsLater`). Its gestures' code is one watch a Subject, made again as a word is asked, which starts again each word whose code arrived or changed and leaves the others running.
         - A ward reads its keys by the keys its parts give (F4, Q20: a part's keys are its own as it's made): `Rune.keysGiven` read once a list of its parts, at make and at each fill, so a key none gives reads none at once, and `Rune.across` is a loop. The hooks' config at its make reads by them too.
         - What most wards never use is made at its first use: a ward's fills and its trackable reads, the hooks' drag sensors and keys still loading, `DomWard`'s layout config with its node. An Environment's callback words, by the event each hears, are made once an Environment and shared by its wards, and a list's keys once a list (`Rune.keysGiven`), so the hooks' config and its ward share one.
         - A ward works a Subject's first target out once at its attach: its target's watch's first read, where its binding reads it as the watch is made (Solid's does), is its first Retarget's, which read it again untracked; a binding that reads later has it read then.
         - An event's one listener is kept alone, a Set made at its second, told as a Set's iteration tells them, one added as it's told among them: the hooks' `ready`, `exitStart` and `exitComplete` kept a Set each for the ward's life.
         - A ward's watches for its life have no root (Q24): its `show`'s and its asks' are its own reactivity's `watchScoped`, Solid's an effect under the ward's owner, where each was a root and an effect, and a stop kept.
         - No getter on what a ward keeps: `MakeOptions.enter` may be a function, called at the first need, where the hooks gave a getter on the options their ward keeps, and the hooks' share hands its `provided` as a function (`WardShare.provided`, `Spine.fixedRead` where `wardWith`'s was a value): each getter gave each ward's record a shape of its own.
         - **The third speed pass** (PR 4's Q26 to Q29):
           - A `Reactivity.Trigger`'s members are called on it, never handed on alone, so a binding's may be methods (Q29): Solid's trigger keeps its `notify` on its prototype, where each of a hooks ward's four made a closure for its life. Core's ward cases run on a binding whose triggers' members read the trigger they're called on.
         - **The fourth speed pass** (PR 4's Q32), aiming below `origin/solid-next`, not at it:
           - A watch's finish is its Scope's own (`InputFeed.watchWith`, every recognizer's watch): started and added in one uninterruptible step, as `acquireRelease`'s were, and called as the Scope closes, reading no context. `acquireRelease` handed its release the context the watch started in, merged into the closing fiber's at every close, and kept a closure for each watch's life. Shared with `wardWith`'s gestures.
           - `DomWard` looks for a server's Appear animation only where its binding says the page hydrates (`Given.hydrated`, the hooks' `isHydrating()` as the ward is made), as `wardWith` looked: each element's inline style was read for one. Its `ready` takes a Feature its page's wards brought as there once its load is over, a page keeping the words it has seen over, where each element's readiness read the page's, the load's and its own Features again for each word.
           - A hooks ward whose settings are its page's (no `WardicConfig` around it, and none of its runes, nor a slot, giving one) gives core's ward no `reducedMotion` or `skipAnimations`, which core then reads as its page's: each ward made a closure for each, over the provider's untracked read, called at every Retarget.
           - `OwnerScope.close` closes a Scope at once (`Scope.closeUnsafe`) and runs what its finalizers hand back on the runtime, uninterruptible, as `Scope.close` ran it: a Scope whose one finalizer is done as it returns, a hover's watch, closes with no fiber run. Every DOM binding's.
           - A recognizer's watch annotates its logs only with attributes it has (`watchFeed`): a hover's empty annotation updated the fiber's context going in and coming out of every watch. `DomWard` provides a gesture's Scope data-first.
           - No gesture-code watch where nothing can load later (Q32's fifth): `EnvironmentShape.gestureSettled`, optional, says whether a word's code for a ward is settled, its watcher now the one it keeps, and a ward makes no code watch while every word it watches is. `DomWard`'s says so where neither the ward's own Features nor the page's are on their way and the word's code is there, or a load its wards brought for it is over: a section given its Features at once keeps them, and a lazy one keeps what its load gave it. It needs no Q16 (b): a `makeWard` ward whose section is still loading is watched as before, and a `createWard` ward on a settled page watches none. Since Q16 (b), a ward given no loads has what it has for good once nothing is on its way.
           - A press watches its pointer and its focus (and its keys, where its Environment has no `focusWithin`) together (core's `internal/feedWatch.ts`): their finishes are its Scope's one finalizer, added before the first starts, each finished last first as the Scope closes, a throw from one leaving the rest finished. Two finalizers sent its Scope's close through Effect's own close of many, in a fiber; one done as it returns closes with none (`OwnerScope.close`).
         - **The fifth speed pass** (PR 4's Q33, Q34):
           - A callback asks for its gesture only where its Environment calls callbacks (Q34, an agreed change): on a `DomWard` layer built with `callbacks: false`, Solid 2's (Q1), a ward's `onTap`, `onHoverStart` and the rest ask for nothing, so no watch starts and no code is brought for them, where each asked for its gesture, which then told it nothing. Its `drag`, its `while` keys, its reads and its listeners ask as before, and a layer that calls callbacks (`wardWith`'s, Foldkit's, `DomWard.layer`'s default) asks as before. Its wants read its `drag` alone there (`wantsKeys` names it alone).
           - A gesture's watch starts with no Effect run where its page's runtime is quiet (Q33, option (b)): no span of Wardic's opens there, the app giving no `Spans.layer` (Wardic's spans open only through it, whatever tracer is installed), and its debug logs are off, read once a runtime (`Quiet.quietOn` over the runtime's context, `DomWard`'s `quietOf`). Q33's "no tracer" is checked as "no `Spans.layer`": Wardic opens its spans only through it, so where the app gives none, no span of Wardic's opens whatever tracer is installed, and a tracer with no `Spans.layer` is quiet. It reads what the app gives, not its tracer: naming Effect's `Tracer` put it and `Hex` in every hooks app's first chunk (+1.2 KB gzip), which #746 keeps out; with `Spans.layer` given and no tracer, a watch runs as before. Each gesture Feature's service has a `start` beside its `watch` (`@wardic/core/unstable/WatchStart`'s `startHover`, `startPress`, `startFocus` and `startInView`, `unstable/DragStart`'s `startPan`, dom's `Press.startPressOn`; the review's Q73 moved them there out of `Recognizer` and `DragRecognizer`, and `quietOn` out of `Spans` to `unstable/Quiet`, so no stable module's API grew): the same watch, its services read from the runtime's context and its finish added to the element's Scope as it starts (core's `internal/feedWatch.ts`'s `addNow`, laid as `Scope.addFinalizerExit` lays one, over Effect's public `Scope.State`), with no span and no log, which nothing would read. Where either is on, the watch runs as before, its span and its log made. A watch and its start share one body, so both start the same: its handler, its finish and the order of its finishes, its throws to `onDefect` or reported, and a Scope closed already finishing it at once; an element whose page's runtime has closed its Scope has its watch run on the runtime, as before. Each start was a fiber run on the page's runtime, its Effect's steps past the watch's own work about 2 to 3 µs a word. A pan's release of its count in the Drag activity is done as its Scope closes, with no context of its own, on both. A drag's track still ran on the runtime: its watch is dom's `DragTrack`, whose responses are fibers of their own (the sixth pass starts it so too).
           - A key's start is read against its target's shape with the hot path's statements (dom's `valueLike`, read per key at each start, a mount's and every Retarget's, and at a Follow leg's every step), where it made a pair and ran three matchers. Shared with `wardWith`'s pages.
         - **The sixth speed pass** (PR 4's Q39):
           - A drag's track starts as a gesture's watch does (Q33's rule): with no Effect run where its page's runtime is quiet, and run on it, its span and its log made, where it isn't. Its binding gives it a `start` beside its `watch` (dom's `DragTrackOptions.start`, which says whether it started; `DomWard`'s, over its page's quiet, through the drag Feature's `DragRun.start`, which adds the gestures' input), and a binding that gives none (`wardWith`'s, Foldkit's, Solid 1's) runs it as before. Its watch and its start share one body: its drag (`DragStart.startDrag` beside `DragRecognizer.watchDrag`), its grabs (`WatchStart.startFeed` beside `InputFeed.watch`) and its Drag controls' subscription, a feed that tells nothing, its stop their unsubscribe, each subscribed in the same order and finished in the same order. Its responses are fibers on the runtime, as before. The two fiber handles they run in, its release's and its container's resize watch's, are made in its Scope at their first run, where it made them as it started: a track nothing drags or grabs, with no container on the page, makes none. Their finalizers, added then, interrupt their fibers before its watches stop as its Scope closes; neither tells anything there. A drag's watch gives its claim back as its Scope closes with no context of its own, on both, as a pan's count is.
         - **The seventh speed pass** (PR 4's Q46):
           - `OwnerScope.close` calls a Scope's many finalizers itself, as `Scope.close` calls them in turn: last added first, each with the Exit it closes with, a throw a defect, every one called, their failures reported as one. The Scope is closed, and off its parent, before the first is called. Where each is done as it returns (a drag's track's three on a quiet page) it closes with no fiber run, where Effect's close of many ran a fiber; the first that hands back an Effect still to run has it run on the runtime, uninterruptible, and those before it called in that run once it's done, as there. A parallel Scope closes through `Scope.closeUnsafe`, as before. Every DOM binding's.
         - **The eighth speed pass** (PR 4's Q41, design C):
           - A Frame loop run's fiber waits on one `Effect.callback`, traced or not, where an `acquireUseRelease` made its entry and the fiber awaited a `Deferred` (ADR-0027, *Amendment (#1124's PR 4, Q41)*): the entry, its resume and its canceler made in one step as the fiber parks, the burst started after the entry, from the run's fiber, as before. `Supersede.Run`'s `settled` is `resume`. Each leg is one run, on every binding.
         - **The ninth speed pass** (PR 4's Q78, Q79): what a plain ward does, `createWard({ initial, animate })`, against `origin/solid-next`'s, each piece kept only where a plain ward needs it:
           - A ward's listeners go as it ends (`Ward.endUnsafe`), all at once and first, so nothing is told past its end, nor as it's taken off its Subject. The hooks take none of theirs off core's ward one by one as a ward ends: each of its `ready`, `exitStart` and `exitComplete` listeners was taken off its ward's Map, then the ward ended.
           - A ward's start at its first need is the one its binding drew its Subject at, where its binding gives it (`MakeOptions.start`), so it isn't worked out twice: the hooks work their start out in a ward's body for its Starting style (decision 9's step 5, Q35: whoever renders the Subject draws its start), and core's first need worked the same one out again from the same runes. Core works it out afresh where its runes may read otherwise than as it was drawn: a behaviour among them, which fills its slot later, Animation controls (its `animate` read as their change), or off show at its first need (its `animate` read as its leave's); and the hooks give none where a key it reads was still loading, which it was drawn without.
         - **The tenth speed pass** (PR 4's Q80, Q81): what a Retarget does, a ward's of more keys than a fade's against `origin/solid-next`'s, each piece kept only where a Retarget needs it:
           - A target, told to `DomWard` at each Retarget (`targeted`), is read for a colour only the `colors` Feature reads before the page and the ward's own Features are asked whether they have that Feature: nearly every target shows none, and the Features were asked first at every Retarget, a ward that brings its own gestures' asked twice.
           - A variant node's name and orchestration, worked out again at each of its ward's Retargets since both read its `animate`, read it once each and make nothing to do it: `VariantTree.namesOwnVariants` read it twice, and each run made functions and matches' options for its name, its parent's name, its orchestration and its highest gesture's name, and its start's gate (`canStart`) a match's at each Retarget.
       - **Hooks wards and the 2.x names** (Q32): the 2.x `wardRef` and `groupRef`, and `ward(config, { parent })`, refuse a hooks ward, with no stand-in. Those words are left from before the hooks, and on their way out.
       - **Gates** (Q19): every hooks suite unchanged and green (node, browser, server, hydration, three's Solid tests, the stage and dom-browser projects), the build and `pack:check`; `bun run size` against `origin/solid-next`, its budgets raised only on the owner's word; `bench:solid` against `origin/solid-next` on a quiet host, each hooks gate passing or brought to the owner with its numbers, and `--runes` reported. A hooks test that would have to change stops the move for the owner.
       - **Found, for it to settle:** core's reads are members called on their ward, where the hooks hand one out alone (`const alone = ward.hovering; alone()`).
       - **Found at 3b's review (Q41), for the owner:** Solid 2 takes no Motion gesture callbacks (`onHoverStart`, `onTap`, `onDragStart`…; its elements' `onDrag*` are the DOM's drag-and-drop events), and hears gestures through `on` and `next`, so no hooks ward calls a rune's `onHoverStart`. On core's ward, `DomWard`'s callback words would call them: the switch keeps Solid 2's rule or adopts Motion's callbacks on the hooks. Settled at PR 4's Q1: Solid 2's rule stays, its layer built with `callbacks: false` (decision 13).

    PRs 2 and 3 are written red first. PR 4 is a move: the suites are its net, and a few are mutation-checked against the new wiring.

## Consequences

- **ADR-0075, *Amendment (#1124)*:** decisions 2 (decision 5 here), 5 (decision 10), 6 (decision 6), 7 (decision 15) and 8 (decisions 2 and 14).
- **ADR-0076, *Amendment (#1124)*:**
  - Effect UI in `effect@4.2.1`;
  - layout through `Renderer.onFlush`;
  - Appear through `HtmlHead.style`;
  - `Ward.animate` in core.
- **When PR 2's lint lands,** ADR-0036 gets its amendment. **ADR-0055, *Amendment (#1124)*:** a ward's events are Input feeds, as ADR-0075's consequences said: 3a's, and with 3b its gestures', told through the `Feed` an Environment's watchers and setups are handed.
- **pipeable.md:** a data type a caller may also write as a literal (decision 2).
- **CONTEXT.md:**
  - **Rune** is a description a Ward runs;
  - **Ward** is one run of a Rune on a Subject;
  - **Behaviour** fills its place in the join when it returns;
  - **Ward environment** is new, and with 3b names each Subject's setup, the gestures' watchers and the page's layer.
- **The diagnostic codes `WARDIC_RUNE_*` keep their names,** raised from core.
- **Runes stay frozen** as they are on the hooks: the rune itself, and in development the data inside it.
- **ADR-0077, wards first in a scene** (solid-next, the same day), makes a scene's ward with no Subject and gives it one at `stage.attach`, as a page's gets its own when its spread mounts. Core's `Ward` takes that shape (PR 3's grill, decision 9): made from a rune, then attached. A scene rune's `ref` is handed its Stage after its Subject, so a `ref` joined in core passes every argument on.

**Limits:**
- **A slot filled after a ward's first need isn't orchestrated by what it names** (3b's review, c2; PR 4's Q2). A ward's Animation controls, its variant node and its start are worked out once, at their first need: its first read, its first attach, or the first ward to follow it. A fill before then, a behaviour that returned or `Ward.fill`, is part of them, as PR 4's function runes need: they fill their slots after the make and before the first attach, and its maker's `enter` is read then too. A `follow` a slot gives joins no leader: a follower takes its place at its make (the hooks' function runes' `follow` joined none under `wardWith` either). After it the limit stays: a behaviour that waits, or `Ward.fill`, that gives `variants` and names, controls as `animate`, or an `initial`, changes its targets but not its node or its start, since making the node again would leave a follower made since, a Subject's spine and the start on the ones they took.
  - A follower takes its place with its leader as it's made, as a node made then did, so its leader counts it from its first Retarget (ADR-0007's snapshot): whether it joins is read from its runes then, and a fill that gives a follower its first `variants` later joins it only at its first need.

**Not decided here:**
- Effect UI's binding-level forms (ADR-0076);
- the Stage's move (#1125);
- `mirror`, `delay`, `map`, `when` and `provide`, until something calls them;
- the move to stable, with solid-next's merge.
