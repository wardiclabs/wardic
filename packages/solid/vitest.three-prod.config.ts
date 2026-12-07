import { defineConfig } from "vitest/config"
import { solid2 } from "./vite.solid2.ts"
import { wardicSource } from "../../scripts/wardic-source.ts"

// `@wardic/solid/three`'s seams on Solid's production build (the Stage API rethink's Q34): the files
// vitest.three.config.ts runs, with no `development` condition and Solid's compiler without its dev checks.
// A component has no owner of its own there, which is where a read before an attach ran its component
// again (Q24): what holds on the development build alone isn't checked. Run with the node tier.
const conditions = ["browser"]

export default defineConfig({
  root: import.meta.dirname,
  plugins: [wardicSource(), solid2({ dev: false })],
  resolve: { conditions, dedupe: ["effect", "three"] },
  ssr: { resolve: { conditions, externalConditions: conditions } },
  test: {
    name: "solid-three-production",
    include: ["test/three/**/*.three.test.tsx"],
    environment: "node",
    server: { deps: { inline: [/solid-js/, /@solidjs\//] } },
  },
})
