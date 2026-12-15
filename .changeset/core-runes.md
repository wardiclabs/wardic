---
"@wardic/core": patch
"@wardic/dom": patch
"@wardic/solid": patch
---

Runes are core's (#1124, ADR-0078): `@wardic/core/unstable/Rune`, re-exported as `Rune` from `@wardic/solid/hooks`. A rune is a value whose keys are its own fields and which pipes (`fadesIn.pipe(Rune.join(lifts))`), and `createRune(config)` gives one. Runes join as a monoid, a joined rune keeping its parts, so a ward reads `Rune.join(a, b)` as `a, b` given apart, a function rune among them too: `Rune.join`, `Rune.joinAll`, `Rune.empty` and `Rune.Reducer`, with `Rune.transition`, `Rune.named` and `Rune.withApi` (`createRuneWith` in core, whose refusals, `WARDIC_RUNE_WITH_INVALID`, now hold in every build). How each key joins is core's for its words and the DOM's for the page's, in `@wardic/dom/unstable/DomWords`. On the hooks the rune type is now `AnyRune`, where it was `Rune`.
