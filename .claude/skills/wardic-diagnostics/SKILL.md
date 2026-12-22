---
name: wardic-diagnostics
description: Map a Wardic diagnostic code to its repair. Use when a console warning, a thrown error, a test failure or a captured Solid artifact names a `[WARDIC_…]` code.
---

<!-- Copied from @wardic/solid@3.0.0-next.8 by scripts/sync-agent-skills.ts: run `bun run skills` after editing packages/solid/skills or `bun run diagnostics`, and don't edit this copy. -->

<!-- Generated from the packages' registries by scripts/diagnostics.ts (`bun run diagnostics`): edit the registry, not this file. -->

# Repairing Wardic code from its diagnostic codes

In development, Wardic reports a broken rule as Solid reports its own: a code, `[WARDIC_…]`, then what happened and how to fix it. Each section below is one code: what it means, why it matters, and the repair. Fix the cause. A code a test makes on purpose is named to its test's gate, never hidden.

## Reading a report

```
[WARDIC_GRIP_ROW_DOESNT_DRAG] createGrip(row): row doesn't drag; give it `drag`, or a behaviour that does.
  in <App> › <Wishlist> › <Row>
  at src/Row.tsx:18:3
```

- **The first line:** the code, then what happened and the fix.
- **`in`:** the components it happened under, root first. A finding from Wardic's frame loop has none.
- **`at`:** where, when the build wrote source locations.
- **A misuse that throws** has the same lines as its error's message.
- **On Solid's diagnostics channel** it's an event with the code, at `warn`, so `@solidjs/diagnostics`' `captureArtifact` records it and a test's `expectDiagnostic` can name it.

## Features

### WARDIC_COMPLETE_UNDER_STRICT

A Complete element (`wardic.*`, `wardic.create`, `ward()`) was rendered where `strict` is on.

**Why:** A Complete element brings every Feature's code with it, whatever it uses. `strict` says the page ships only the Features its elements ask for, so a Complete element under it would undo that.

**Fix:** Use the hooks (`createWard`), which bring only the Features a ward's config uses, or a Slim element (`w.*`, `w.create`, `w.ward()`). Or leave `strict` off.

### WARDIC_FEATURE_MISSING

Something needs a Feature it wasn't given: an element's layout prop, gesture or wide-gamut colour, or a Stage's member.

**Why:** A Slim element (`w.*`, `w.create`) or a `makeWard` instance brings only the Features it's given, so the page ships only their code. A key that needs one it wasn't given does nothing: the layout doesn't animate, the gesture isn't heard, the colour isn't read as one. A Stage, likewise, has only the members its features bring, so one it wasn't given isn't there to call.

**Fix:** Import the Feature the message names and give it to the provider (`<WardicProvider features={[layout]}>`), to `makeWard({ features })`, or, for a Stage's member, to `createStage({ features })`.

## Presence

### WARDIC_EXIT_FORM_MIXED

A ward a hook shows has an `exit` and an `animate` in different forms, a variant name and a values map, so its exit can't be laid over its `animate` as it leaves.

