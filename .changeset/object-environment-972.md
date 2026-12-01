---
"@wardic/object": patch
---

An app that builds its runtime with `WardicObject.makeWith`, given an Environment of its own, no longer bundles plain objects' renderer, gate and own-value read (#972): `@wardic/three`'s apps are 0.4 KB smaller gzipped. `layer` and `make` work as they did.
