---
"@wardic/solid": major
---

The hooks, at `@wardic/solid/hooks` (solid-next, a prerelease to try): `createWard` makes one element's motion out of runes you spread on it, with nothing set up, each ward fetching the Features its own config uses the first time it asks for them. `createWards` makes a list's, `createPresence` and `<Presence>` its exits, `createReorder` and `createGrip` a reorder, and `createConfigScope`, `createLayoutGroup` and `createWardicScope` scopes. `makeWard` gives a module's wards Features at once, with the page's settings.

Breaking, on Solid 2's main entry: `<AnimatePresence>`, `createWardic`, `<LazyWardic>`, `usePresence`, `useIsPresent`, `usePresenceData`, `PresenceContext` and `usePresenceContext` are gone, with the hooks in their place: `<Presence>` for `<AnimatePresence>`, `makeWard` for `createWardic` and for a lazy load of Features, and a ward's own `exiting()` and `hold()` for the presence hooks. `wardic.*` is deprecated. Solid 1's binding, `@wardic/solid/v1`, is unchanged.
