---
"@wardic/solid": patch
---

`@wardic/solid/three`'s drag and grips.

- **A ward given `drag` drags on a Stage given `stageDrag`:** `createStage({ …, features: [stageDrag] })`, which the entry exports. A scene that drags nothing carries none of drag's code. On a Stage given none, attaching a ward that drags is an error in development, naming the feature.
- **`createGrip(row)`** is an import: a rune for the grip's own ward. A press on its Subject starts `row`'s drag, and while it's on show `row` drags from its grips alone.
