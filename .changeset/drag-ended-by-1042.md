---
"@wardic/core": minor
"@wardic/dom": patch
"@wardic/solid": minor
"@wardic/three": patch
---

A drag's end says how it ended, and a drag the page takes away no longer flings (#1042). When the browser takes the pointer (a `pointercancel`: the page scrolling under a touch), the drag ends where it is with no velocity, where it used to fling on as if let go, and a Reorder item taken away goes to its slot unthrown, keeping the order it reached.

Core's `Drag.Sample` has `endedBy` on every `"end"`, a `Drag.EndedBy`: `"release"` (let go, or drag controls' `stop()`), `"cancel"` (the platform took the pointer), `"lost"` (a stale gesture, its release never seen) or `"controls"` (drag controls' `cancel()`). `cancelled` is deprecated: `endedBy === "controls"` says the same. On Solid 2, the `dragEnd` and `panEnd` events carry `WardDragEndInfo`, and on Solid 1 `onDragEnd` and `onPanEnd` carry `WardicDragEndInfo`: the drag's info with `endedBy` beside it.

```tsx
// Before: a drag the page took away ended as a release, and flung on.
createEffect(card.when("dragEnd"), (info) => save(info.offset))

// After: it stops where it was taken, and says so.
createEffect(card.when("dragEnd"), (info) => {
  if (info.endedBy === "release") save(info.offset)
})
```
