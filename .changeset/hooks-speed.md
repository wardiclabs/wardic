---
"@wardic/core": patch
"@wardic/dom": patch
"@wardic/solid": patch
"@wardic/foldkit": patch
---

Solid's hooks on core's ward mount, end and keep no more than they did on `wardWith` (#1124's PR 4, its speed pass), with nothing they do changing.

- **`@wardic/core`:** a spine's drag reads (`Spine.SubjectSpineOptions`' `projected`, `dragAxis` and `drag`) are functions, read where they're used, which each binding gives (`Spine.fixedRead` for one that never changes as its Subject is made), where they were values an Environment laid getters over. A ward lays its Environment's spine options into one record. `Rune.partsOnly(runes)` is runes as one for a ward alone: their parts, with no getter made for each key. A ward watches its asks only where they can change, a slot or a behaviour to fill or a key that asks given with its word not asked yet (an Environment names its own in `EnvironmentShape.wantsKeys`), and its gestures' code in one watch a Subject. A setup is told whether a slot fills later (`SetupAt.fillsLater`). A ward reads its keys by the keys its parts give, read once at its make and at each fill (`Rune.keysGiven`, `Rune.configGives`): a part's keys are its own as it's made, each value read live, as a store's are. A ward makes its fills and its trackable reads at their first, and shares its Environment's callback words with the Environment's other wards. A maker's `enter` (`MakeOptions.enter`) may be a function, called at the ward's first need. `Reactivity.watchScoped` is a new optional member: a watch with no stop and no root of its own, ended as the scope its reactivity is made under ends, which `Reactivity.watchScopedOf` makes of `watch` where a binding gives none. A ward made with a reactivity of its own watches its `show` and its asks with it.
- **`@wardic/dom`:** `DomWard`'s spine options give its drag's reads as functions over the element's drag record. An element whose runes give no layout key, nor may once a slot fills, watches nothing for a layout node, and one with no `layoutDependency` nothing for it.
- **`@wardic/solid`** and **`@wardic/foldkit`:** each element's spine reads its drag through functions, as before. A hooks ward hands core's ward its runes' parts alone. Solid's reactivity gives `watchScoped` as an effect under the ward's owner itself.
