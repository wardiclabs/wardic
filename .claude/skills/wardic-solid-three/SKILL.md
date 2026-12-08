---
name: wardic-solid-three
description: Write motion in a three.js scene with Wardic's hooks on Solid 2 (`@wardic/solid/three`). Use when writing, reviewing or porting a scene: a ward on a mesh, a material, a camera or a light, `createStage`, `stage.attach`, a scene's list or presence, a Frame effect, a drag or a grip in 3D, a scene's Batch, or a test on `TestStage`.
---

<!-- Copied from @wardic/solid@3.0.0-next.7 by scripts/sync-agent-skills.ts: run `bun run skills` after editing packages/solid/skills or `bun run diagnostics`, and don't edit this copy. -->

# Motion in a three.js scene with Wardic's hooks

`@wardic/solid/three` is in `@wardic/solid@next`, a prerelease, with `@wardic/three` and `three` installed beside it. A scene's hooks carry the page's names and keep the page's rules: read the `wardic-solid` skill first (`node_modules/@wardic/solid/skills/wardic-solid/SKILL.md`), then this for what a scene adds.

## The words

- **Subject:** what a ward moves. In a scene, a three.js object or a material: a mesh, a group, a camera, a light.
- **Stage:** what runs a scene for its component, `createStage({ renderer, scene, camera })`: its Host loop, its pointer through the scene's raycast, its canvas's size. The scene, the camera and the renderer are three.js's, made by the app.
- **Attach:** `stage.attach(ward, subject)`, where a ward meets its Subject.
- **Scene object:** a Subject that joins the scene while its ward has it on show and leaves once its exit has landed: an attach given `parent`.
- **Frame effect:** `createFrameEffect(compute, apply)`, the app's own code in the Stage's frame, after Wardic's writes and before the render.

## The rule

Wards first. A scene's wards and runes are data, made with no Stage and no Subject, as the page's are, and `stage.attach` is the one place a ward meets its Subject.

```tsx solid2
import { createFrameEffect, createRune, createStage, createWard } from "@wardic/solid/three"
import * as THREE from "three"

declare const scene: THREE.Scene
declare const camera: THREE.PerspectiveCamera
declare const piece: THREE.Mesh
declare const shadow: THREE.Mesh

const lifts = createRune({ whileHover: { y: 0.12 }, transition: { type: "spring", bounce: 0.3 } })

function Scene(props: { glaze: string }) {
  // 1. The wards, as data.
  const vase = createWard(lifts)
  const glaze = createWard({ animate: () => ({ color: props.glaze }) })
  // 2. The Stage.
  const stage = createStage({ renderer: () => new THREE.WebGLRenderer({ antialias: true }), scene, camera, frameloop: "demand" })
  // 3. Each ward meets its Subject: the mesh, and its material.
  stage.attach(vase, piece)
  stage.attach(glaze, piece.material as THREE.MeshStandardMaterial)
  // 4. The app's own writes, in the Stage's frame.
  createFrameEffect(vase.read("y"), (y) => {
    shadow.scale.setScalar(1 - (y as number))
  })
  return <div class="viewport" ref={stage} />
}
```

## A scene's rules

Each rule's tier says what catches it: **type** (the compiler), **code** (a `[WARDIC_…]` diagnostic), **review** (no tool does: you hold it).

