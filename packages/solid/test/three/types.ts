// `@wardic/solid/three`'s types (S8; the Stage API rethink's Q9, Q26), checked on TypeScript 7 and 6 by
// `typecheck:tests` (tsconfig.three.json). A name no scene value has is an error where it's written; a name
// its Subject doesn't take is an error on the line that attaches the ward, whichever kind of rune named it.
import { BoxGeometry, DirectionalLight, Mesh, MeshStandardMaterial } from "three"
import { createRune, createWard, createWards, type StageWard, type ThreeStage } from "../../src/three/index.ts"

declare const stage: ThreeStage
const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
const light = new DirectionalLight()

// A rune written alone names any scene value.
const glazed = createRune({ animate: { roughness: 0.2, color: "#ffffff" } })
const lit = createRune({ animate: { intensity: 2 } })

// Fits: a mesh of a standard material takes `roughness`, a light `intensity`.
stage.attach(mesh, createWard(glazed))
stage.attach(light, createWard(lit))

// A name no scene value has: an error where it's written, with no Subject known.
// @ts-expect-error -- "roughnes" isn't a value any Stage's Subject takes
createRune({ animate: { roughnes: 0.2 } })
// @ts-expect-error -- the same, written in the ward
createWard({ animate: { roughnes: 0.2 } })

// A name its Subject doesn't take: an error on the attach line. A light has no `roughness`.
// @ts-expect-error -- `glazed` names `roughness`, which a light doesn't take
stage.attach(light, createWard(glazed))

// The same for a ward made earlier, a rune written in it.
const glaze = createWard({ whileHover: { roughness: 1 } })
// @ts-expect-error -- its `whileHover` names `roughness`
stage.attach(light, glaze)

// And for a function rune's config (Q26): checked by its Subject as a written rune's is.
const glazedOnHover = createRune((ward) => ({ animate: () => ({ roughness: Number(ward.hovering()) }) }))
stage.attach(mesh, createWard(glazedOnHover))
// @ts-expect-error -- a function rune that names `roughness`, on a light
stage.attach(light, createWard(glazedOnHover))

// A rune's `ref` is handed its Subject and its Stage.
createRune({
  ref: (subject, given) => {
    const typed: ThreeStage = given
    void typed
    void subject
  },
})

// A function rune's ward has its Stage, none until it's attached.
createRune((ward) => {
  const now: ThreeStage | undefined = ward.stage()
  void now
  return {}
})

// A ward whose type has forgotten its runes attaches unchecked.
const kept: StageWard = createWard(glazed)
stage.attach(light, kept)

// An accessor Subject.
stage.attach(() => mesh, createWard(glazed))

// A list's rows, checked by the Subject each row is given: a constant rune's names, and a row function's.
const lights = createWards(() => [light], { animate: { intensity: 1 } }, (row) => ({ transition: { delay: row.index() * 0.1 } }))
stage.attachEach(lights, (row) => row.item)
const wrong = createWards(() => [light], { animate: { roughness: 1 } })
// @ts-expect-error -- rows that name `roughness`, each attached to a light
stage.attachEach(wrong, (row) => row.item)
const wrongByRow = createWards(
  () => [light],
  (row) => ({ animate: { roughness: row.index() } }),
)
// @ts-expect-error -- a row function that names `roughness`, each attached to a light
stage.attachEach(wrongByRow, (row) => row.item)

// A ward takes no `subject`: its Stage gives it one.
// @ts-expect-error -- `subject` isn't a key a scene's ward takes
createWard({ subject: mesh })
