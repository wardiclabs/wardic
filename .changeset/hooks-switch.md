---
"@wardic/core": patch
"@wardic/solid": patch
---

Solid's hooks move onto core's ward and `DomWard` (#1124's PR 4, ADR-0078), step by step, with nothing they do changing.

- **`@wardic/solid`:** a `createWard` with a `show` of its own, made of written runes of its look, its gestures, its `ref`s, the ward it follows, how it pops, its `props`, its Subject and tag and its own settings, runs on core's ward: its spread, its reads, its events and its exits as before. Every other ward runs as it did until its step moves it.
- **`@wardic/core`:** a ward's `show` state and its motion are told apart from its config's changes, so a binding's watch of either never runs again on its own write. A ward with a `show` of its own gives a presence above it no exit of its own: it leaves by its `show` alone. Its `animate`, read off show, is heard as its `show` turns, so its followers take the name it leaves by.
