---
"@wardic/core": patch
---

`@wardic/core/unstable/VariableValues` takes an Environment's `isUnread`: a value it can't read yet, but will once something it loads arrives. A change with such a value at either end runs through its Subject's Key rule, as one with a Variable value does (#1106).
