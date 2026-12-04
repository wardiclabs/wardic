---
"@wardic/solid": minor
"@wardic/three": minor
---

`@wardic/solid` and `@wardic/three` install alone (#1066): `npm install @wardic/solid@next` is the whole install, and `@wardic/three three` a three app's. `effect` is their dependency now, in the range the peer had (`^4.1.4`), so an app never installs Effect, imports it or meets it in the types it writes; `@wardic/dom` already was `@wardic/solid`'s. An app that installs `effect` itself keeps working: its copy is the packages' while its version is in that range. One outside it is a second copy, and a second Effect in the bundle: the Solid 2 Start page says how to check (`npm ls effect`), dedupe, and force one version (`overrides`, `resolutions`). `@wardic/core`, `@wardic/dom`, `@wardic/object` and `@wardic/test` keep `effect` as a peer, for binding and Environment authors.
