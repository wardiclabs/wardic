---
"@wardic/solid": patch
---

Deprecated on Solid 2's main entry, going at 3.0, each naming what takes its place in `@wardic/solid/hooks`: `ward(config)`, `w.*` and `wardic.*` (`createWard`), with the types and helpers that serve them alone (`useVariantContext`, `WardicVariantContext`, `isWardicComponent`, `unwrapWardicComponent`, `isValidWardicProp`, `WardicMotionProps`); the main entry's `createPresence()` (`createPresenceRef()`); `reorderGroup`, `reorderItem`, `<Reorder.Group>`, `<Reorder.Item>` and `<Reorder.Grip>` (`createReorder`, `list.item(value)`, `createGrip(row)`); `createDragControls` (`createGrip`); and `createHover`, `createPress`, `createFocus` and `createDrag` (a ward's `hovering()`, `pressing()`, `focusing()` and `dragging()`). They work as before until then; an editor strikes them through. `<Reorder.BatchGroup>` and `<Reorder.BatchItem>` are unchanged.
