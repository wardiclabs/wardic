# @wardic/solid

Wardic's hooks for [Solid](https://www.solidjs.com) 2: elements that animate, gestures, layout and shared-element animations, presence, scroll and live values, with server rendering that plays before the JavaScript has loaded. Last tested with `solid-js` and `@solidjs/web` 2.0.1. Solid 1's binding is at `@wardic/solid/v1`, deprecated.

> **This is a prerelease, on npm's `next` tag.** It's built from the [`solid-next`](https://github.com/wardiclabs/wardic/tree/solid-next) branch so you can try the hooks, and its API may still change. The stable 2.x, with Motion's components, is on `latest`. Tell us how it goes in [the hooks' discussion](https://github.com/wardiclabs/wardic/discussions/966).

```sh
npm install @wardic/solid@next
```

```tsx
import { createWard } from "@wardic/solid/hooks"

export function Card() {
  // One element's motion, made of runes, spread on the element. Nothing to set up: the ward fetches the
  // Features its config uses (here hover) the first time it asks for them.
  const card = createWard({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, whileHover: { scale: 1.05 } })
  return <div {...card} />
}
```

- **A list:** `createWards(items, ...runes)`, a ward for each row, which leaves by its `exit` when its item goes.
- **What leaves:** `createPresence(ward, value)` for one thing at a time, `<Presence>` round children you don't make wards for.
- **A reorder:** `createReorder`, with `createGrip(row)` for a handle.
- **Scopes:** `createConfigScope`, `createLayoutGroup` and `createWardicScope`, each with `within(fn)`.
- **Features at once:** `makeWard({ features })` in a module of its own, for wards that shouldn't wait for theirs, with the page's settings (`strict`, `reducedMotion`, `transition`).

**From 2.x:** `@wardic/solid` installs alone, `effect` its dependency now, no longer a peer; `<AnimatePresence>` is `<Presence>`; `createWardic` is `makeWard`, which also takes a lazy load of Features in place of `<LazyWardic>`; `usePresence`, `useIsPresent` and `usePresenceData` are a ward's own `exiting()` and `hold()`; `PresenceContext` and `usePresenceContext` are gone. `wardic.*` still works, deprecated. `<WardicProvider>`, `<WardicConfig>`, `<LayoutGroup>`, `<Reorder.Group>`, `<Reorder.Item>` and `w.<tag>` stay, built on the hooks.

`@wardic/solid/v1`, Solid 1's binding, is unchanged in this prerelease. `@wardic/solid/unstable/v2`, Solid 2's entry before 2.0, re-exports the root, deprecated. The Effect-typed packages, `@wardic/core`, `@wardic/dom` and `@wardic/test`, and the bindings' Effect-typed entries, move to a new Effect major only in a Wardic major. An app that uses Effect itself shares `@wardic/solid`'s copy while its own `effect` is in `^4.1.4`; [Start](https://next.wardic.dev/start/solid-2#if-your-app-uses-effect-too) says what to do about two.

- Docs: https://next.wardic.dev (this prerelease), https://wardic.dev (2.x)
- Source: https://github.com/wardiclabs/wardic/tree/solid-next/packages/solid
- Licence: MIT

## For LLMs / AI assistants

This package ships four agent skills, in `node_modules/@wardic/solid/skills/`:

- `wardic-solid/SKILL.md`: how to write motion with the hooks, its words, its rules and the steps of writing a ward.
- `wardic-solid-three/SKILL.md`: the same for a three.js scene, `@wardic/solid/three`: wards made as data, and `stage.attach` where each meets its mesh.
- `wardic-migrate/SKILL.md`: porting Wardic 2.x's components (`w.*`, `wardic.*`, `ward(config)`, `<AnimatePresence>`) and its scenes (`@wardic/three/solid`) to the hooks.
- `wardic-diagnostics/SKILL.md`: the repair for each `[WARDIC_…]` code a development build reports.

Point your agent at them, in its `AGENTS.md` or `CLAUDE.md`: "For Wardic, read `node_modules/@wardic/solid/skills/wardic-solid/SKILL.md`." Or link them into its skills folder:

```sh
npx skills sync
npx skills add https://github.com/wardiclabs/wardic/tree/solid-next/packages/solid/skills/wardic-solid
```

`skills sync` links every installed dependency's skills into `.agents/skills` and `.claude/skills`; `skills add` takes one skill from this repository.
