---
"@wardic/solid": minor
---

A scene's misuses have diagnostic codes, and `@wardic/solid` ships a skill for a three.js scene (solid-next, a prerelease to try; the Stage API rethink).

- **Twelve codes,** each with a page on next.wardic.dev and a section in the `wardic-diagnostics` skill, under "Scenes": `WARDIC_NOT_A_SCENE_WARD`, `WARDIC_WARD_ATTACHED_TWICE`, `WARDIC_SUBJECT_HAS_A_WARD`, `WARDIC_SCENE_KEY_NOT_CARRIED`, `WARDIC_PRESENCE_AFTER_ATTACH`, `WARDIC_ATOM_BEFORE_ATTACH`, `WARDIC_FRAME_EFFECT_WITHOUT_STAGE`, `WARDIC_FRAME_EFFECT_TWO_STAGES`, `WARDIC_GRIP_ROW_NOT_ATTACHED`, `WARDIC_SUBJECT_IN_NO_SCENE`, `WARDIC_STAGE_DRAG_NOT_GIVEN` and `WARDIC_SUBJECT_NOWHERE_TO_JOIN`. A scene's presence given a ward with a `show` is `WARDIC_PRESENCE_WARD_HAS_SHOW`, the page's code. In development each error's message is as it was, with its code first, and it's on Solid's diagnostics channel; a production build throws the message alone, as before, so a scene's bundle is no larger.
- **A Subject attached in no scene** is reported on Solid's diagnostics channel as the others are, where it was a bare `console.warn`.
- **`wardic-solid-three`,** in `node_modules/@wardic/solid/skills/`: a scene's words, its rules, each with what catches it, and the steps of writing one. `wardic-migrate` gains a section mapping a 2.x scene (`@wardic/three/solid`, `ward(mesh, config)`, `createSceneObject`, a Stage's members) to it, and `wardic-solid` points at it.