**Why:** A ward a hook shows (its `show`, a `createWards` row, a `createPresence`'s) leaves by its exit laid over the target it was shown at, so a key the exit doesn't name keeps that target. Names lay over names, and a values map over a values map, but a name and a values map can't be laid over each other without resolving the name. Such a ward leaves by its exit alone: a key the exit doesn't name falls back to its `initial`, and its followers, which follow names, are handed none.

**Fix:** Write the exit in its `animate`'s form: a variant name under a name (`exit: "gone"`, with `gone: { opacity: 0 }` among its variants), or a values map under a values map.

**Before:**

```tsx before
import { createRune, createWards } from "@wardic/solid/hooks"

const comesIn = createRune({
  variants: { away: { opacity: 0, x: -12 }, here: { opacity: 1, x: 0 } },
  initial: "away",
  animate: "here",
  exit: { opacity: 0 },
})

const rows = createWards(items, comesIn)
```

**After:**

```tsx solid2
import { createRune, createWards } from "@wardic/solid/hooks"

const comesIn = createRune({
  variants: { away: { opacity: 0, x: -12 }, here: { opacity: 1, x: 0 }, gone: { opacity: 0 } },
  initial: "away",
  animate: "here",
  exit: "gone",
})

const rows = createWards(items, comesIn)
```

### WARDIC_EXIT_STILL_LOADING

A ward a `<Presence>` took left with its `exit` still loading, so it left at once, with no exit.

**Why:** A `<Presence>` takes a ward as its component ends, and a value made in that component ends with it, so one still loading never lands; one made above can't be told from it as the ward leaves. So a ward a `<Presence>` takes whose `exit` is still loading leaves at once. A ward with a `show` of its own, or a `createPresence`'s, keeps its component while it leaves, and its leave waits for its exit to land.

**Fix:** Make the value above the component, and let it land before the ward leaves, or show the ward with `createPresence`, which keeps its component while it leaves.

**Before:**

```tsx before
import { createMemo, Show } from "solid-js"
import { createWard, Presence } from "@wardic/solid/hooks"

function Card(props) {
  const side = createMemo(() => sideOf(props.id))
  const card = createWard({ animate: { x: 0 }, exit: () => ({ x: side() }) })
  return <div {...card} />
}

<Presence>
  <Show when={open()}>
    <Card id={id()} />
  </Show>
</Presence>
```

**After:**

```tsx solid2
import { createMemo, Show } from "solid-js"
import { createWard, Presence } from "@wardic/solid/hooks"

function Card(props) {
  const card = createWard({ animate: { x: 0 }, exit: () => ({ x: props.side() }) })
  return <div {...card} />
}

const side = createMemo(() => sideOf(id()))

<Presence>
  <Show when={open()}>
    <Card side={side} />
  </Show>
</Presence>
```

### WARDIC_EXIT_WHEN

A ward's `when` was asked for one of its exits, which it doesn't take.

**Why:** An effect over `when("exitStart")` runs only while the component that made it lives, and a ward's leave often outlasts that component. Under a `<Presence>`, Solid ends the component as its exit starts, before the leave is told; the last ward to land in a leaving row or presence value ends with it, in the flush that tells its end. The effect would never run, and nothing would say so.

**Fix:** Listen with `ward.on("exitStart", fn)`: Wardic calls `fn` as the exit is told, wherever the ward is, its component ended or not, and `fn` can write your state, as an event handler can. Or `next("exitStart")` for the next one alone, or an `each` loop. A list's and a presence's own `when("exitComplete")` still take exits: their effects live above what leaves.

**Before:**

```tsx before
import { createEffect } from "solid-js"
import { createWard } from "@wardic/solid/hooks"

export const Lesson = () => {
  const page = createWard({ exit: { opacity: 0 } })
  createEffect(page.when("exitStart"), () => {
    const release = page.hold()
    void saveDraft().finally(release)
  })
  return <article {...page} />
}
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

export const Lesson = () => {
  const page = createWard({ exit: { opacity: 0 } })
  page.on("exitStart", () => {
    const release = page.hold()
    void saveDraft().finally(release)
  })
  return <article {...page} />
}
```

### WARDIC_PRESENCE_SCOPE_REUSED

A presence scope's `within` was used round a second boundary while the first is still on the page.

**Why:** A presence scope is one boundary: its `exiting()`, `next` and `when` tell of what leaves inside it. Used round two at once, it tells of both as one, so a wait on one ends when the other's exit does.

**Fix:** Make a scope for each boundary, with `createPresenceScope` where each is drawn.

### WARDIC_PRESENCE_WARD_HAS_SHOW

`createPresence(ward, value)` was given a ward that has a `show` of its own, or is a list's row.

**Why:** A presence decides when its ward is on the page and when it leaves. A ward with its own `show`, or a row that its list shows, already has something deciding that, and the two would fight.

**Fix:** Make a ward for the presence alone, with no `show`, and let the presence show it. A list's rows leave by their list: use `createWards` for a list.

### WARDIC_PRESENCE_WARD_TAKEN

A ward given to `createPresence` already has a presence.

**Why:** A presence drives its ward's coming and going. Two presences on one ward would each try to show and remove it.

**Fix:** Make a ward for each presence.

**Before:**

```tsx before
import { createPresence, createWard } from "@wardic/solid/hooks"

const panel = createWard(fadesIn)
const a = createPresence(panel, open)
const b = createPresence(panel, other)
```

**After:**

```tsx solid2
import { createPresence, createWard } from "@wardic/solid/hooks"

const a = createPresence(createWard(fadesIn), open)
const b = createPresence(createWard(fadesIn), other)
```

## Refs and spread

### WARDIC_HOOK_WARD_IN_WARDREF

A ward `createWard` made was given to a component's `wardRef`.

**Why:** `wardRef` drives a ward made with `ward(config)`, or calls a function with the component's own ward. A hooks ward finds its Subject by its spread, so given to `wardRef` it never would, and nothing it says would move.

**Fix:** Spread the ward on the element (`{...ward}`), or on a component that forwards its `ref`.

### WARDIC_REF_NOT_CALLED

A ward was spread on a component that never called its `ref`, so no element is its Subject.

**Why:** A ward finds its Subject through the `ref` in its spread. A component that takes the spread but doesn't pass `ref` on to the element it renders leaves the ward with nothing to move: nothing it says moves anything.

**Fix:** In the component, pass `props.ref` to the element it renders (`<div ref={props.ref}>`), or spread its props on that element whole. Or spread the ward on an element of your own.

**Before:**

```tsx before
function Card(props) {
  return <div class="card">{props.children}</div>
}
<Card {...card} />
```

**After:**

```tsx solid2
function Card(props: { ref?: (el: HTMLElement) => void; children?: unknown }) {
  return <div class="card" ref={props.ref}>{props.children as never}</div>
}
```

### WARDIC_REF_NOT_FORWARDED

A component wrapped by `w.create` or `wardic.create` didn't forward its `ref`.

**Why:** The wrapper reaches the element it animates through the component's `ref`. A component that doesn't pass `ref` on to the element it renders gives it nothing to animate.

**Fix:** Pass `props.ref` to the element the component renders, or spread its props on that element whole.

### WARDIC_RUNE_READ_TOO_EARLY

A function rune used a member of its ward in the rune's body, before the ward was made.

**Why:** A ward is made from all its runes, so it doesn't exist while one of them is still running. A member of it read there has nothing to read yet.

**Fix:** Use the member where the ward is rendered, or in an effect or a callback the rune sets up, which run once the ward is made.

### WARDIC_STAGE_SUBJECT_ON_THE_PAGE

A page hook or the page's `animate` was given a scene's Subject or ward: an object with an `is…` flag, as three.js's are, or a ward a scene's `createWard` made.

**Why:** The page's hooks and `animate` move elements on the page. A scene's Subject is its app's own object, drawn by its Stage, and its ward is a scene's: the page has nothing of either to move, so it would move nothing. Development tells a scene's Subject by an own `is…` key set `true` (`isObject3D`, `isMaterial`).

**Fix:** Use the scene's own hook of the same name, from the entry for its Environment (`@wardic/solid/three`, for three.js): its `createWard`, attached with `stage.attach(ward, mesh)`; `animate(ward, target)` for a run; and its `createPresence` and `createGrip`.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/hooks"

const crate = createWard(mesh, lift)
```

**After:**

```tsx solid2
import { createStage, createWard } from "@wardic/solid/three"

const crate = createWard(lift)
const stage = createStage({ renderer, scene, camera })
stage.attach(crate, mesh)
```

### WARDIC_STYLE_BESIDE_SPREAD

A ward was handed an element that never read its `style`: a `style` beside its spread replaced it, a component didn't pass `props.style` on, or the ward was called with the element and not spread.

**Why:** A ward's spread gives its Subject a `style` too: its initial values, and the styles it keeps. A `style` written after the spread replaces it, as any later prop does, so those never reach the Subject. A ward called with an element (`ward(el)`), as 2.x's could be, hands it the element with no spread at all; the check can't tell that from a replaced style.

**Fix:** Give the style through the ward, `{...ward.with({ style })}`, or as its own `style`. A component the ward is spread on passes `props.style` to the element it renders with `props.ref`. An element the app doesn't render, the page's root or a portal's host, is given with a rune's `subject`: `createWard({ subject: () => document.documentElement })`.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/hooks"

export const Card = () => {
  const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
  return <div {...card} style={{ width: "40px" }} />
}
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

export const Card = () => {
  const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
  return <div {...card.with({ style: { width: "40px" } })} />
}
```

### WARDIC_SUBJECT_NOT_ONE_ELEMENT

A rune's `subject` didn't resolve to one element.

**Why:** A ward moves one Subject. A `subject` that resolves to nothing, to text, or to several elements leaves it nothing it can drive.

**Fix:** Give `subject` the one element the ward should move, or an accessor of it, or leave `subject` out and spread the ward on that element.

### WARDIC_WARD_MADE_IN_SPREAD

`ward(config)` was called inside a spread, so a new ward was made each time the element's props ran.

**Why:** Solid 2 runs a spread's expression again on every run of the element's props. A ward made there is a new ward each time, and the one before it is lost mid-animation.

**Fix:** Make the ward once, in the component's body, and spread that: `const card = ward(config)`, then `<div {...card} />`.

### WARDIC_WARD_ON_TWO_SUBJECTS

One ward was spread on, or given to, a second element while the first is still on the page.

**Why:** A ward drives one Subject at a time: its values, its gestures and its exits are that Subject's. Two elements on one ward would fight over them, so Wardic refuses the second.

**Fix:** Make one ward for each element, where each is drawn: in the `<For>` callback, or in a component of its own. A ward that moves from one element to the next, the first gone before the second arrives, is fine.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/hooks"

const card = createWard(fadesIn)
<div {...card} />
<div {...card} />
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

function Card() {
  const card = createWard(fadesIn)
  return <div {...card} />
}
```

### WARDIC_WARD_WITHOUT_OWNER

`createWard` was called with no owner: outside a component or a root, at a module's top or in an event handler.

**Why:** A ward lives as long as the component it's made in, and ends with it. Made with no owner, nothing would end it, and it couldn't find the provider or the page around it.

**Fix:** Make the ward in the component that draws its Subject, and spread it there. A hook that holds state gives runes, which the component makes its ward of.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/hooks"

const card = createWard({ animate: { opacity: 1 } })

export const Card = () => <div {...card} />
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

export const Card = () => {
  const card = createWard({ animate: { opacity: 1 } })
  return <div {...card} />
}
```

### WARDIC_WARDREF_CONFLICT

A ward given to `wardRef` and its element disagree: a key set on both, variants on the ward with its keys on the element, or the ward made outside the element's variant parent.

**Why:** A ward given to `wardRef` and the element it's on make one config. A key set in both places, or a ward's variants split from the keys that read them, leaves it unclear which wins.

**Fix:** Set each key in one place: in `ward({ … })`, or on the element. A ward with variants takes its variant keys too. A ward made outside its element's variant parent names it with `ward(config, { parent })`, or stands alone with `inherit: false`.

## Follow, variants and config

### WARDIC_ACCESSOR_RETURNED_PROMISE

A key's accessor returned a promise.

**Why:** An accessor is called at every read of its key, so one that fetches would fetch at each read. A ward can't animate to a promise either.

**Fix:** Give the key an async memo, `key: createMemo(() => …)`, which fetches once and holds the value it resolves to.

### WARDIC_CONFIG_AS_ACCESSOR

A whole config was given as one accessor (`ward(() => ({ … }))`).

**Why:** A config is read key by key, so each key follows its own source. One accessor for all of it would make every key rerun whenever any of them changed.

**Fix:** Give the config as an object and make the keys that change reactive one at a time: `ward({ animate: () => ({ x: x() }) })`, a getter, a store or a component's props.

### WARDIC_FOLLOW_LEADER_UNNAMED

A ward follows a leader that names no states.

**Why:** A follower takes its leader's variant names for the values it doesn't set. A leader whose `animate` and `initial` are values, not names, has no names to give, so the follower's own `variants` never play.

**Fix:** Give the leader `variants` and name its states in `animate` (`animate: "open"`), or give the follower values of its own instead of following.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/hooks"

const panel = createWard({ animate: { opacity: 1 } })
const chevron = createWard({ follow: panel, variants: { open: { rotate: 180 } } })
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

const panel = createWard({ variants: { open: { opacity: 1 } }, animate: "open" })
const chevron = createWard({ follow: panel, variants: { open: { rotate: 180 } } })
```

### WARDIC_KEY_LOADING_AT_SETUP

A key was still loading when its ward was made.

**Why:** A ward reads some keys once, as it's made: where it starts, and what it's set up with. A key whose async source hasn't resolved has nothing to read then.

**Fix:** Give the key a value to start from, such as an `initial`, or make the ward once its data is in, inside the `<Loading>` that waits for it.

### WARDIC_PARENT_WITHOUT_VARIANTS

`ward(config, { parent })` named a parent that carries no variants.

**Why:** A child joins its parent's variants through the parent's variant node. A parent with no `variants` or `inherit` in its config only listens: its element's props hold its variants, so there's nothing for the child to join by `{ parent }`.

**Fix:** Render the child inside that ward's element, where it joins through the tree, or put the variants in the parent's `ward({ … })`.

### WARDIC_RUNE_WITH_INVALID

`Rune.withApi(rune, api)`, or Solid's `createRuneWith(rune, api)`, was given something it can't carry: a rune that already carries an API, an API member named `pipe` or like one of the rune's keys, or, on Solid, a bare function.

**Why:** A rune that carries an API is one value that's both: a rune where a ward is given it, and an API where the app calls it. A second API would hide the first; an API member named like a rune key would hide that key from the ward, and one named `pipe` the rune's own `pipe`; a bare function isn't a rune a ward can read. `Rune.withApi` refuses each in every build, `createRuneWith` in development too.

**Fix:** Give it the rune as written, with one API that has every member. Give an API member that clashes another name. On Solid, write a behaviour as `createRune((ward) => …)`.

## Grips and reorder

### WARDIC_DRAG_CONTAINER_MISSING

`dragConstraints` names a container that isn't on the page when a drag starts.

**Why:** A drag is held inside its container's box, measured as the drag starts. With no container there's no box, so that drag runs unconstrained. It's said once for the element; each drag measures again.

**Fix:** Render the container before the element can be dragged, and keep it on the page while it can be. Or give `dragConstraints` a box of numbers, `{ top, left, right, bottom }`.

### WARDIC_DRAG_NOT_GIVEN

A rune listens to `ward.drag`, but nothing gives the ward a `drag`.

**Why:** `ward.drag`'s samples, keys and measured box are a dragging ward's. With no `drag` key, the ward never drags, so the behaviour listening to it never hears a sample.

**Fix:** Give the ward `drag` (`createRune({ drag: "x" })`), or have the behaviour return `drag` in the rune it makes.

### WARDIC_GRIP_AFTER_ROW

On a server, a grip was given to its ward after its row rendered.

**Why:** A row with a grip on the page renders differently: no `touch-action` of its own, and its grips the tab stops. A server counts a grip as it's given to a ward, and renders the markup in order, so a grip's ward made in the markup after its row, in a toolbar beside it, is counted once the row has rendered: the server's row is one with no grips while the browser's has one.

**Fix:** Make the grip's ward in the component's body, before the markup, and spread it in the markup.

**Before:**

```tsx before
const grip = createGrip(card)

<article {...card}>…</article>
<header {...createWard(grip)}>Drag</header>
```

**After:**

```tsx solid2
const grip = createGrip(card)
const handle = createWard(grip)

<article {...card}>…</article>
<header {...handle}>Drag</header>
```

### WARDIC_GRIP_ROW_DOESNT_DRAG

A grip was made for a ward that doesn't drag.

**Why:** A grip starts its row's drag: a press on it is one the row's drag hears. A row with no `drag` has no drag to start, so the grip does nothing, and the row can't be moved by it.

**Fix:** Give the row `drag` (`createRune({ drag: "y" })`), or a behaviour rune whose ward drags, such as a `createReorder` list's `list.item(value)`. If the row isn't meant to move, give it no grip.

**Before:**

```tsx before
import { createGrip, createWard } from "@wardic/solid/hooks"

const row = createWard(fadesIn)
const grip = createWard(createGrip(row as never))
```

**After:**

```tsx solid2
import { createGrip, createWard } from "@wardic/solid/hooks"

const row = createWard(fadesIn, list.item(value))
const grip = createWard(createGrip(row))
```

### WARDIC_REORDER_ITEM_OUTSIDE_GROUP

A `<Reorder.Item>` was rendered outside a `<Reorder.Group>`, or a `<Reorder.Grip>` outside a `<Reorder.Item>`.

**Why:** An item finds its list through its group, and a grip its row through its item. Outside them there's no list to reorder in, or no row to drag.

**Fix:** Render each item among its group's children, and each grip among its item's.

### WARDIC_REORDER_ITEM_REMOUNTED

A Reorder item was unmounted and mounted again with the same value in one task.

**Why:** That's what a list keyed by index does when its order changes: each row's element is made again for whichever value lands on it. An element made again starts over, so the item's move doesn't animate from where it was, and a drag on it ends.

**Fix:** Key the items by their value, as the message says: in Solid, a keyed `<For each={items}>`, not `<For keyed={false}>` or `.map`.

### WARDIC_REORDER_REF_NOT_FUNCTION

`<Reorder.Group>`'s `groupRef` or `<Reorder.Item>`'s `wardRef` was given a group or ward made beforehand.

**Why:** These take a function the component calls with the group or ward it makes. A group or ward made beforehand isn't one the component can drive.

**Fix:** Give the config as the component's props, and a function to `groupRef` or `wardRef` to be handed what it makes: `wardRef={(row) => …}`.

## Animating from code

### WARDIC_RUN_WITHOUT_SUBJECT

A run from code (`animate(ward, …)`, a sequence's `[ward, …]`) was given a ward with no Subject: not rendered yet, hidden by its `show`, or gone.

**Why:** A ward stands for its Subject as a run starts. With none on the page there's nothing to animate, so the run starts nothing and its controls resolve at once. A run is a moment, and doesn't wait for its Subject to arrive: a ward its `show` hides may never show.

**Fix:** Start the run once the ward's Subject is on the page: from an event on it, in `onSettled` for one its component renders, or from an effect over what shows it. A run started in a component's body comes before its Subject is rendered.

**Before:**

```tsx before
import { createAnimate } from "@wardic/solid"
import { createWard } from "@wardic/solid/hooks"

function Card() {
  const card = createWard()
  const [, animate] = createAnimate()
  animate(card, { x: [0, 8, -8, 0] })
  return <div {...card}>Saved</div>
}
```

**After:**

```tsx solid2
import { createAnimate } from "@wardic/solid"
import { createWard } from "@wardic/solid/hooks"
import { onSettled } from "solid-js"

function Card() {
  const card = createWard()
  const [, animate] = createAnimate()
  onSettled(() => {
    animate(card, { x: [0, 8, -8, 0] })
  })
  return <div {...card}>Saved</div>
}
```

## Scenes

### WARDIC_ATOM_BEFORE_ATTACH

`ward.atom(name)` was asked of a scene's ward that isn't attached.

**Why:** An Atom holds its Subject's value as Wardic draws it. A ward that isn't attached has no Subject, so there's no value to hold. Its `read` gives its runes' `initial` meanwhile; an Atom has no such stand-in.

**Fix:** Ask for the Atom after `stage.attach(ward, subject)`, or use `ward.read(name)`, which reads before the attach and follows the Subject after it.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/three"

const lifts = createWard({ whileHover: { y: 0.3 } })
const y = lifts.atom("y")
stage.attach(lifts, vase)
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/three"

const lifts = createWard({ whileHover: { y: 0.3 } })
stage.attach(lifts, vase)
const y = lifts.atom("y")
```

### WARDIC_FRAME_EFFECT_TWO_STAGES

A scene's Frame effect read wards of two Stages in its compute.

**Why:** A Frame effect runs in one Stage's frame, after that Stage's writes and before its render. Wards of two Stages are drawn in two frames, so no one frame has both.

**Fix:** Make a Frame effect for each Stage, each reading that Stage's wards. To carry a value from one scene to the other, write it to a signal in one's apply and read it in the other's compute.

### WARDIC_FRAME_EFFECT_WITHOUT_STAGE

A scene's `createFrameEffect(compute, apply)` read no ward in its compute, so it has no Stage to run on.

**Why:** A scene's Frame effect runs in the frame of the Stage of the ward it reads. One whose compute reads a signal alone, or reads its ward only under a condition its first run doesn't take, names no Stage.

**Fix:** Read a ward in the compute (`ward.read(name)`, `ward.when(name)`, `ward.hovering()`), or name the Stage first: `createFrameEffect(stage, compute, apply)`.

**Before:**

```tsx before
import { createFrameEffect } from "@wardic/solid/three"

createFrameEffect(
  () => props.glow,
  (glow) => {
    light.intensity = glow
  },
)
```

**After:**

```tsx solid2
import { createFrameEffect } from "@wardic/solid/three"

createFrameEffect(
  stage,
  () => props.glow,
  (glow) => {
    light.intensity = glow
  },
)
```

### WARDIC_GRIP_OUTSIDE_ROW

A scene's grip was attached to a Subject that isn't its row's or below it.

**Why:** A press on a scene's grip reaches its row's drag through the row's Subject. A grip outside it can't start the drag, and while it's on show the row drags from its grips alone, so the row can't be dragged at all. On the page a grip can sit anywhere: one outside its row starts the row's drag itself.

**Fix:** Make the grip's Subject a child of the row's.

### WARDIC_GRIP_ROW_NOT_ATTACHED

A scene's grip came on show before the row it grips was attached.

**Why:** A grip starts its row's drag: a press on the grip's Subject is one its row's drag hears. A row that isn't attached has no Subject, and no drag to start.

**Fix:** Attach the row before its grips.

**Before:**

```tsx before
import { createGrip, createWard } from "@wardic/solid/three"

const crate = createWard({ drag: "x" })
stage.attach(createWard(createGrip(crate)), knob)
stage.attach(crate, mesh)
```

**After:**

```tsx solid2
import { createGrip, createWard } from "@wardic/solid/three"

const crate = createWard({ drag: "x" })
stage.attach(crate, mesh)
stage.attach(createWard(createGrip(crate)), knob)
```

### WARDIC_NOT_A_SCENE_WARD

`stage.attach`, a scene's `animate` or its `createPresence` was given something that isn't a scene's ward: a Subject, a config, or a page's ward.

**Why:** A scene's ward is what `createWard` from the scene's entry makes: what an attach gives a Subject, what a run moves and what a presence shows. A mesh isn't one, and nor is a ward `@wardic/solid/hooks` made, which moves an element.

**Fix:** Make the ward with `createWard` from `@wardic/solid/three`, and give `attach` the ward first, then its Subject. A Subject that's only animated from code still gets a ward, an empty one: `createWard()`.

**Before:**

```tsx before
import { animate, createWard } from "@wardic/solid/three"

stage.attach(mesh, createWard(lifts))
animate(lid, { rotateX: 0 })
```

**After:**

```tsx solid2
import { animate, createWard } from "@wardic/solid/three"

stage.attach(createWard(lifts), mesh)
const turns = createWard()
stage.attach(turns, lid)
animate(turns, { rotateX: 0 })
```

### WARDIC_PRESENCE_AFTER_ATTACH

A scene's `createPresence(ward, value)` was given a ward that's attached already.

**Why:** A scene's presence returns the value on show, for its ward's Subject to follow. A ward attached before its presence has its Subject already, so nothing would follow the value.

**Fix:** Call `createPresence` first, then attach the ward to an accessor over what it returns.

**Before:**

```tsx before
import { createPresence } from "@wardic/solid/three"

stage.attach(swaps, SHAPES.cube)
const shown = createPresence(swaps, () => props.shape)
```

**After:**

```tsx solid2
import { createPresence, createWard } from "@wardic/solid/three"

const swaps = createWard({ initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 } })
const shown = createPresence(swaps, () => props.shape)
stage.attach(swaps, () => meshOf(shown()))
```

### WARDIC_SCENE_KEY_NOT_CARRIED

A scene's ward was given a key a scene doesn't carry: `subject`, `follow`, `props`, `tag`, or one of the page's focus and viewport keys.

**Why:** A scene's Subject is the app's own object, drawn by its Stage. It has no markup to spread `props` into or to name by `tag`, it takes no focus, and it has no viewport. Its Stage gives it its Subject, so a rune's `subject` has nothing to say, and its variants pass down the scene's graph, so it follows no ward by `follow`.

**Fix:** Leave the key out. Give the ward its Subject with `stage.attach(ward, subject)`. For what `follow` does, parent the Subject under its leader's in the scene's graph and give it `variants` with no `animate`. Set what `props` would set on the object in a rune's `ref`.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/three"

const pip = createWard({ follow: card, variants: PIP })
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/three"

// The pip's mesh is a child of the card's in the scene: its ward follows the card's variant.
cardMesh.add(pipMesh)
stage.attach(createWard({ variants: PIP }), pipMesh)
```

### WARDIC_STAGE_DRAG_NOT_GIVEN

A scene's ward has `drag`, and its Stage wasn't given the feature that drags.

**Why:** A Stage's drag is a feature: its code ships only in a scene that gives it. A Stage without it has nothing to drag with, so the ward's `drag` would do nothing. It's thrown in development alone: a production build drags nothing, and says nothing.

**Fix:** Give `createStage` the feature: `createStage({ …, features: [stageDrag] })`.

**Before:**

```tsx before
import { createStage, createWard } from "@wardic/solid/three"

const stage = createStage({ renderer, scene, camera })
stage.attach(createWard({ drag: true }), crate)
```

**After:**

```tsx solid2
import { createStage, createWard, stageDrag } from "@wardic/solid/three"

const stage = createStage({ renderer, scene, camera, features: [stageDrag] })
stage.attach(createWard({ drag: true }), crate)
```

### WARDIC_SUBJECT_HAS_A_WARD

A Subject was attached a second ward while the first still has it.

**Why:** Two wards on one Subject would each write its values and each hear its input: what a frame shows would be whichever wrote last. A ward has one Subject at a time, and a Subject one ward. Checked in development builds alone: a scene's attach throws it, and a ward of core's reports it where its binding gives it its checks.

**Fix:** Give one ward the runes of both (`createWard(lifts, glazed)`, or `Rune.join(lifts, glazed)`), or attach the second once the first is detached. A part of a Subject that's a Subject of its own, as a scene's material is of its mesh, can have a ward of its own.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/three"

stage.attach(createWard(lifts), vase)
stage.attach(createWard(glazed), vase)
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/three"

stage.attach(createWard(lifts, glazed), vase)
```

### WARDIC_SUBJECT_IN_NO_SCENE

A Subject was attached that's in no scene, with nowhere said for it to join.

**Why:** A Stage draws its scene. An object outside it is animated all the same and never drawn, so nothing shows.

**Fix:** Add the object to the Stage's scene before attaching it, or say where it joins: `stage.attach(ward, subject, { parent })`, which adds it while its ward has it on show and takes it out once its exit has landed.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/three"

const crate = new Mesh(geometry, material)
stage.attach(createWard(rises), crate)
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/three"

const crate = new Mesh(geometry, material)
stage.attach(createWard(rises), crate, { parent: scene })
```

### WARDIC_SUBJECT_NOWHERE_TO_JOIN

A Subject was attached with `dispose` and no `parent`, on a Stage that adopts a runtime and has no scene of its own.

**Why:** A Subject that joins and leaves needs a parent to join: the one given, else the one it has, else the Stage's scene. A Stage adopting a runtime made outside Solid has no scene of its own.

**Fix:** Say where it joins: `stage.attach(ward, subject, { parent: group })`.

### WARDIC_WARD_ATTACHED_TWICE

A scene's ward, or a list's rows, were attached a second time while their first attach still holds.

**Why:** A ward moves one Subject at a time: its values, its gestures and its exits are that Subject's. A second attach would have two Subjects fight over them, so the Stage refuses it. A list's rows are attached once, each row to its own Subject.

**Fix:** Make a ward for each Subject: a rune kept in a constant gives both the same motion. To move one ward from Subject to Subject, attach it to an accessor, `stage.attach(ward, () => active())`. An attach ends with the owner it was called under, and the ward is free again then.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/three"

const lifts = createWard({ whileHover: { y: 0.3 } })
stage.attach(lifts, crate)
stage.attach(lifts, barrel)
```

**After:**

```tsx solid2
import { createRune, createWard } from "@wardic/solid/three"

const lifts = createRune({ whileHover: { y: 0.3 } })
stage.attach(createWard(lifts), crate)
stage.attach(createWard(lifts), barrel)
```

## Style

### WARDIC_CANT_BLEND

Two values an animation moves between can't be blended, so the value switches to the target at the first frame instead of moving.

**Why:** An animation moves through the values between its two ends, and two causes leave it none. **Their units or shapes differ:** `10px` and `2em`, two lists of different lengths, or two filters whose functions differ (`blur(4px)` and `saturate(1.5)`), are read by the same interpolator but have no values between them. **No interpolator reads both:** `auto` beside `10px`, `currentColor` beside `#f00`, a `color-mix()` beside a hex, a `calc()` beside a plain length; one end is a value Wardic animates, the other one it can't read alongside it. Either way Wardic switches at the first frame, as Motion does for values too different to mix. The second is said in development alone, once per key and pair; a pair neither end of which is read (`display` from `flex` to `grid`) switches by design and says nothing. On the page, a longer value's numbers in two units of one type blend as the browser blends them (`blur(1em)` to `blur(4px)`, through a `calc()`), and a filter whose functions start the other's blends too, the shorter list taking the rest at their identity.

**Fix:** Write both ends the same way. Give both the same unit (`10px` to `20px`) and the same shape: as many numbers, in the same order. For a filter, the same functions in the same order, or one list the other's first functions, with no `url()` in either. For a keyword or a colour nothing reads beside it, write the value it stands for (`0px` for `auto` where that's what it is, the colour itself for `currentColor`). Where switching is meant, set the key with no animation: `transition: { "margin-left": { duration: 0 } }`.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/hooks"

