---
"@wardic/dom": patch
---

A focus from a click that a key then makes visible, as the browser's `:focus-visible` shows it once a key is pressed, now turns on `whileFocus` (#1126). Wardic read whether a focus shows once, as it came, so an element clicked and then given a key kept its focus look off until focus left and came back. While a focus that doesn't show is on an element or inside it, its focus feed now hears the keys, and tells the focus again, shown, at the first key that shows it.
