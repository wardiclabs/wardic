// `@wardic/solid/three`'s types (S8; the Stage API rethink's Q9, Q26), checked on TypeScript 7 and 6 by
// `typecheck:tests` (tsconfig.three.json). A name no scene value has is an error where it's written; a name
// its Subject doesn't take is an error on the line that attaches the ward, whichever kind of rune named it.
import { BoxGeometry, Color, DirectionalLight, Group, Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, PointLight } from "three"
import { createRune as createPageRune } from "../../src/hooks/index.ts"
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

// Three's values, by three's own types and by Subject (#883, #934; the members' type tests, wards first).
const camera = new PerspectiveCamera()
const lamp = new PointLight()
const group = new Group()
// Its type doesn't say what it is, as a loaded model's node's; nor does this mesh's say which material it has.
const node: Object3D = new Object3D()
const loaded: Mesh = new Mesh()

// A mesh: its transforms, its material's numbers and its colours, each typed, keyframes of them too.
stage.attach(createWard({ initial: { opacity: 0 }, animate: { y: 1, rotateY: 90, roughness: 0.2, color: "#ff8800", emissive: 0x00ff00 }, whileHover: { scaleZ: 1.1 } }), mesh)
stage.attach(createWard({ animate: { color: ["#f00", null, new Color("blue")], y: [0, 1], transitionEnd: { color: "red" } } }), mesh)
// @ts-expect-error -- an element's value is no value of a scene's
createWard({ animate: { "border-radius": 8 } })
// @ts-expect-error -- a number key isn't a colour
createWard({ animate: { opacity: "#fff" } })
// @ts-expect-error -- a colour isn't a boolean
createWard({ animate: { color: true } })
// A value another Subject takes is written freely, and refused by the Subject that doesn't: a rect area
// light's `width` and a camera's `fov` aren't a mesh's.
const wide = createWard({ animate: { width: 100 } })
// @ts-expect-error -- a mesh has no `width`
stage.attach(wide, mesh)
const zooms = createWard({ animate: { fov: 30 } })
// @ts-expect-error -- a mesh has no `fov`
stage.attach(zooms, mesh)
// A camera has, among its variants too, one a function of `custom`.
stage.attach(createWard({ variants: { browsing: { y: 4.4, z: 9.4, rotateX: -22, fov: 40 }, focused: (angle: number) => ({ rotateY: -angle, fov: 30 }) }, animate: "browsing" }), camera)
// A light has an intensity and a colour, and no material's values.
stage.attach(createWard({ animate: () => ({ intensity: 4, color: "white" }) }), lamp)
// @ts-expect-error -- a light has no roughness
stage.attach(createWard({ animate: { roughness: 1 } }), lamp)
// A group: its transforms, and no material's, since it has none.
stage.attach(createWard({ animate: { rotateY: 90, scale: 1.1 } }), group)
// @ts-expect-error -- a group has no material
stage.attach(createWard({ animate: { roughness: 1 } }), group)
// A material of its own.
stage.attach(createWard({ animate: { opacity: 0, metalness: 1 } }), mesh.material)
// A Subject whose type doesn't say what it is takes any of three's values: three's own error covers it as it runs.
stage.attach(createWard({ animate: { opacity: 0, roughness: 1, fov: 30 } }), node)
stage.attach(createWard({ animate: { opacity: 0, roughness: 1 } }), loaded)
// A transition's entry for one of its Subject's values, checked by its Subject as a target is.
stage.attach(createWard({ animate: { fov: 30 }, transition: { fov: { type: "spring", bounce: 0 }, default: { duration: 0.2 } } }), camera)
// @ts-expect-error -- a camera has no roughness to give an entry
stage.attach(createWard({ transition: { roughness: { duration: 1 } } }), camera)
// A light has a `power`, and so has an inertia: in a transition it's the inertia's own, while a target animates the light's.
stage.attach(createWard({ animate: { power: 4 }, transition: { type: "inertia", power: 0.8, timeConstant: 700 } }), lamp)
createRune({ transition: { type: "inertia", power: 0.8 } })

// A rune the page's `createRune` wrote fits a mesh when the mesh takes each value it names.
const fades = createPageRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })
stage.attach(createWard(fades), mesh)
const rounds = createPageRune({ animate: { "border-radius": 8 } })
// @ts-expect-error -- `border-radius` is the page's alone
createWard(rounds)
// @ts-expect-error -- and the page's function rune isn't a scene's
createWard(createPageRune((ward) => ({ animate: { opacity: Number(ward.hovering()) } })))

// A scene's ward reads the gestures a scene's Subject has, and its own state; its exits beside its Stage's events.
const shown = createWard({ show: () => true, animate: { roughness: 0.2 } })
const reads: ReadonlyArray<boolean> = [shown.hovering(), shown.pressing(), shown.dragging(), shown.animating(), shown.mounted(), shown.shown(), shown.exiting()]
void reads
// @ts-expect-error -- a scene's Subject takes no focus,
void shown.focusing
// @ts-expect-error -- and has no viewport
void shown.viewing
const told: ReadonlyArray<Promise<unknown>> = [shown.next("exitStart"), shown.next("exitComplete"), shown.next("hoverStart"), shown.next("tap")]
void told
// @ts-expect-error -- an event a scene's Subject never tells
void shown.next("viewportEnter")

// A scene's function rune is handed a scene's ward, whose `drag` hears samples and presses alone.
const turns = createRune((ward) => {
  ward.drag.onSample((sample) => void sample.offset.x)
  ward.drag.onPress(() => undefined)
  // @ts-expect-error -- a scene's `ward.drag` has no `onKey`: its Subject has no focus
  ward.drag.onKey(() => undefined)
  return { animate: () => ({ y: Number(ward.hovering()) }) }
})
stage.attach(createWard(turns), mesh)
// @ts-expect-error -- a misspelt key in what a function rune gives, as in a written one
void createRune(() => ({ animate: { roughnes: 0.2 } }))

// A grip is of a ward that drags, by a key or by a function rune given with one.
createGrip(createWard({ drag: "x" }))
createGrip(createWard(turns, { drag: true }))
// @ts-expect-error -- a ward that doesn't drag has no drag for a grip to start
createGrip(createWard({ animate: { x: 1 } }))

// A limit, not a rule (found at the rethink's step 8, the owner's to settle): a name that isn't one of three's
// own, a `ShaderMaterial`'s uniform or a number of the Subject's own, is refused where it's written, no Subject
// being known there. The members took it, their Subject given as the ward was made.
// @ts-expect-error -- `uProgress` is a shader's own uniform
createWard({ animate: { uProgress: 1 } })
