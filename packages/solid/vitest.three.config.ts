import { defineConfig } from "vitest/config"
import { solid2 } from "./vite.solid2.ts"
import { wardicSource } from "../../scripts/wardic-source.ts"

// `@wardic/solid/three`'s seams (the Stage API rethink's Q34): Solid 2's client build, on the `browser`
// condition, in Vitest's `node` environment with no DOM, on `TestStage` and frames the test pumps. The same
// files run on Solid's production build too (vitest.three-prod.config.ts). Run with the node tier (`bun run test`).
// On this build a test fails on a diagnostic Solid 2 only reports, as the browser tier's do
// (test/diagnostics-setup.ts): a code a test makes on purpose is named with `allowDiagnostic`.
const conditions = ["browser", "development"]

export default defineConfig({
  root: import.meta.dirname,
  plugins: [wardicSource(), solid2()],
  resolve: { conditions, dedupe: ["effect", "three"] },
  ssr: { resolve: { conditions, externalConditions: conditions } },
  test: {
    name: "solid-three",
    include: ["test/three/**/*.three.test.tsx"],
    environment: "node",
    setupFiles: ["./test/diagnostics-setup.ts"],
    server: { deps: { inline: [/solid-js/, /@solidjs\//] } },
  },
})
