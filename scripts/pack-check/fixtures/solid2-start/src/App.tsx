import { createWard, makeWard } from "@wardic/solid/hooks"

// The page's one setting, `strict`, and a module's lazy load of `drag` (solid-next: a `<LazyWardic>`'s on
// main): the first ward this `makeWard` makes has the page fetch it.
const lazy = makeWard({ features: () => import("./drag-feature.ts").then((m) => m.drag), strict: true })

const box = (background: string) => ({ style: { width: "80px", height: "40px", background, "touch-action": "none" } })

/** A ward that enters, with nothing set up, and one whose `drag` is loaded lazily, as an app writes them with the hooks. */
export default function App() {
  const enter = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.3 } }, box("teal"))
  const drags = lazy.createWard({ drag: true, dragMomentum: false }, box("coral"))
  return (
    <>
      <div id="enter" {...enter} />
      <div id="drag" {...drags} />
    </>
  )
}
