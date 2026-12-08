// `@wardic/solid/three` as an app has it from npm (1.3, #564; the Stage API rethink's step 8): a Stage on
// a stand-in renderer (what a Stage drives, `RendererLike`, so the check needs no WebGL), a ward fading a
// mesh's material in once the Stage attaches it, and a Frame effect drawing its opacity onto `#enter` in
// the Host loop, after Wardic's writes. The ward and the Stage meet through `@wardic/solid`'s own modules,
// and its Stage runs on `@wardic/three`'s runtime, so two copies of either would fail here.
import { render } from "@solidjs/web"
import { createFrameEffect, createStage, createWard, type RendererLike } from "@wardic/solid/three"
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from "three"

const enter = document.getElementById("enter")!
const scene = new Scene()
const camera = new PerspectiveCamera(50, 4 / 3, 0.1, 100)
camera.position.z = 5
const cube = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ opacity: 0 }))
scene.add(cube)

let frame = 0
const renderer: RendererLike = {
  domElement: document.createElement("canvas"),
  setSize: () => {},
  setAnimationLoop: (loop) => {
    cancelAnimationFrame(frame)
    if (loop === null) return
    const tick = (time: number): void => {
      loop(time)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  },
  render: () => {},
}

function App() {
  const box = createWard({ initial: { opacity: 0 }, animate: { opacity: 1, rotateY: 90 }, transition: { duration: 0.3 } })
  const stage = createStage({ renderer, scene, camera })
  stage.attach(box, cube)
  createFrameEffect(box.read("opacity"), (opacity) => {
    enter.style.opacity = String(opacity)
  })
  return <div ref={stage} style={{ width: "160px", height: "120px" }} />
}

render(() => <App />, document.getElementById("app")!)
