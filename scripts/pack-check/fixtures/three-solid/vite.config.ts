import solid from "@solidjs/vite-plugin"
import { defineConfig } from "vite"

// `@wardic/solid/three` in a Solid 2 app on Vite, client-rendered: Solid's plugin compiles the app and
// `@wardic/solid` through its `solid` condition, on the one copy of `@wardic/three` it takes as a peer.
export default defineConfig({ plugins: [solid()] })
