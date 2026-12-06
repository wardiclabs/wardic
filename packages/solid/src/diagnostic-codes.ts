/**
 * The Solid binding's coded diagnostics (solid-next, the skill grill's Q12, Q18): each code it reports
 * (`report` and `misuse`, `./diagnostics.ts`), with what the docs and the `wardic-diagnostics` skill
 * say of it, both generated from here by `scripts/diagnostics.ts`. Imported by nothing an app runs.
 *
 * @module
 */
import type * as Diagnostic from "@wardic/core/unstable/Diagnostic"

export const CODES: ReadonlyArray<Diagnostic.Entry> = [
  {
    code: "WARDIC_GRIP_ROW_DOESNT_DRAG",
    group: "Grips and reorder",
    summary: "A grip was made for a ward that doesn't drag.",
    why: "A grip starts its row's drag: a press on it is one the row's drag hears. A row with no `drag` has no drag to start, so the grip does nothing, and the row can't be moved by it.",
    repair: "Give the row `drag` (`createRune({ drag: \"y\" })`), or a behaviour rune whose ward drags, such as a `createReorder` list's `list.item(value)`. If the row isn't meant to move, give it no grip.",
    example: {
      before: 'import { createGrip, createWard } from "@wardic/solid/hooks"\n\nconst row = createWard(fadesIn)\nconst grip = createWard(createGrip(row as never))',
      after: 'import { createGrip, createWard } from "@wardic/solid/hooks"\n\nconst row = createWard(fadesIn, list.item(value))\nconst grip = createWard(createGrip(row))',
    },
    notes: ["The behaviour-runes grill's Q14, Q20"],
  },
  {
    code: "WARDIC_WARD_ON_TWO_SUBJECTS",
    group: "Refs and spread",
    summary: "One ward was spread on, or given to, a second element while the first is still on the page.",
    why: "A ward drives one Subject at a time: its values, its gestures and its exits are that Subject's. Two elements on one ward would fight over them, so Wardic refuses the second.",
    repair: "Make one ward for each element, where each is drawn: in the `<For>` callback, or in a component of its own. A ward that moves from one element to the next, the first gone before the second arrives, is fine.",
    example: {
      before: 'import { createWard } from "@wardic/solid/hooks"\n\nconst card = createWard(fadesIn)\n<div {...card} />\n<div {...card} />',
      after: 'import { createWard } from "@wardic/solid/hooks"\n\nfunction Card() {\n  const card = createWard(fadesIn)\n  return <div {...card} />\n}',
    },
    notes: ["#349's Q5"],
  },
  {
    code: "WARDIC_REF_NOT_CALLED",
    group: "Refs and spread",
    summary: "A ward was spread on a component that never called its `ref`, so no element is its Subject.",
    why: "A ward finds its Subject through the `ref` in its spread. A component that takes the spread but doesn't pass `ref` on to the element it renders leaves the ward with nothing to move: nothing it says moves anything.",
    repair: "In the component, pass `props.ref` to the element it renders (`<div ref={props.ref}>`), or spread its props on that element whole. Or spread the ward on an element of your own.",
    example: {
      before: "function Card(props) {\n  return <div class=\"card\">{props.children}</div>\n}\n<Card {...card} />",
      after: "function Card(props: { ref?: (el: HTMLElement) => void; children?: unknown }) {\n  return <div class=\"card\" ref={props.ref}>{props.children as never}</div>\n}",
    },
  },
  {
    code: "WARDIC_SUBJECT_NOT_ONE_ELEMENT",
    group: "Refs and spread",
    summary: "A rune's `subject` didn't resolve to one element.",
    why: "A ward moves one Subject. A `subject` that resolves to nothing, to text, or to several elements leaves it nothing it can drive.",
    repair: "Give `subject` the one element the ward should move, or an accessor of it, or leave `subject` out and spread the ward on that element.",
  },
  {
    code: "WARDIC_STAGE_SUBJECT_ON_THE_PAGE",
    group: "Refs and spread",
    summary: "A page hook or the page's `animate` was given a Stage's Subject or ward: an object with an `is…` flag, as three.js's are, or a ward its Stage made.",
    why: "The page's hooks and `animate` move elements on the page. A Stage's Subject is its app's own object, drawn by its Stage, and its ward is the Stage's: the page has nothing of either to move, so it would move nothing. Development tells a Stage's Subject by an own `is…` key set `true` (`isObject3D`, `isMaterial`).",
    repair: "Use the Stage's own member: `stage.createWard(mesh, …)` for its ward, `stage.animate(ward, target)` for a run, and `stage.createPresence` and `stage.createGrip`, which the Stage's features bring.",
    example: {
      before: 'import { createWard } from "@wardic/solid/hooks"\n\nconst crate = createWard(mesh, lift)',
      after: 'import { createStage } from "@wardic/three/solid"\n\nconst stage = createStage({ renderer, scene, camera })\nconst crate = stage.createWard(mesh, lift)',
    },
    notes: ["The Stage round's Q21"],
  },
  {
    code: "WARDIC_PRESENCE_WARD_HAS_SHOW",
    group: "Presence",
    summary: "`createPresence(ward, value)` was given a ward that has a `show` of its own, or is a list's row.",
    why: "A presence decides when its ward is on the page and when it leaves. A ward with its own `show`, or a row that its list shows, already has something deciding that, and the two would fight.",
    repair: "Make a ward for the presence alone, with no `show`, and let the presence show it. A list's rows leave by their list: use `createWards` for a list.",
  },
  {
    code: "WARDIC_PRESENCE_WARD_TAKEN",
    group: "Presence",
    summary: "A ward given to `createPresence` already has a presence.",
    why: "A presence drives its ward's coming and going. Two presences on one ward would each try to show and remove it.",
    repair: "Make a ward for each presence.",
    example: {
      before: 'import { createPresence, createWard } from "@wardic/solid/hooks"\n\nconst panel = createWard(fadesIn)\nconst a = createPresence(panel, open)\nconst b = createPresence(panel, other)',
      after: 'import { createPresence, createWard } from "@wardic/solid/hooks"\n\nconst a = createPresence(createWard(fadesIn), open)\nconst b = createPresence(createWard(fadesIn), other)',
    },
  },
  {
    code: "WARDIC_PRESENCE_SCOPE_REUSED",
    group: "Presence",
    summary: "A presence scope's `within` was used round a second boundary while the first is still on the page.",
    why: "A presence scope is one boundary: its `exiting()`, `next` and `when` tell of what leaves inside it. Used round two at once, it tells of both as one, so a wait on one ends when the other's exit does.",
    repair: "Make a scope for each boundary, with `createPresenceScope` where each is drawn.",
  },
  {
    code: "WARDIC_EXIT_FORM_MIXED",
    group: "Presence",
    summary: "A ward a hook shows has an `exit` and an `animate` in different forms, a variant name and a values map, so its exit can't be laid over its `animate` as it leaves.",
    why: "A ward a hook shows (its `show`, a `createWards` row, a `createPresence`'s) leaves by its exit laid over the target it was shown at, so a key the exit doesn't name keeps that target. Names lay over names, and a values map over a values map, but a name and a values map can't be laid over each other without resolving the name. Such a ward leaves by its exit alone: a key the exit doesn't name falls back to its `initial`, and its followers, which follow names, are handed none.",
    repair: "Write the exit in its `animate`'s form: a variant name under a name (`exit: \"gone\"`, with `gone: { opacity: 0 }` among its variants), or a values map under a values map.",
    example: {
      before:
        'import { createRune, createWards } from "@wardic/solid/hooks"\n\nconst comesIn = createRune({\n  variants: { away: { opacity: 0, x: -12 }, here: { opacity: 1, x: 0 } },\n  initial: "away",\n  animate: "here",\n  exit: { opacity: 0 },\n})\n\nconst rows = createWards(items, comesIn)',
      after:
        'import { createRune, createWards } from "@wardic/solid/hooks"\n\nconst comesIn = createRune({\n  variants: { away: { opacity: 0, x: -12 }, here: { opacity: 1, x: 0 }, gone: { opacity: 0 } },\n  initial: "away",\n  animate: "here",\n  exit: "gone",\n})\n\nconst rows = createWards(items, comesIn)',
    },
  },
  {
    code: "WARDIC_EXIT_WHEN_UNDER_PRESENCE",
    group: "Presence",
    summary: "`when` of an exit was asked of a ward made under a `<Presence>`, so an effect over it never runs.",
    why: "What a `<Presence>` takes away, a router's page or a slot, is ended by its owner first: Solid ends the component as its exit starts, and the boundary learns it left after. An effect made in that component, over its ward's `when(\"exitStart\")`, is ended with it, before the leave is told. The ward still hears its leave: a promise from `next`, or an `each` loop, isn't owned by the component.",
    repair: "Listen with `next(\"exitStart\")` or `each(\"exitStart\")`, made in the component, and take `hold()` there for work that ends later. Give `next` a rejection handler: it rejects with an `AbortError` when the ward goes without leaving, its boundary unmounted with it. A ward your own state shows (its `show`, a `createWards` row, a `createPresence`'s) keeps its component while it leaves, so an effect over its `when` runs.",
    example: {
      before:
        'import { createEffect } from "solid-js"\nimport { createWard } from "@wardic/solid/hooks"\n\nexport const Lesson = () => {\n  const page = createWard({ exit: { opacity: 0 } })\n  createEffect(page.when("exitStart"), () => {\n    const release = page.hold()\n    void saveDraft().finally(release)\n  })\n  return <article {...page} />\n}',
      after:
        'import { createWard } from "@wardic/solid/hooks"\n\nexport const Lesson = () => {\n  const page = createWard({ exit: { opacity: 0 } })\n  page.next("exitStart").then(\n    () => {\n      const release = page.hold()\n      void saveDraft().finally(release)\n    },\n    // It went without leaving: nothing to hold.\n    () => {},\n  )\n  return <article {...page} />\n}',
    },
  },
  {
    code: "WARDIC_FOLLOW_LEADER_UNNAMED",
    group: "Follow, variants and config",
    summary: "A ward follows a leader that names no states.",
    why: "A follower takes its leader's variant names for the values it doesn't set. A leader whose `animate` and `initial` are values, not names, has no names to give, so the follower's own `variants` never play.",
    repair: "Give the leader `variants` and name its states in `animate` (`animate: \"open\"`), or give the follower values of its own instead of following.",
    example: {
      before: 'import { createWard } from "@wardic/solid/hooks"\n\nconst panel = createWard({ animate: { opacity: 1 } })\nconst chevron = createWard({ follow: panel, variants: { open: { rotate: 180 } } })',
      after: 'import { createWard } from "@wardic/solid/hooks"\n\nconst panel = createWard({ variants: { open: { opacity: 1 } }, animate: "open" })\nconst chevron = createWard({ follow: panel, variants: { open: { rotate: 180 } } })',
    },
    notes: ["The follow grill's Q2, Q6"],
  },
  {
    code: "WARDIC_GRIP_OUTSIDE_ROW",
    group: "Grips and reorder",
    summary: "A grip was rendered outside its row's Subject.",
    why: "A press on a grip reaches its row's drag through the row's Subject. A grip outside it can't start the drag, and while it's on the page the row drags from its grips alone, so the row can't be dragged at all.",
    repair: "Render the grip inside its row's Subject, as one of its children.",
  },
  {
    code: "WARDIC_DRAG_NOT_GIVEN",
    group: "Grips and reorder",
    summary: "A rune listens to `ward.drag`, but nothing gives the ward a `drag`.",
    why: "`ward.drag`'s samples, keys and measured box are a dragging ward's. With no `drag` key, the ward never drags, so the behaviour listening to it never hears a sample.",
    repair: "Give the ward `drag` (`createRune({ drag: \"x\" })`), or have the behaviour return `drag` in the rune it makes.",
    notes: ["The behaviour-runes grill's Q19"],
  },
  {
    code: "WARDIC_COMPLETE_UNDER_STRICT",
    group: "Features",
    summary: "A Complete element (`wardic.*`, `wardic.create`, `ward()`) was rendered where `strict` is on.",
    why: "A Complete element brings every Feature's code with it, whatever it uses. `strict` says the page ships only the Features its elements ask for, so a Complete element under it would undo that.",
    repair: "Use the hooks (`createWard`), which bring only the Features a ward's config uses, or a Slim element (`w.*`, `w.create`, `w.ward()`). Or leave `strict` off.",
    notes: ["#511, ADR-0067 decision 7"],
  },
  {
    code: "WARDIC_FEATURE_MISSING",
    group: "Features",
    summary: "Something needs a Feature it wasn't given: an element's layout prop, gesture or wide-gamut colour, or a Stage's member.",
    why: "A Slim element (`w.*`, `w.create`) or a `makeWard` instance brings only the Features it's given, so the page ships only their code. A key that needs one it wasn't given does nothing: the layout doesn't animate, the gesture isn't heard, the colour isn't read as one. A Stage, likewise, has only the members its features bring, so one it wasn't given isn't there to call.",
    repair: "Import the Feature the message names and give it to the provider (`<WardicProvider features={[layout]}>`), to `makeWard({ features })`, or, for a Stage's member, to `createStage({ features })`.",
    notes: ["#511, ADR-0067 decision 7", "The Stage round's Q19"],
  },
  {
    code: "WARDIC_HOOK_WARD_IN_WARDREF",
    group: "Refs and spread",
    summary: "A ward `createWard` made was given to a component's `wardRef`.",
    why: "`wardRef` drives a ward made with `ward(config)`, or calls a function with the component's own ward. A hooks ward finds its Subject by its spread, so given to `wardRef` it never would, and nothing it says would move.",
    repair: "Spread the ward on the element (`{...ward}`), or on a component that forwards its `ref`.",
  },
  {
    code: "WARDIC_REF_NOT_FORWARDED",
    group: "Refs and spread",
    summary: "A component wrapped by `w.create` or `wardic.create` didn't forward its `ref`.",
    why: "The wrapper reaches the element it animates through the component's `ref`. A component that doesn't pass `ref` on to the element it renders gives it nothing to animate.",
    repair: "Pass `props.ref` to the element the component renders, or spread its props on that element whole.",
  },
  {
    code: "WARDIC_WARDREF_CONFLICT",
    group: "Refs and spread",
    summary: "A ward given to `wardRef` and its element disagree: a key set on both, variants on the ward with its keys on the element, or the ward made outside the element's variant parent.",
    why: "A ward given to `wardRef` and the element it's on make one config. A key set in both places, or a ward's variants split from the keys that read them, leaves it unclear which wins.",
    repair: "Set each key in one place: in `ward({ … })`, or on the element. A ward with variants takes its variant keys too. A ward made outside its element's variant parent names it with `ward(config, { parent })`, or stands alone with `inherit: false`.",
    notes: ["#349, #398"],
  },
  {
    code: "WARDIC_WARD_MADE_IN_SPREAD",
    group: "Refs and spread",
    summary: "`ward(config)` was called inside a spread, so a new ward was made each time the element's props ran.",
    why: "Solid 2 runs a spread's expression again on every run of the element's props. A ward made there is a new ward each time, and the one before it is lost mid-animation.",
    repair: "Make the ward once, in the component's body, and spread that: `const card = ward(config)`, then `<div {...card} />`.",
  },
  {
    code: "WARDIC_RUNE_READ_TOO_EARLY",
    group: "Refs and spread",
    summary: "A function rune used a member of its ward in the rune's body, before the ward was made.",
    why: "A ward is made from all its runes, so it doesn't exist while one of them is still running. A member of it read there has nothing to read yet.",
    repair: "Use the member where the ward is rendered, or in an effect or a callback the rune sets up, which run once the ward is made.",
  },
  {
    code: "WARDIC_PARENT_WITHOUT_VARIANTS",
    group: "Follow, variants and config",
    summary: "`ward(config, { parent })` named a parent that carries no variants.",
    why: "A child joins its parent's variants through the parent's variant node. A parent with no `variants` or `inherit` in its config only listens: its element's props hold its variants, so there's nothing for the child to join by `{ parent }`.",
    repair: "Render the child inside that ward's element, where it joins through the tree, or put the variants in the parent's `ward({ … })`.",
    notes: ["#398"],
  },
  {
    code: "WARDIC_CONFIG_AS_ACCESSOR",
    group: "Follow, variants and config",
    summary: "A whole config was given as one accessor (`ward(() => ({ … }))`).",
    why: "A config is read key by key, so each key follows its own source. One accessor for all of it would make every key rerun whenever any of them changed.",
    repair: "Give the config as an object and make the keys that change reactive one at a time: `ward({ animate: () => ({ x: x() }) })`, a getter, a store or a component's props.",
    notes: ["#259"],
  },
  {
    code: "WARDIC_KEY_LOADING_AT_SETUP",
    group: "Follow, variants and config",
    summary: "A key was still loading when its ward was made.",
    why: "A ward reads some keys once, as it's made: where it starts, and what it's set up with. A key whose async source hasn't resolved has nothing to read then.",
    repair: "Give the key a value to start from, such as an `initial`, or make the ward once its data is in, inside the `<Loading>` that waits for it.",
    notes: ["#257 item 1"],
  },
  {
    code: "WARDIC_ACCESSOR_RETURNED_PROMISE",
    group: "Follow, variants and config",
    summary: "A key's accessor returned a promise.",
    why: "An accessor is called at every read of its key, so one that fetches would fetch at each read. A ward can't animate to a promise either.",
    repair: "Give the key an async memo, `key: createMemo(() => …)`, which fetches once and holds the value it resolves to.",
  },
  {
    code: "WARDIC_RUNE_WITH_INVALID",
    group: "Follow, variants and config",
    summary: "`createRuneWith(rune, api)` was given something it can't carry: a rune that already carries an API, a bare function, or an API member named like one of the rune's keys.",
    why: "`createRuneWith` joins one rune and one API into a value that's both. A second API would hide the first, a bare function isn't a rune a ward can read, and an API member named like a rune key would hide that key from the ward.",
    repair: "Give it the rune as written, with one API that has every member. Write a behaviour as `createRune((ward) => …)`. Give an API member that clashes another name.",
  },
  {
    code: "WARDIC_REORDER_REF_NOT_FUNCTION",
    group: "Grips and reorder",
    summary: "`<Reorder.Group>`'s `groupRef` or `<Reorder.Item>`'s `wardRef` was given a group or ward made beforehand.",
    why: "These take a function the component calls with the group or ward it makes. A group or ward made beforehand isn't one the component can drive.",
    repair: "Give the config as the component's props, and a function to `groupRef` or `wardRef` to be handed what it makes: `wardRef={(row) => …}`.",
  },
  {
    code: "WARDIC_REORDER_ITEM_OUTSIDE_GROUP",
    group: "Grips and reorder",
    summary: "A `<Reorder.Item>` was rendered outside a `<Reorder.Group>`, or a `<Reorder.Grip>` outside a `<Reorder.Item>`.",
    why: "An item finds its list through its group, and a grip its row through its item. Outside them there's no list to reorder in, or no row to drag.",
    repair: "Render each item among its group's children, and each grip among its item's.",
  },
  {
    code: "WARDIC_WARD_WITHOUT_OWNER",
    group: "Refs and spread",
    summary: "`createWard` was called with no owner: outside a component or a root, at a module's top or in an event handler.",
    why: "A ward lives as long as the component it's made in, and ends with it. Made with no owner, nothing would end it, and it couldn't find the provider or the page around it.",
    repair: "Make the ward in the component that draws its Subject, and spread it there. A hook that holds state gives runes, which the component makes its ward of.",
    example: {
      before: 'import { createWard } from "@wardic/solid/hooks"\n\nconst card = createWard({ animate: { opacity: 1 } })\n\nexport const Card = () => <div {...card} />',
      after: 'import { createWard } from "@wardic/solid/hooks"\n\nexport const Card = () => {\n  const card = createWard({ animate: { opacity: 1 } })\n  return <div {...card} />\n}',
    },
  },
  {
    code: "WARDIC_STYLE_BESIDE_SPREAD",
    group: "Refs and spread",
    summary: "A ward was handed an element that never read its `style`: a `style` beside its spread replaced it, a component didn't pass `props.style` on, or the ward was called with the element and not spread.",
    why: "A ward's spread gives its Subject a `style` too: its initial values, and the styles it keeps. A `style` written after the spread replaces it, as any later prop does, so those never reach the Subject. A ward called with an element (`ward(el)`), as 2.x's could be, hands it the element with no spread at all; the check can't tell that from a replaced style.",
    repair: "Give the style through the ward, `{...ward.with({ style })}`, or as its own `style`. A component the ward is spread on passes `props.style` to the element it renders with `props.ref`. An element the app doesn't render, the page's root or a portal's host, is given with a rune's `subject`: `createWard({ subject: () => document.documentElement })`.",
    example: {
      before: 'import { createWard } from "@wardic/solid/hooks"\n\nexport const Card = () => {\n  const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })\n  return <div {...card} style={{ width: "40px" }} />\n}',
      after: 'import { createWard } from "@wardic/solid/hooks"\n\nexport const Card = () => {\n  const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })\n  return <div {...card.with({ style: { width: "40px" } })} />\n}',
    },
  },
  {
    code: "WARDIC_RUN_WITHOUT_SUBJECT",
    group: "Animating from code",
    summary: "A run from code (`animate(ward, …)`, a sequence's `[ward, …]`) was given a ward with no Subject: not rendered yet, hidden by its `show`, or gone.",
    why: "A ward stands for its Subject as a run starts. With none on the page there's nothing to animate, so the run starts nothing and its controls resolve at once. A run is a moment, and doesn't wait for its Subject to arrive: a ward its `show` hides may never show.",
    repair: "Start the run once the ward's Subject is on the page: from an event on it, in `onSettled` for one its component renders, or from an effect over what shows it. A run started in a component's body comes before its Subject is rendered.",
    example: {
      before:
        'import { createAnimate } from "@wardic/solid"\nimport { createWard } from "@wardic/solid/hooks"\n\nfunction Card() {\n  const card = createWard()\n  const [, animate] = createAnimate()\n  animate(card, { x: [0, 8, -8, 0] })\n  return <div {...card}>Saved</div>\n}',
      after:
        'import { createAnimate } from "@wardic/solid"\nimport { createWard } from "@wardic/solid/hooks"\nimport { onSettled } from "solid-js"\n\nfunction Card() {\n  const card = createWard()\n  const [, animate] = createAnimate()\n  onSettled(() => {\n    animate(card, { x: [0, 8, -8, 0] })\n  })\n  return <div {...card}>Saved</div>\n}',
    },
  },
  {
    code: "WARDIC_NO_PROVIDER",
    group: "Runtime and page",
    summary: "Something that reads Wardic's runtime (`useWardicRuntime`, `useAnimateLayout`, …) was called with no `<WardicProvider>` above it and no page set up.",
    why: "It reads what a provider makes, or the page the hooks set up: its Effect runtime, its Features, its layout system. The hooks set the page up as they're imported, so an app that never imports them, on the 2.x components alone, has neither until it renders a provider.",
    repair: "Set the page up with no provider: importing `@wardic/solid/hooks` does, with `DomLive`, and `setupWard({ env })` from it gives it your own. Or render the component inside a `<WardicProvider env={DomLive}>`; `createWardicScope({ env }).within(…)` gives part of the page its own.",
  },
  {
    code: "WARDIC_ENV_ASYNC",
    group: "Runtime and page",
    summary: "The `env` given to a `<WardicProvider>` waits as it builds.",
    why: "A provider builds its `env` at once, as its first element renders. A Layer that waits as it builds, such as `DevTools.layer()` waiting for its connection, can't be built there.",
    repair: "Build the Layer that waits before the app renders, and give its services in the `env`: `Layer.succeedContext(await Effect.runPromise(Layer.buildWithScope(layer, scope)))`.",
    notes: ["#746"],
  },
  {
    code: "WARDIC_TRACER_WITHOUT_SPANS",
    group: "Runtime and page",
    summary: "The `env` installs a tracer, but gives no `WardicSpans`, so Wardic opens no spans.",
    why: "Wardic's spans are the app's to give: `WardicSpans` opens them under the tracer installed. Without it, the tracer sees none of Wardic's animations.",
    repair: "Merge `WardicSpans` beside the Environment, `Layer.mergeAll(DomLive, WardicSpans, …)`, or leave the tracer out if Wardic's spans aren't wanted.",
    notes: ["#746, ADR-0067 decision 8"],
  },
]
