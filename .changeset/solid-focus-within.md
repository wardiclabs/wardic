---
"@wardic/solid": minor
---

`whileFocusWithin`: where a ward animates while the keyboard's focus is on its element or on anything inside it, as `:has(:focus-visible)` matches. A chip's label can light while its checkbox is tabbed to, with no `focusin` listener of the app's own. Tabbing between two controls inside keeps it on, and `whileFocus` wins a key both set. It works on Solid 2's wards and elements and on Solid 1's `wardic.*`, on the `focus` Feature a ward brings as it uses the key.

On Solid 2:
- `ward.focusing(options?)` takes `{ within, visible }`: a focus inside its element too, and only one the browser shows. With no options it reads as before.
- New events `focusStart` and `focusEnd` follow a ward's focus look: within with `whileFocusWithin`, else a visible focus on its element. Each carries `WardFocusInfo { element, within, focused }`.

A Stage's ward refuses `whileFocusWithin`, as it does `whileFocus`.
