---
"@wardic/solid": patch
---

`WARDIC_STYLE_BESIDE_SPREAD` names `subject`. A ward called with an element (`ward(el)`), as 2.x's could be, is handed the element with nothing reading its `style`, which the check can't tell from a style beside its spread, so it was reported as a replaced style. Its message and its page now name that case too, and the fix for it: an element the app doesn't render, such as the page's root, is given with a rune's `subject` (`createWard({ subject: () => document.documentElement })`).
