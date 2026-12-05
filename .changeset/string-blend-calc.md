---
"@wardic/core": patch
"@wardic/dom": patch
---

Two numbers in a string value in different CSS units of one type blend as the browser blends them (#1086), written as a `calc()` the browser resolves: `blur(1em)` → `blur(4px)` passes `blur(calc(0.5em + 2px))` halfway, drawn as `blur(10px)`, where it switched at the first frame. Two units of different types, an angle and a length, still switch at the first frame with a warning, as does any pair of units that differ in core alone, which writes no `calc()`. An Environment writes two units together through the complex tier's new `mixUnits` option.
