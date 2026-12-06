---
"@wardic/solid": patch
---

The Stage round's review (solid-next, a prerelease to try). Development's message for the page's `createPresence` handed a Stage's ward now names the Stage's own call as it is, `stage.createPresence(value, ...runes)`, where it said `stage.createPresence(ward, value)`. A Stage ward's `exiting()` reads its `mounted()` only once it's hidden, so a shown ward's `exiting` no longer tracks it. A sequence's step on a Stage is typed `StageSubjectSegment`, where it was `StageElementSegment`.
