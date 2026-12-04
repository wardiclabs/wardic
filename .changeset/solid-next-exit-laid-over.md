---
"@wardic/core": patch
"@wardic/solid": patch
---

A ward a hook shows leaves by its exit laid over its `animate`. A `show` ward, `createPresence`'s ward and a `createWards` row played their exit as a change of `animate`, so a key the exit didn't name went back to its `initial`: an exit naming opacity alone slid the element back to where it entered from as it faded, and under reduced motion jumped there first, and a toast whose exit shrank it slid down as it went. Now a key the exit doesn't name keeps its shown value, as under `<Presence>` and in Motion, on the page and on a Stage, and a follower of a leader that leaves by its `initial` keeps its own the same way. `animate`'s own rule is unchanged: a key a new `animate` leaves out still goes back to its base.

The rule is core's, `VariantTarget.exitOver` in `@wardic/core/unstable` (`pipe(exit, VariantTarget.exitOver(shown))`), for every binding whose ward leaves while it's alive: names over names are one list, a values map over a values map one map. A name and a values map can't be laid over each other: such a ward leaves by its exit alone, as before, and development reports `WARDIC_EXIT_FORM_MIXED`, asking for the exit in its `animate`'s form.
