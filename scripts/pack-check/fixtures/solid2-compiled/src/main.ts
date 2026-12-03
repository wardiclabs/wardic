import { createComponent, dynamic, render } from "@solidjs/web"
import { createWard } from "@wardic/solid/hooks"
import { merge } from "solid-js"

// The page solid2-start's App.tsx writes in JSX, written with `createComponent`, so no JSX compile runs here: each
// ward spread on a `div`, `dynamic`'s static tag. Nothing set up (solid-next): each ward brings the Features its own
// config uses, so `drag` is a chunk of its own, fetched the first time a ward asks for it.
const Div = dynamic(() => "div", { static: true })
const box = (background: string) => ({ style: { width: "80px", height: "40px", background, "touch-action": "none" } })

render(() => {
  const enter = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.3 } }, box("teal"))
  const drags = createWard({ drag: true, dragMomentum: false }, box("coral"))
  return [createComponent(Div, merge(enter, { id: "enter" })), createComponent(Div, merge(drags, { id: "drag" }))]
}, document.getElementById("app")!)
