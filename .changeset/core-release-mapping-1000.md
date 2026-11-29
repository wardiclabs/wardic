---
"@wardic/core": patch
---

A drag or pan whose point mapping throws at its release now ends there (#1000). That's `DragOptions`' and `PanOptions`' `mapPoint`, which a binding's `transformPagePoint` gives. Before, the gesture stayed active, holding its claim, until the next press on its target: no hover started meanwhile, and the gesture told no `end`.

- **It ends as a cancelled pointer's does:** at its last point, with its moves' velocity. The throw is reported once, as before.
- **`mapPoint` maps a gesture's own points only:** its press's, its moves' and its release's. A cancel and a move with no button pressed are no longer mapped, so a mapping that throws there can't keep a gesture going.
- **A press whose mapping throws** still starts nothing, and now ends a gesture of its pointer's that a lost release had left open.
