import solid from "@solidjs/vite-plugin"
import { defineConfig } from "vite"

// Solid 2 in the plugin's start mode, rendered on the server and hydrated, as the Solid 2 storefront is. Its
// client's manifest says which chunk each module is in, for the check that each Feature is one of its own
// (solid-next).
export default defineConfig({ plugins: [solid({ start: {}, ssr: true })], build: { manifest: true } })
