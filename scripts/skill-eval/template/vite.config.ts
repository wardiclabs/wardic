import solid from "@solidjs/vite-plugin"
import { defineConfig } from "vite"

// Its dependency cache in its own folder: the runs share their arm's `node_modules`, and one cache there was
// optimized again for each run's config, holding the page's modules while it did.
export default defineConfig({ plugins: [solid()], cacheDir: ".vite" })
