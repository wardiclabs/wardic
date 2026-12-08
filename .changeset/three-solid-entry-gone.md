---
"@wardic/three": major
---

`@wardic/three/solid` is gone: a scene's Solid hooks are `@wardic/solid/three`, wards first (solid-next, a prerelease to try; the Stage API rethink).

- **Removed:** the `./solid` entry and everything it exported: `createStage` and its Stage's members (`stage.createWard`, `createFrameEffect`, `animate`, `member`, `createWards`, `createPresence`, `createGrip`), `ward`, `createHover`, `createPress`, `createDrag`, `createSceneObject`, `createBatch`, `createFrameEffect`, `createRune`, `createRuneWith`, `stageDrag`, `stageBatches`, `stageLists`, `<WardicStage>` and `TestStage`. With it go the package's optional peers on `@wardic/solid`, `solid-js` and `@solidjs/web`.
- **In its place,** from `@wardic/solid/three`, which takes this package as a peer: `createStage`, `createWard` and `stage.attach(ward, subject, { parent, dispose })`, `createWards`, `createPresence`, `createGrip`, `createFrameEffect`, `animate`, `createRune`, `createRuneWith`, `createBatch`, `stageDrag`, `stageBatches`, `<WardicStage>` and `TestStage`.
- **Its own version from here.** `@wardic/three` is three.js's Environment alone (`WardicThree`, `ThreeInput`, `ThreeDrag`, `ThreeInstances`, `ThreeRenderer`, `ThreeValues`, `ThreeColours` and `TestStage`), and is no longer versioned with `@wardic/core`, `@wardic/dom`, `@wardic/test`, `@wardic/foldkit` and `@wardic/object`.
