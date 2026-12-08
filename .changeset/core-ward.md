---
"@wardic/core": patch
"@wardic/object": patch
"@wardic/solid": patch
---

A ward is core's (#1124's 3a, ADR-0078): `@wardic/core/unstable/Ward`, made from a rune before it has a Subject (`Ward.make`, or `Ward.makeUnsafe` with `Ward.endUnsafe`) and attached to one at a time (`Ward.attach`, `Ward.attachUnsafe`), its motion carried to the next unless `fresh`. Its reads are members tracked by the binding's reactivity (`shown`, `exiting`, `mounted`, `animating`, `read`, `atom`); its events are Input feeds (`Ward.on`, `Ward.listen`, `Ward.events`: `settled`, `exitStart`, `exitComplete`, `error`); `show` leaves by its exit laid over where it was shown; `Ward.animate` plays it from code; a binding's own runes fill their places with `Ward.fill`, and `Rune.behaviour` fills its own as it returns. Development's checks are an input, `@wardic/core/unstable/WardDiagnostics` (`WARDIC_SUBJECT_HAS_A_WARD`), never a flag. `@wardic/object/ObjectWard` is its Environment over a runtime's plain objects. `WARDIC_SUBJECT_HAS_A_WARD`'s entry is core's now, a scene's attach and core's ward both telling it, and the Stage's ward reads each key's Own value once through core's `Spine.heldOnce`.