const tab = createWard({ initial: { "margin-left": "auto" }, animate: { "margin-left": "12px" } })
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

const tab = createWard({ initial: { "margin-left": "0px" }, animate: { "margin-left": "12px" } })
```

### WARDIC_TRANSFORM_STRING_DROPPED

A `transform` string in `style` was dropped, because the same `style` sets a transform key.

**Why:** Wardic draws `x`, `scale`, `rotate` and the other transform keys as one `transform`, as Motion does. A `transform` string beside them can't join it, so the keys win and the string is ignored, which can move or turn the element in a way its author didn't write.

**Fix:** Give the whole transform as keys (`{ x: 10, scale: 2 }`), or keep the string and leave the keys out of that `style`.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/hooks"

const box = createWard({ style: { transform: "scale(2)", x: 10 } })
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

const box = createWard({ style: { scale: 2, x: 10 } })
```

## Runtime and page

### WARDIC_ENV_ASYNC

The `env` given to a `<WardicProvider>` waits as it builds.

**Why:** A provider builds its `env` at once, as its first element renders. A Layer that waits as it builds, such as `DevTools.layer()` waiting for its connection, can't be built there.

**Fix:** Build the Layer that waits before the app renders, and give its services in the `env`: `Layer.succeedContext(await Effect.runPromise(Layer.buildWithScope(layer, scope)))`.

