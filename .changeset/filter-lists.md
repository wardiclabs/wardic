---
"@wardic/dom": patch
---

Two filters now blend as CSS blends them (#1085). A filter that gains a function grows it from its identity (`grayscale(1)` → `grayscale(0) brightness(1.1)` switched at once before), and one that loses a function takes it back to its identity (the brightness dropped at once before). Two spellings of one value blend as one: `brightness(110%)` → `brightness(1.2)`, `hue-rotate(0.5turn)` → `hue-rotate(90deg)`, and a drop-shadow without a blur against one with. Filters whose functions differ, such as `blur(0px)` → `saturate(1.5)`, which blended number by number before, now switch at the first frame with a warning: name the same functions, in the same order, at both ends. The rule is `filterLists` in `@wardic/dom/DomKeyRules`, and in its `all`.
