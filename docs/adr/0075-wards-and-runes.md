# Wards and runes: one language under every binding, its words core's, and each Environment's declared

Discussion #966 prototyped a hooks-first Solid 2 API that models animation as data:
- **A rune** is a plain value that says one thing about an animation: how something enters, how it answers the pointer, which spring it moves on.
- **A ward** joins runes and drives one Subject.

All 36 of the storefront's non-3D examples run on the prototype. On 2026-12-03 the owner decided that Solid 2's binding is being reworked on that model. A binding for Effect UI, Foldkit's successor (#1038), is designed on the same model, and the two are built in parallel, in two sessions.

**Two bindings on one model need one language beneath them.** Otherwise the same rune means two things.

**That language can't be the DOM's.** #966 split a rune's keys into "Wardic's keys" and each Environment's, and the split already had exceptions: a scene takes Wardic's keys "except the four it has nothing for", `whileFocus`, `whileInView`, `follow` and `followers`. Meanwhile core's `SpineConfig` (`packages/core/src/unstable/Config.ts`) carries all five `while*` keys.

**What the grill read:**
- #966's post as it stood after its 2026-12-01 update;
- Effect UI's source at `Effect-TS/ui@9a74c82` (2026-12-01), for what a second binding needs. The Effect UI binding's own decisions are ADR-0076's.

## Decisions (grilled 2026-12-03, #1038)

This ADR records Q1, Q2, Q7 to Q11, and Q19 of #1038's grill. ADR-0076 records the rest.

### The model

1. **#966 is the baseline** (Q1). That means:
   - its rule: "ward and rune are the language; capabilities ship as runes; utilities are built from both";
   - its keys and what they mean;
   - `exit` defaulting to `initial`;
   - following set by a key, not inherited through the tree.

   Its open questions are settled by the Solid 2 rework's grill, except question 9, which decision 3 settles. ADR-0076 raises any other question Effect UI forces.

2. **One layer under every binding** (Q2). The layer holds:
   - what a rune is, including its keys and their types;
   - the join rule: a later rune wins a key, and targets, `transition`, `style` and each variant merge key by key;
   - the ward's events and state reads (decision 5);
   - how `show`, `follow`, `followers`, `pop` and lists behave.

   Each binding wraps the layer in its own framework's idiom.
   - **A plain rune is one value that every binding takes.** `const fadeIn = Rune.make({ initial: { opacity: 0 }, animate: { opacity: 1 } })`, written in a module that imports no framework, is given to Solid 2's `createWard` and to Effect UI's `Ward.make` alike.
   - **What only works in one framework stays in that binding.** On Solid that means a rune holding an accessor, a function rune with signals in its body, and a spread. On Effect UI it means the headless ward and the exits its Model holds (ADR-0076).
   - **Rejected:** a rune for each binding, since the same `fadeIn` would then mean two things.

### Words

3. **Core defines every word, and each Environment declares which ones it takes and adds its own** (Q7). This settles #966's open question 9.
   - **Core's words.** Each has its name, its meaning, its merge rule and, for a gesture state, its place in the Override stack:
     - animation: `initial`, `animate`, `exit`, `variants`, `transition`, `custom`, `show`, `enter`;
     - states: `whileHover`, `whileTap`, `whileFocus`, `whileInView`, `whileDrag`;
     - following: `follow`, `followers`;
     - behaviour: `ref`, which is handed whatever the Environment's Subject is (decision 6).
   - **The test for a core word:** its meaning can be written without naming an element, CSS, the page, or anything else that belongs to one Environment.
     - `whileInView` passes: "while the Subject is in its Environment's view."
     - `follow` passes, though no scene takes it yet.
     - `pop` fails: "taken out of the flow" is the page's layout.
     - `props` fails: it means markup attributes.
   - **Each Environment declares which of core's words it takes,** as a type and as a runtime list, and adds the words only it can mean:

     | Environment | Core's words it takes | Words it adds |
     |---|---|---|
     | DOM | all | `style`, `layout`, `layoutId`, `pop`, `props`, `viewport`, and `drag` with its options |
     | a scene (three) | all but `whileFocus`, `whileInView`, `follow` and `followers` | its Subjects' values, and `drag` with its `z` |

     `@wardic/object`'s declaration comes with the layer's build (decision 7).
   - **A ward's reads and events follow its Environment's declaration.** `hovering` and the hover start event exist only on a ward whose Environment takes hover.
   - **A word an Environment doesn't take is a type error where the rune is given,** as #966's types already do. The runtime list backs this up for a caller with no types.
   - **`drag` stays an Environment's word,** since its axes are the Environment's, and `whileDrag` stays core's. Both are as #966 has them.
   - **Rejected:** #966's "Wardic's keys, minus the four a scene has nothing for". It wrote one Environment's gaps into the language.
   - **Rejected:** core holding only the animation words, with the gestures left to each Environment. A gesture word would then mean whatever each Environment said it meant.

