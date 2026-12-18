---
"@wardic/solid": patch
---

A `show` view, a `createPresence` value or a `createWards` row that starts to leave before the `layout` Feature has loaded now leaves by its own exit, and its `layoutId` twins' cards stay where they are when the Feature lands (#1145). The hooks bring `layout` on first use, so a page's first open closed on a slow network or a slow device had the twins inside it join the layout as it landed: the card flew out toward the leaving view and back. The twins' wards now end as the leave starts, with or without the layout, as an element's does under a `<Presence>`.