### WARDIC_NO_PROVIDER

Something that reads Wardic's runtime (`useWardicRuntime`, `useAnimateLayout`, …) was called with no `<WardicProvider>` above it and no page set up.

**Why:** It reads what a provider makes, or the page the hooks set up: its Effect runtime, its Features, its layout system. The hooks set the page up as they're imported, so an app that never imports them, on the 2.x components alone, has neither until it renders a provider.

**Fix:** Set the page up with no provider: importing `@wardic/solid/hooks` does, with `DomLive`, and `setupWard({ env })` from it gives it your own. Or render the component inside a `<WardicProvider env={DomLive}>`; `createWardicScope({ env }).within(…)` gives part of the page its own.

### WARDIC_TRACER_WITHOUT_SPANS

The `env` installs a tracer, but gives no `WardicSpans`, so Wardic opens no spans.

**Why:** Wardic's spans are the app's to give: `WardicSpans` opens them under the tracer installed. Without it, the tracer sees none of Wardic's animations.

**Fix:** Merge `WardicSpans` beside the Environment, `Layer.mergeAll(DomLive, WardicSpans, …)`, or leave the tracer out if Wardic's spans aren't wanted.

## App callbacks

### WARDIC_CALLBACK_THREW

A function the app gave Wardic threw: a callback (`onComplete`, `onExitComplete`, a gesture's), a function variant or delay, a Live value's mixer or dependent, an easing, or an effect run for the app.

**Why:** Wardic catches it so the animation, and everything else, goes on. It logs it at Error with its cause and hands the cause to the app's `ErrorReporter`s. The label after the code names the function that threw; the cause under it is the app's own error. A function that throws on each call is reported once for the run of throws, and again after a call that returns.

**Fix:** Fix the function the label names: the cause's stack points into the app's code.

### WARDIC_LAYOUT_CALLBACK_PROMISE

The function given to `animateLayout` returned a promise.

**Why:** `animateLayout(fn)` measures the layout before `fn` runs and again at the end of that task, and animates the difference. An async `fn` stops at its first `await`, so a change it makes after that lands in a later task, unmeasured, and jumps.

**Fix:** Await what you need before calling `animateLayout`, and give it a function that makes the layout change at once.
