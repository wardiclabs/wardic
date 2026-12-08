# Wards first in a scene: a ward is made as data, its Stage attaches it, and a scene's hooks are `@wardic/solid/three`'s

ADR-0073 gave a scene's Solid 2 binding hooks in `@wardic/three/solid`: a Stage found through a Solid context, `ward(subject, config)` on any Subject, and `createSceneObject` for what joins and leaves. ADR-0075 then made wards and runes the one language under every binding. The Stage round (2026-12-05) brought that language to a scene as a Stage's members, `stage.createWard(mesh, ...runes)` and the rest, on trial.

On 2026-12-06 the owner reopened the shape. Their basis:
1. **It's intuitive,** for an agent and for a developer.
2. **To a degree it feels magical,** as wards and runes do.
3. **It follows Solid's standards.** Ward and rune hooks read like data flow, not JSX. Wards and runes are data, so they can be used anywhere, whatever the renderer, and they connect **without the JSX context tree** where that's possible.

They also ruled that the page and a scene share no `createWard`: what a ward or a rune can do depends on what it edits.

**What the grills read:**
- four shapes, all free of the context: the Stage first (`createWard(stage, mesh, ...runes)`), a Subject rune the Stage gives (`createWard(stage.subject(mesh), ...runes)`), wards first, and a Stage found from the scene a Subject is in;
- a throwaway probe of wards first on `probe/stage-attach`, with the storefront's turn-the-vase and two of the scene lab's cards ported. Its findings are `docs/research/stage-attach-probe.md`. The owner read the ported examples: "I like these examples, they feel much better than the previous api".

The design, in one component:
```tsx
import { createFrameEffect, createRune, createStage, createWard } from "@wardic/solid/three"

const lifts = createRune({ whileHover: { y: 0.12 }, transition: { type: "spring", bounce: 0.3 } })

function Scene(props: { glaze: string }) {
  const vase = createWard(lifts)                                          // the wards, as data
  const glaze = createWard({ animate: () => ({ color: props.glaze }) })
  const stage = createStage({ renderer: () => new WebGLRenderer(), scene, camera })
  stage.attach(vase, piece)                                               // each ward meets its Subject
  stage.attach(glaze, piece.material)
  createFrameEffect(vase.read("y"), (y) => shadow.scale.setScalar(1 - y)) // the app's own write, in the Stage's frame
  return <div class="viewport" ref={stage} />
}
```

## Decisions (grilled 2026-12-06, Q1 to Q43, and the owner's answers at the check-ins of 2026-12-07 and 2026-12-08)

### The shape

1. **A scene's ward is made with no Stage and no Subject** (Q1, Q28), as a page's is: `createWard(...runes)`. Until it's attached:
   - nothing moves;
   - a read gives its runes' `initial` for that name, else the key's identity (1 for `scale`, 0 for the other transforms), else `undefined`;
   - `when`, `next` and `on` wait, and hear what comes after the attach;
   - `animate(ward, …)` starts nothing, resolves at once, and says so once in development. Nothing is queued.

2. **`stage.attach(ward, subject, options?)` is the one way a scene's ward gets its Subject** (Q2, Q37, and the check-in of 2026-12-07).
   - **One Subject a ward, and one ward a Subject.** The Subject is a value or an accessor.
   - **It takes effect at once,** ends with the owner it's called under, and returns nothing.
   - **What's attached comes first.** The grill had the Subject first. At the check-in the owner chose the ward first, so one call reads the same for a ward and for a list's rows.
   - **`createWard(mesh, …)` and a rune's `subject` key go.**
   - **Rejected:** the Stage first, and a Subject rune. Both bind a ward to one Stage as it's made, so it's no longer data.
   - **Rejected:** a Stage found from the scene a Subject is in. A material, a camera outside the scene and a Subject that joins later are in none, and one scene can be drawn by two Stages.

3. **A list's rows and a presence are attached by the same call** (Q6, Q14, Q27, Q30).
   - **Rows:** `createWards(list, ...runes)`, then `stage.attach(rows, (row) => subject, options)`. A row's rune carries no `subject`, and a row's ward has `stage()` as any other.
   - **A presence:** `createPresence(ward, value)` gives the value on show, and its one ward is attached through an accessor over it: `stage.attach(ward, () => meshOf(shown()), { parent })`.
   - **One signature.** `stage.attachEach` was built for rows first, then replaced: a single generic signature puts a rows error on the right argument on TypeScript 5.6, 6 and 7.

