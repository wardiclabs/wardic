import { defineConfig } from "vite"

// No Solid plugin, so nothing reads the `solid` condition: `@wardic/solid`, Solid 2's binding, resolves
// to its compiled browser build, which runs as it was published (#566). Its manifest says which chunk
// each module is in, for the check that each Feature is one of its own (solid-next).
export default defineConfig({ build: { manifest: true } })