1. **Every scene hook is `@wardic/solid/three`'s:** `createWard`, `createRune`, `createRuneWith`, `createWards`, `createPresence`, `createGrip`, `createFrameEffect`, `animate`. The page's (`@wardic/solid/hooks`) move elements. A file with a page ward and a scene ward imports one under another name: `import { createWard as sceneWard } from "@wardic/solid/three"`. Type, each way; code for a Subject given to the page's, `WARDIC_STAGE_SUBJECT_ON_THE_PAGE`.
2. **A ward is made, then attached,** in the body of the component that draws the scene. Its Stage is made before its wards or after them: a ward needs none until its attach. A ward is attached once, to one Subject, and a Subject has one ward: runes shared between Subjects are kept in constants, and each Subject gets a ward of its own. Code: `WARDIC_WARD_ATTACHED_TWICE`, `WARDIC_SUBJECT_HAS_A_WARD`, `WARDIC_NOT_A_SCENE_WARD`.
3. **Everything that moves has a ward.** A mesh that's only ever animated from code gets an empty one, `createWard()`, attached, and `animate(ward, target)` moves it. A mesh and its material are two Subjects, each with its own ward. Type; code `WARDIC_NOT_A_SCENE_WARD` for a mesh given to `animate`.
4. **A ward names its Subject's own values:** the transforms (`x`, `rotateY`, `scale`; a turn in degrees), a material's (`roughness`, `opacity`, `color`, `emissive`), a light's `intensity`, a camera's `fov`. A misspelt name is an error where it's written; a name its Subject lacks is an error on the line that attaches it. Type. A name that's none of three's own, a shader's uniform or a number of the object's own, is cast for that one target.
5. **A scene's ward carries a scene's keys:** `initial`, `animate`, `exit`, `show`, `transition`, `variants`, `custom`, `whileHover`, `whileTap`, `whileDrag` and the drag keys. Its Subject comes from its attach, and its variants pass down the scene's graph: a ward with `variants` and no `animate` follows the nearest ward above its Subject. Type; code `WARDIC_SCENE_KEY_NOT_CARRIED` for `subject`, `follow`, `props`, `tag` and the page's focus and viewport keys.
6. **What comes and goes says where it sits:** `stage.attach(ward, subject, { parent, dispose })` joins the Subject to `parent` while its ward has it on show and takes it out once its exit has landed. With neither option the scene's graph is left alone, and a Subject that goes is hidden; `dispose: true` alone joins it to the parent it has, else the scene. A Subject is in the scene, or is given `parent`. Code: `WARDIC_SUBJECT_IN_NO_SCENE`.
7. **A list and a presence take the page's arguments, and the attach gives the Subjects:** `createWards(list, ...runes)` then `stage.attach(rows, (row) => subject, { parent })`; `createPresence(ward, value)` first, then `stage.attach(ward, () => subjectOf(shown()))`. Code: `WARDIC_PRESENCE_AFTER_ATTACH`, `WARDIC_PRESENCE_WARD_HAS_SHOW`.
8. **The app's writes to the scene go in a Frame effect's apply,** so they're drawn in the frame that moved them: a shadow under a lifted mesh, a label's place. Its compute reads a ward, or the Stage is named first: `createFrameEffect(stage, compute, apply)`. Code: `WARDIC_FRAME_EFFECT_WITHOUT_STAGE`, `WARDIC_FRAME_EFFECT_TWO_STAGES`.
9. **A behaviour is a function rune:** `createRune((ward) => …)`, listening with `ward.when("pan")`, `ward.on("tap")` or `ward.drag.onSample`. What it does on a gesture's move and on its end both go in Frame effects, the end's made after the move's, so a quick gesture lands in order. It reaches its Stage by `ward.stage()`, or as its `ref`'s second argument. Review.
10. **Drag and Batches are the Stage's features:** `createStage({ …, features: [stageDrag, stageBatches] })`. A grip is `createGrip(row)`, attached after its row. A Batch is `createBatch` under `<WardicStage value={stage}>`, the one thing in a scene that needs the context. Code: `WARDIC_STAGE_DRAG_NOT_GIVEN`, `WARDIC_GRIP_ROW_NOT_ATTACHED`.
11. **A ward is read where it's followed:** in a target's accessor, a memo, an effect or a Frame effect. Before its attach it reads its `initial`, and a gesture read (`hovering()`) listens from its first read. Review.

## Writing a scene

1. **Name the Subjects:** each thing that moves, and whether it stays in the scene or comes and goes.
2. **Write the runes:** one job each, named for it, in a module when they depend on nothing (`wardic-solid`'s rule 4).
3. **Make each ward** from its runes in the component's body: `createWard`, `createWards` for a list, `createPresence(ward, value)` for one value at a time.
4. **Make the Stage,** with the features the scene uses. Before the wards is as good: it only has to be there for the attaches.
5. **Attach each ward,** with `parent` for what comes and goes.
6. **Add the Frame effects,** then return the element the canvas mounts in: `<div ref={stage} />`.
7. **Check.** The scene is done when:
   - the app typechecks;
   - a development run of the change, or its tests, reports no `[WARDIC_…]` code;
   - every scene hook is imported from `@wardic/solid/three`;
   - every ward that's made is attached, in the body of the component that made its Stage;
   - a behaviour that matters has a test on `TestStage`, which runs the scene in Node: `stage.pointer.over(mesh)`, `stage.frame()`, then what the mesh holds.

## Where to look

- **A `[WARDIC_…]` code:** the `wardic-diagnostics` skill, its Scenes section (`node_modules/@wardic/solid/skills/wardic-diagnostics/SKILL.md`).
- **Runes, naming, the page's rules:** the `wardic-solid` skill (`node_modules/@wardic/solid/skills/wardic-solid/SKILL.md`).
- **Porting a 2.x scene** (`@wardic/three/solid`, `ward(mesh, config)`, a Scene object's own hook, `stage.createWard`): the `wardic-migrate` skill's scene section (`node_modules/@wardic/solid/skills/wardic-migrate/SKILL.md`).
- **The guide, with live scenes:** https://next.wardic.dev/guides/3d
- **The API in full:** https://next.wardic.dev/reference/solid/scenes/create-stage, `/attach`, `/stage-features` and `/test-stage` beside it.