4. **Joining and leaving the scene is the attach's, said in its options** (Q3, Q5, Q29).
   - **With no options** the attach leaves the scene's graph alone, and hides: a Subject whose ward takes it off show gets `visible = false` once its exit has landed, and `visible = true` as it comes back.
   - **Given `parent`,** the Subject joins it while its ward has it on show, and leaves once its exit has landed.
   - **`dispose: true`** disposes it as it leaves. Alone, it joins the Subject to the parent it has, else the one it left, else the Stage's scene.
   - **An attach given either makes a Scene object,** the glossary's word for a Subject a scene holds while its ward has it on show.
   - **A ward whose `show` starts off has its Subject hidden at the attach.** Q29 said never at the attach. The build hid it there, so a Subject not yet on show is never drawn, and the owner kept that (2026-12-08).
   - **The `member` rune and `createSceneObject` go.**

5. **A rune names any scene value, and the attach line checks it** (Q9, Q26).
   - A rune is written with no Subject known, so it takes any of three's values. A misspelt name is an error where it's written.
   - The attach line checks a ward's names against its Subject's type, a function rune's too. Its error ends on the name.
   - `createWard` takes no type argument.

### A rune and its Stage

6. **A rune reaches its Stage** (Q4, Q13).
   - **A rune's `ref` is handed its Stage after its Subject:** `ref: (subject, stage) => undo`.
   - **A function rune's ward has `ward.stage()`,** `undefined` until it's attached. It takes `when`, `on`, `next` and its reads in its body and can make Frame effects there, so a behaviour such as turning by a pan is a rune. `ward.drag` stays.

7. **The Stage value is small, and a rune is handed the same one** (Q10, Q37 to Q43). It's the ref that mounts its canvas, and it has `attach`, `invalidate`, `wardic`, and three readers, all functions: `scene()`, `camera()` and `canvas()`. The entry's types are `ThreeStage`, `StageWard` and `AttachOptions`, with no bare `Stage`, `Ward` or `Ref`.

8. **A ward finds no Stage through a context.** Its Stage is the one that attached it. `<WardicStage>` stays for a scene's Batches alone, as they are, until Batches have their own round on this basis (Q12).
   - **Rejected:** the Stage registered on the component's owner. Solid 2's production build gives a component none.
   - **Rejected:** `stage.within(build)`, which is the context tree again.

9. **A ward read bare before its attach is safe** (Q24). On Solid's production build, a component that read its ward in its body ran again as the attach wrote the binding, and the second attach threw. The computation a ward is made in now reads its binding unfollowed, and everything else follows it.

### Hooks as imports

10. **`createFrameEffect(compute, apply)` is an import, and runs on the Stage of the ward it reads** (Q7, Q25).
    - One that reads no ward names its Stage first: `createFrameEffect(stage, compute, apply)`.
    - Two Stages' wards in one Frame effect is a development error.
    - **A Stage's Frame effects run in the order they were made,** whichever ward was attached first. Core's Frame effects gained an ordered add for it, `addMade`, beside `add`, which is as it was.

11. **`animate(ward, …)` is an import** (Q8). It takes a ward, or a sequence whose steps are wards. `stage.animate` goes, and a Subject as it is isn't a step: a mesh that's only animated from code takes an empty ward, `createWard()`, attached.

12. **Drag is a Stage's feature, and a grip is an import** (Q11, Q15, and the size check of 2026-12-07).
    - **`createGrip(row)`** is an import, and the grip's own ward is attached to a child mesh as any other is.
    - **Drag needs `features: [stageDrag]`.** Q11 had drag fetched the first time a ward that drags is attached. It was built and measured: 1.8 KB on the first load of a scene that drags nothing, for the recognizer its chunk shares with the first load, Effect's fork and the bundler's preload helper. The owner dropped it.
    - **Lists need no feature.** `stageLists` goes.

### Packages

