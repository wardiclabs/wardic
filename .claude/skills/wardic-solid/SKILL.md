---
name: wardic-solid
description: Write motion with Wardic's hooks on Solid 2 (`@wardic/solid/hooks`). Use when writing, reviewing or porting animation in a Solid 2 app (a ward, a rune, a list's rows, something leaving, a drag or a reorder, a layout animation), or moving code over from Motion (`motion.div`, `AnimatePresence`).
---

<!-- Copied from @wardic/solid@3.0.0-next.8 by scripts/sync-agent-skills.ts: run `bun run skills` after editing packages/solid/skills or `bun run diagnostics`, and don't edit this copy. -->

# Motion with Wardic's hooks on Solid 2

Wardic's hooks are `@wardic/solid/hooks`, in `@wardic/solid@next`, a prerelease. Solid 2 is not Solid 1 and not React: read the `solid-2.0` skill (`node_modules/solid-js/skills/solid-2.0/SKILL.md`) before writing Solid code.

## The words

- **Subject:** what a ward moves. On the page, an element.
- **Ward:** one Subject's motion, `createWard(...runes)`, spread on its Subject.
- **Rune:** one job a ward is made of. A config (`{ whileHover: { y: -4 } }`), or `createRune(config)` kept in a constant.
- **Function rune:** `createRune((ward) => config)`, a rune that reads or listens to the ward it's given to. A **behaviour** is a function rune that drives its ward's drag, as a reorder's `list.item(value)` does.
- **Grip:** what a row is dragged by, `createGrip(row)`, a rune of the grip's own ward.
- **Scope:** a value with `within(build)`, which puts everything built inside it in the scope: `createConfigScope`, `createLayoutGroup`, `createWardicScope`, `createPresenceScope`.

## The rule

Ward and rune are the language. Solve a motion problem with a ward or a rune; what's shared or reused is a rune, never a ward. How runes are written, joined and named: [runes.md](runes.md).

## Solid's ward rules

Each rule's tier says what catches it: **type** (the compiler), **code** (a `[WARDIC_…]` diagnostic in development), **review** (no tool does: you hold it).

1. **A ward is made where its Subject is drawn:** in a component's body, or a row's callback, beside the markup it's spread on. Review; a ward made with no owner at all is code, `WARDIC_WARD_WITHOUT_OWNER`.
2. **An app's hooks hold state and give runes:** accessors, actions, runes that close over the state, rune factories (`card(index)`), `createRuneWith` values. The ward stays in the component. A ward on a Subject the app doesn't render (the page's root, a portal's host, given by `subject`) is made in the hook that holds what it hears; the hook gives that, as state or the ward's `when` memos, not the ward. Review.
3. **A ward is one-job runes, each named for what it does:** `fadesIn`, `lifts`, `springy`. An inline config is fine for a one-job ward used once. Review.
4. **A rune is made once, for what it describes:** in a module when it depends on nothing, once in a hook when it depends on the hook's state, by a function for each Subject when it depends on which Subject. Never in JSX or in a spread. Review.
5. **A follower is written out beside its leader:** `createWard({ follow: panel }, turns)`. Review.
6. **A ward is spread on its one Subject,** `<li {...row} />`. A style goes through the ward, `{...row.with({ style })}` or its own `style`, and a component a ward is spread on passes `props.ref` and `props.style` to its element. Code: `WARDIC_WARD_ON_TWO_SUBJECTS`, `WARDIC_STYLE_BESIDE_SPREAD`, `WARDIC_REF_NOT_CALLED`.
7. **A ward's keys are checked where they're written:** a misspelt or foreign key is an error at the call. A style value goes by its CSS name, `"box-shadow"` and `"background-color"` as Solid's `style` takes them, not Motion's camelCase `boxShadow`, which is "isn't a value a ward on the page animates". Type.
8. **A rune listens in its `ref`,** and a ward's reads are read where they're followed: in JSX, a memo or an effect. Type for a handler in a rune's `props`; code for a read too early, `WARDIC_RUNE_READ_TOO_EARLY`.
9. **Nothing is set up:** importing the hooks gives the page the DOM's Environment, and each ward brings the Features its own config uses. A provider is for a test or a second Environment; the whole page's settings are `setupWard` or `makeWard`. Review.

## Writing a ward

1. **Name the Subjects:** what moves, and where each is drawn: a component, a list's row, an element another component renders (a rune's `subject`).
2. **Write the runes:** one job each, named for it, made where rule 4 says. Give each key in one rune: a key several runes give is merged at every retarget.
3. **Hold state in a hook, if there's any:** `createX()` returns the state and the runes that read it.
4. **Make each ward where its Subject is drawn,** from the runes: `createWard`; `createWards` for a list; `createPresence(ward, value)` for one value at a time; `<Presence>` round what someone else removes. Followers beside their leaders. A ward that only listens to a Subject nothing renders, given by `subject`, in the hook that holds what it hears.
5. **Spread each ward on its Subject.**
6. **Check.** The ward is done when:
   - the app typechecks;
   - a development run of the change, or its tests, reports no `[WARDIC_…]` code;
   - every `createWard`, `createWards` and `createPresence` call is in a component's body or a row's callback, or, for a `subject` ward that only listens, in the hook that holds what it hears;
   - no hook of the app's returns a ward.

## Where to look

- **A `[WARDIC_…]` code** in a warning, an error or a test: the `wardic-diagnostics` skill, one section per code (`node_modules/@wardic/solid/skills/wardic-diagnostics/SKILL.md`).
- **Writing or naming a rune,** joining runes, a function rune, a rune's `ref` or `props`, a key reading a value still loading: [runes.md](runes.md).
- **A three.js scene** (a ward on a mesh, `createStage`, `stage.attach`): the `wardic-solid-three` skill (`node_modules/@wardic/solid/skills/wardic-solid-three/SKILL.md`).
- **Porting from Motion:** [from-motion.md](from-motion.md).
- **Porting Wardic 2.x's own** (`w.*`, `wardic.*`, `ward(config)`, `<AnimatePresence>`): the `wardic-migrate` skill (`node_modules/@wardic/solid/skills/wardic-migrate/SKILL.md`).
- **A list's rows, something leaving,** one value at a time, a router's pages: [lists-and-presence.md](lists-and-presence.md).
- **Drag to reorder,** a grip, a behaviour of your own: [reorder-and-grips.md](reorder-and-grips.md).
- **Settings,** a default transition, reduced motion, `layoutId` groups, Features at once, a page of its own: [scopes-and-settings.md](scopes-and-settings.md).
- **Gestures as state, a ward's events,** its exits, when it's ready: [events.md](events.md).
- **The API in full:** https://next.wardic.dev/reference/solid/hooks/create-ward and the pages beside it.
