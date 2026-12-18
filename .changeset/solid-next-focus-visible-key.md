---
"@wardic/dom": patch
---

A focus from a click that a key then makes visible, as the browser's `:focus-visible` shows it once a key is pressed, now turns on `whileFocus`, `whileFocusWithin` and `focusing({ visible: true })` (#1126). Wardic read whether a focus shows once, as it came, so a chip whose checkbox was clicked and then given Space kept its focus look off until focus left and came back. While a focus that doesn't show is on an element or inside it, its focus feed now hears the keys, and tells the focus again, shown, at the first key that shows it. A ward's `focusMove` listeners hear that second move.