4. **The layer proves it isn't the DOM's** (Q8).
   - **Two Environments.** Its tests run the same runes, joins, events, `show` and `follow` through the DOM and through `@wardic/object`'s plain Subjects, which use no DOM.
   - **The lint.** `wardic/core-doc-words` (ADR-0036, *Amendment (#1053)*) extends from core's JSDoc to the layer's key names and types.

### The ward's surface

5. **A ward's events are Input feeds, and its state reads are plain** (Q9).
   - **Events.** The ward under the bindings hands out its events (gestures, landings, the exit's start and end, readiness) as core's `InputFeed<A>` (ADR-0055). A feed is called while its event is dispatched, with no fiber and no Stream, and allocates nothing per event. A consumer that wants a Stream uses `InputFeed.toStream`.
   - **State reads** (`hovering`, `exiting`, `mounted` and the rest) are synchronous reads.
   - **Each binding wraps both:** Solid 2 as `when`, `next` and accessors, and Effect UI as Messages (ADR-0076).
   - **Rejected:** Streams at the layer. They cost a fiber per listener and an allocation per event, which is what ADR-0055 removed from recognizers.

### Behaviour

6. **A rune carries behaviour in two forms, and both work in every binding** (Q19).
   - **`ref: (subject) => undo`** (#966, idea 4c). It's handed the Subject once it's on show, and undone once it isn't. It's a plain function, so a `ref` rune works in every binding.
   - **A behaviour, `Rune.behaviour((ward) => Effect<Rune, never, Scope | R>)`,** is for a rune that needs its ward:
     - **It runs once per ward,** in the ward's Scope, and ends with it.
     - **It's handed the ward's input,** decision 5's feeds and reads, not the ward's internals. A point over the Subject comes as a fraction of the Subject (`within`), which each Environment measures in its own way.
     - **What it returns takes its place in the list of runes,** so a later rune still wins a key. Its changing values are core's Live values (Atoms: `LiveValue.spring` and the rest), which the ward already draws.
     - **Its `R` is the ward's,** and each binding provides it: on Effect UI, through the component that places the ward, with a Layer; on Solid, through its runtime.
     - **No behaviour runs on a server.** A key a behaviour drives starts from its `initial`, or from the key's identity.
   - **The two forms have two lifetimes:** a behaviour lives as long as its ward, and a `ref` as long as its Subject is on show.
   - **Solid 2 keeps its own form beside these,** `createRune((ward) => config)`, a hook body with signals in it, as Solid's own sugar. That form works only on Solid.
   - **Rejected:** a behaviour form for each binding. A design system's `tilt(6)` would then be written twice.

### Two sessions, one layer

7. **How the bindings share the layer** (Q10, Q11). The Solid 2 rework and the Effect UI binding are built in parallel, in two sessions.
   - **This ADR is the contract** both build against.
   - **What enters the layer:** only what both bindings need the same way. Anything else stays in its binding. A binding's own solution moves into the layer once the other needs it too, through an amendment here.
   - **The Solid session owns the layer's code,** since #966's prototype already holds the join and the ward. The code lands first, as a small PR series:
     - core's rune module and its join;
     - the DOM's and object's declarations;
     - the ward's feeds;
     - the tests over two Environments;
     - the lint.
   - **The Effect UI session changes the layer through an amendment to this ADR,** never by editing the layer from its own branch.
   - **Meanwhile, the Effect UI session works on what needs no layer:** probes of Effect UI's frame order, and a spike of its ward (ADR-0076).

8. **Where the layer lives** (Q2).
   - **Core** holds the words, the rune's type and the join.
   - **Each Environment's package** holds its declaration and its own words.
   - **The modules follow ADR-0028:** a rune is a plain shape that callers write, and a behaviour is a value core builds.
   - Whether the modules start under `unstable/` (#957) is a question for the build.

## Consequences

- **ADR-0076, "Wardic on Effect UI",** records the rest of #1038's grill (Q3 to Q6, Q12 to Q18, Q20 to Q30). It's written after a discussion with Effect's community, which shows the API first (Q30). ADR-0071's status line goes in with it.
- **When decision 4's lint is built,** its PR adds an amendment to ADR-0036.
- **When decision 5's feeds are built,** ward events become a second kind of Input feed beside input, and their PR adds an amendment to ADR-0055.
- **`CONTEXT.md`:** **Rune** and **Behaviour** are new, and **Ward** is joined from Runes.

**Not decided here:**
- #966's other open questions (the names; `show` against presence; the follow rule; `exit`'s default; Features fetched on first use) belong to the Solid 2 rework's grill;
- the modules' names;
- `@wardic/object`'s declaration, which comes with the layer's build.

## Amendment (#1124, 2026-12-08): the layer is core's Rune and Ward, built from the Effect UI session

The layer decision 7 gave the Solid session never reached core: solid-next's hooks hold the join and the ward (`packages/solid/src/hooks/rune.ts`, `ward.ts`). With the hooks largely done, the owner moved it into core from the Effect UI session, shaped as Effect shapes its own data types. #1124's grill (2026-12-08, Q1–Q25) is ADR-0078. What changes here:

- **Decision 2:** a rune holding an accessor or a getter is no longer Solid's alone. A key's value in core's `Rune` may be a value, a `Reactivity.Accessor` or a getter, read through each binding's Reactivity: Solid tracks it, Effect UI reads it again after each patch (ADR-0078 decision 5). Still Solid's: a signal made in a rune's body, the function rune, and the spread.
- **Decision 5:** a ward's reads come tracked through the binding's Reactivity (`ward.hovering()`), so no binding wraps them; its events are still Input feeds each binding wraps, now in three forms, `Ward.on`, `Ward.listen` and `Ward.events` (ADR-0078 decisions 10 and 11).
- **Decision 6:** a behaviour's rune fills its place in the join when the behaviour returns, `Rune.empty` until then; one that returns without waiting is in the first frame, and Solid's function runes use the same places (ADR-0078 decision 6).
- **Decision 7:** the Effect UI session builds the layer (#1124), on solid-next, and Solid's page wards move onto it in the same series; the Stage's ward follows in #1125. The rule that only an amendment here changes the layer stands: ADR-0078 is that amendment's record.
- **Decision 8:** a rune is a Pipeable data type that a caller may also write as a literal, not a plain shape: `Rune.make(config)` keeps the config's keys as its own fields, and a literal is still a rune (ADR-0078 decision 2). The modules start in `unstable/`, `@wardic/core/unstable/Rune` and `unstable/Ward`, re-exported by each binding (ADR-0078 decision 14). The modules' names, left open above, are those.
