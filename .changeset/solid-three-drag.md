---
"@wardic/solid": patch
---

`@wardic/solid/three`'s drag and grips, with no feature to give.

- **A ward given `drag` drags:** drag's code is fetched the first time a ward that drags is attached, so a scene that drags nothing fetches none of it. Its drag starts once the code has arrived, a moment after the attach. `createStage({ features: [stageDrag] })` has it from the first frame.
- **`createGrip(row)`** is an import: a rune for a handle's own ward. A press on its Subject starts `row`'s drag, and while it's on show `row` drags from its grips alone.
