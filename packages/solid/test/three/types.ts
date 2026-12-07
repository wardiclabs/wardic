// `@wardic/solid/three`'s types (S8; the Stage API rethink's Q9, Q26), checked on TypeScript 7 and 6 by
// `typecheck:tests` (tsconfig.three.json). A name no scene value has is an error where it's written; a name
// its Subject doesn't take is an error on the line that attaches the ward, whichever kind of rune named it.
import { BoxGeometry, DirectionalLight, Mesh, MeshStandardMaterial } from "three"
import { animate, createGrip, createPresence, createRune, createRuneWith, createWard, createWards, type StageWard, type ThreeStage } from "../../src/three/index.ts"

declare const stage: ThreeStage
const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
const light = new DirectionalLight()

// A rune written alone names any scene value.
const glazed = createRune({ animate: { roughness: 0.2, color: "#ffffff" } })
const lit = createRune({ animate: { intensity: 2 } })

// Fits: a mesh of a standard material takes `roughness`, a light `intensity`.
stage.attach(createWard(glazed), mesh)
stage.attach(createWard(lit), light)

// A name no scene value has: an error where it's written, with no Subject known.
// @ts-expect-error -- "roughnes" isn't a value any Stage's Subject takes
createRune({ animate: { roughnes: 0.2 } })
// @ts-expect-error -- the same, written in the ward
createWard({ animate: { roughnes: 0.2 } })

// A name its Subject doesn't take: an error on the attach line. A light has no `roughness`.
// @ts-expect-error -- `glazed` names `roughness`, which a light doesn't take
stage.attach(createWard(glazed), light)

// The same for a ward made earlier, a rune written in it.
const glaze = createWard({ whileHover: { roughness: 1 } })
// @ts-expect-error -- its `whileHover` names `roughness`
stage.attach(glaze, light)

// And for a function rune's config (Q26): checked by its Subject as a written rune's is.
const glazedOnHover = createRune((ward) => ({ animate: () => ({ roughness: Number(ward.hovering()) }) }))
stage.attach(createWard(glazedOnHover), mesh)
// @ts-expect-error -- a function rune that names `roughness`, on a light
stage.attach(createWard(glazedOnHover), light)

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
stage.attach(kept, light)

// An accessor Subject.
stage.attach(createWard(glazed), () => mesh)

// A list's rows, by the same call: checked by the Subject each row is given, a constant rune's names and a
// row function's, and its row typed by the rows written before it.
const lights = createWards(() => [light], { animate: { intensity: 1 } }, (row) => ({ transition: { delay: row.index() * 0.1 } }))
stage.attach(lights, (row) => {
  const item: DirectionalLight = row.item
  return item
})
const wrong = createWards(() => [light], { animate: { roughness: 1 } })
// @ts-expect-error -- rows that name `roughness`, each attached to a light
stage.attach(wrong, (row) => row.item)
const wrongByRow = createWards(
  () => [light],
  (row) => ({ animate: { roughness: row.index() } }),
)
// @ts-expect-error -- a row function that names `roughness`, each attached to a light
stage.attach(wrongByRow, (row) => row.item)

// What's attached comes first: a Subject there is neither a ward nor a list's rows.
// @ts-expect-error -- a mesh isn't something `attach` attaches
stage.attach(mesh, createWard(glazed))
// A list's rows take a function of the row, and a ward its Subject: neither takes the other's.
// @ts-expect-error -- rows are each given a Subject by a function of the row
stage.attach(lights, light)
// @ts-expect-error -- a ward's Subject isn't a function of a row
stage.attach(createWard(lit), (row: { readonly item: DirectionalLight }) => row.item)

// A list's rows that drag carry the mark a grip wants (Q15).
const dragged = createWards(() => [mesh], { drag: "x" })
createGrip(dragged()[0]!)
// @ts-expect-error -- rows that don't drag have no drag for a grip to start
createGrip(lights()[0]!)

// A sequence's steps are wards (Q8): a Subject as it is isn't one.
animate([[createWard(glazed), { x: 1 }]])
// @ts-expect-error -- a mesh isn't a step's subject
animate([[mesh, { x: 1 }]])

// `createRuneWith`: a scene's rune's keys, its `ref` handed its Stage, and no `subject`.
createRuneWith(
  {
    ref: (subject, given) => {
      const typed: ThreeStage = given
      void typed
      void subject
    },
  },
  { nudge: () => undefined },
)
// @ts-expect-error -- `subject` isn't a key a scene's rune takes
createRuneWith({ subject: mesh }, { nudge: () => undefined })

// A presence takes the page's arguments: a value, or a value and what it's matched by.
const swaps = createWard(lit)
createPresence(swaps, () => "a")
createPresence(createWard(lit), { value: () => ({ id: "a" }), key: (each) => each.id })

// A ward takes no `subject`: its Stage gives it one.
// @ts-expect-error -- `subject` isn't a key a scene's ward takes
createWard({ subject: mesh })
