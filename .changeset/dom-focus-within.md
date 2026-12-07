---
"@wardic/dom": minor
---

A focus feed's blur now says whether focus stays on the element or inside it, from its `focusout`'s `relatedTarget`, so core's focus within holds across a move between two elements inside. The page's config takes `whileFocusWithin` (`WardFocusConfig`), wanted through `GestureFeatures.wantsFocusWithin`, on the `focus` Feature.
