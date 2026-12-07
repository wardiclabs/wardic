---
"@wardic/dom": minor
"@wardic/solid": minor
"@wardic/foldkit": minor
---

`inert` on a presence: each child that leaves is inert while its exit runs. It takes no clicks, which pass to what's beneath it, takes no focus, and isn't read out, so a dismissed dialog's buttons can't be pressed again on its way out. Opt-in. Motion's `AnimatePresence` sets nothing, so this one is Wardic's own.

- **Solid 2:**
  - `<Presence inert>`, and `createPresenceScope({ inert })`, which a `<Presence scope>` follows.
  - `createWards({ each, key, inert: true })` for its rows, and `createPresence(ward, { value, inert: true })` for its values. These are given back as they were if an item returns mid-exit, so an `inert` of the app's own stays.
- **Solid 1:** `<AnimatePresence inert>`.
- **Foldkit:** `w.Presence({ inert: true })`.
- **dom:** the presence controller's `inert` option.

Wardic moves no focus: return it yourself, as a dialog does to the button that opened it.
