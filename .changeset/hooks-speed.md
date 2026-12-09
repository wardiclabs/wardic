---
"@wardic/core": patch
"@wardic/dom": patch
"@wardic/solid": patch
"@wardic/foldkit": patch
---

Solid's hooks on core's ward mount, end and keep no more than they did on `wardWith` (#1124's PR 4, its speed pass), with nothing they do changing.

- **`@wardic/core`:** a spine's drag reads (`Spine.SubjectSpineOptions`' `projected`, `dragAxis` and `drag`) are functions, read where they're used, which each binding gives (`Spine.fixedRead` for one that never changes as its Subject is made), where they were values an Environment laid getters over. A ward lays its Environment's spine options into one record. `Rune.partsOnly(runes)` is runes as one for a ward alone: their parts, with no getter made for each key.
- **`@wardic/dom`:** `DomWard`'s spine options give its drag's reads as functions over the element's drag record.
- **`@wardic/solid`** and **`@wardic/foldkit`:** each element's spine reads its drag through functions, as before. A hooks ward hands core's ward its runes' parts alone.
