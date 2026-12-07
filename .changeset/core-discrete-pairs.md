---
"@wardic/core": patch
---

`@wardic/core/unstable/DiscretePairs`, a binding's teller of a key's Discrete pair: a pair no kind reads both ends of, which switches to its target at the first frame. A leg's planner and a Key rule's `next` tell it, with the key and the registry's `resolve`, so the teller can ask which ends a kind reads on its own (`DiscretePairs.isDiscrete`). It has no teller by default, so a binding gives one in development alone. The spine passes on the one its `diagnostics` hold (`SpineDiagnostics.discretePairs`), and so does a presence record's exit (`PresenceRecord.discretePairs`). `WARDIC_CANT_BLEND`'s entry in the diagnostics reference now covers both of its causes: units or shapes that differ, and no interpolator that reads both ends.
