---
"@wardic/solid": minor
"@wardic/three": minor
---

A Stage has grips (solid-next, a prerelease to try; the Stage round, step 6): `stageDrag` brings `stage.createGrip(row)`, a rune for a handle's own ward, as the page's `createGrip(row)` is. A press on the grip's mesh starts `row`'s drag, and while the grip is on show `row` drags from its grips alone. The grip's mesh is `row`'s or a child of it, so `stage.createWard(handle, stage.createGrip(crate))` drags the crate by its handle. Development says so of a grip whose mesh isn't under its row's (`WARDIC_GRIP_OUTSIDE_ROW`), and of a grip of a ward that doesn't drag (`WARDIC_GRIP_ROW_DOESNT_DRAG`), which its types refuse too. A Stage's ward, list rows and presence carry the page's mark of a ward that drags. `ThreeDrag`'s handlers take a `listen` predicate, which picks the downs that start a drag, and `ThreeDrag` gives `hitOf(down)` and `within(object, ancestor)`.
