---
"@wardic/core": minor
"@wardic/dom": minor
"@wardic/three": minor
---

What `@wardic/solid`'s hooks build on (solid-next, a prerelease to try), each an addition:

- A Reorder group's `key`, so a value made again is found as the same item.
- A drag's `listen` as a function of the press, so a drag can start from some presses alone (a grip).
- A Subject that says it's a Variant child (`variantChild`), and a presence watch told `hold` as its child leaves and `ended` once it has gone.
- `strictMessage`'s `under`, where a binding says where its `strict` was given.
- `@wardic/three` takes `@wardic/solid` 3's prereleases as its peer, beside 2.2 and later.
