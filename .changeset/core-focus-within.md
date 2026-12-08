---
"@wardic/core": minor
---

Focus within. `Recognizer.focus` takes `within: true`, which counts a focus on the target or on anything inside it. A move between two elements inside it stays focused: the feed's blur says so (`FocusLikeEvent.staysWithin`), and the focus after it decides. A new gesture layer, `whileFocusWithin` (`VariantTree.GestureLayer`'s `focusedWithin`), sits just under `whileFocus`, which wins a key both set. Variant children take its label as they take `whileFocus`'s. Motion has no focus within: it's Wardic's own.
