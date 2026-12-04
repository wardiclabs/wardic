---
"@wardic/solid": patch
---

The skills' port of `usePresence` says which ward it's for. `ward.hold()` and `when("exitStart")` belong to a ward a hook shows (its own `show`, a `createWards` row, a `createPresence`'s), so `wardic-migrate` ports the `<AnimatePresence>` round the component to one of those first: its work at the leave's start (inert, media paused, focus moved) goes in an effect over `when("exitStart")`, and `hold()` only for work that ends later. Under `<Presence>`, a component's ward ends as its exit starts, so that work goes in a rune's `ref` undo or `onCleanup`, and nothing inside can hold the leave; `wardic-solid`'s `from-motion.md` and `lists-and-presence.md` say the same.