13. **A scene's hooks live in `@wardic/solid/three`, and `@wardic/three` is the Environment's binding alone** (the owner's call, Q16, Q21, Q32).
    - **Why:** the page's hooks and a scene's share their code inside one package.
    - **A scene's hooks carry the page's names, and are its own:** `createWard`, `createRune`, `createRuneWith`, `createWards`, `createPresence`, `createGrip`, `createFrameEffect` and `animate`. The page and a scene share no `createWard` (the owner's rule), each being typed by what it edits. For Solid 2's hooks this replaces ADR-0068 decision 3's one `ward()` for every Environment, and ADR-0073 decision 20's rejection of a second `ward` import.
    - **`@wardic/three/solid` is gone.** What lives on moved: `createStage`, the hooks, `TestStage`, and the Batch pieces as they were (`createBatch`, `stageBatches`, `<WardicStage>`). The 2.x halves went with the old entry: `createSceneObject`, and a Stage's own `ward`, `createHover`, `createPress` and `createDrag`.
    - **The dependency flips:** `@wardic/solid` takes `@wardic/three` and `three` as optional peers, as it depends on `@wardic/dom` for the page, and `@wardic/three` has no peer on Solid.
    - **The entry is its own TypeScript project** inside `packages/solid`.
    - **Rejected:** `@wardic/three/solid` kept in place, frozen and deprecated, since it ships in a stable release. The owner chose the move: solid-next is a prerelease branch, and the scene gets skills written for it.

14. **The Stage round's members are removed outright** (Q17): `stage.createWard`, `createWards`, `createPresence`, `createFrameEffect`, `animate`, `member` and `createGrip`, with no deprecation step and no aliases. They were on trial and never in a stable release.

15. **`@wardic/three` leaves the fixed group and goes to 2.0 on its own** (Q22), and `@wardic/solid` takes a major for its removed exports.

16. **`@wardic/solid` keeps a public Stage contract for another Environment's package** (Q20), reshaped by removal: `Stage` and its types, `stageWard`, `StageWardEnvironment`, `StageGraph`, `WardicStage`, and a Batch's and a rune's forms on a Stage (`createBatchOnStage`, `createRuneOnStage`, `createRuneWithOnStage`, `StageHookWard`, `StageRowWard`, `StageGripRune`).
    - **What an attach is built from stays private** (`attachWard`, `attachRows`, `AttachPlace`) until a second Environment needs it (2026-12-08). Their names weren't in the names round.
    - **The hooks name no three.js code.** Their tests run on a Stage over `@wardic/object`'s plain Subjects too.

17. **The main entry's 2.x scene forms stay until 3.0** (2026-12-08): `ward(mesh, config)` and the sensors, deprecated already, and `createFrameEffect` under `<WardicStage>`. They run on a wards-first Stage.

### Servers, diagnostics and skills

18. **A scene's hooks take the same hydration ids in a browser as on a server** (the check-in of 2026-12-07). An attach does nothing on a server. In a browser, a Stage's wait for the page, a `show` ward, a list's rows and a presence each made reactive nodes a server never makes, and each took one of its component's ids, so every key after it was off. `createStage` and `stage.attach` now run under a root with ids of its own.

19. **A scene's misuses have codes, in development alone** (Q23, and 2026-12-08). Each of the twelve has its entry, its page and its section in the `wardic-diagnostics` skill. A production error keeps its message without its code: the codes' names cost 0.1 to 0.2 KB on each scene app's first load, past budgets that are spent.

20. **One skill for scene work, `wardic-solid-three`** (Q23), shipped beside `wardic-solid` and triggered by scene work alone, with a scene section in `wardic-migrate`.

## Consequences

- **ADR-0073 is superseded on Solid's side** in its decisions 5, 8, 12, 14 to 16, 18 to 20, 24 and 28, each marked there, as is ADR-0068's decision 3. ADR-0073's Stage (decisions 11 and 13), a Subject as a value or an accessor (decision 10, now said at the attach), variants down three's graph (decision 17), `TestStage` and `bench:three` stand.
- **`CONTEXT.md`:** **Attach** is new, and **Scene object** and **Stage** are said in its terms.
- **Tests:** the seams run on `TestStage` in Node, the same files on Solid's development and production builds (Q34).
- **Size:** the three scene apps are within 16, 66 and 8 bytes of their budgets, so the scene entry's next growth needs a budget raised first.

**Limits recorded, and left as they are** (2026-12-08):
- **A follower with a `show` has no enter.** A ward that follows the one above it by variants has no `initial` of its own to rest at, so it moves with that ward while it's off show and comes on show where that ward's name puts it. Mounting a Stage's ward per show, as the page's is, would give it one, and changes how `show` works.
- **A rune can't name a value no Environment declares:** a `ShaderMaterial`'s uniform, or a number of the Subject's own. It's refused where it's written.
- **A loading `animate` isn't held by its `<Loading>`.** ADR-0073's `held` (*Amendment (#881)*) has no counterpart, an attach having nothing to render.
- **An accessor's Subjects** aren't counted toward one ward a Subject, and one that's empty at the attach never has its colours split.

**Not decided here:**
- a scene's Batches on this basis, which is the Batch round's;
- the names of what an attach is built from, for a second Environment;
- `@wardic/solid`'s peer range on `@wardic/three`, which still admits 1.x until three's 2.0 is versioned.
