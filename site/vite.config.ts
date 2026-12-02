import mdx from "@mdx-js/rollup"
import rehypeShiki from "@shikijs/rehype"
import solid from "@solidjs/vite-plugin"
import { highlightOptions } from "@wardic/example-storefront-shared/code"
import { fileRoutes } from "filesystem-routing/vite"
import { fileURLToPath } from "node:url"
import rehypeAutolinkHeadings from "rehype-autolink-headings"
import rehypeSlug from "rehype-slug"
import remarkFrontmatter from "remark-frontmatter"
import remarkGfm from "remark-gfm"
import remarkMdxFrontmatter from "remark-mdx-frontmatter"
import { defineConfig } from "vite"
import { wardicSource } from "../scripts/wardic-source.ts"
import { rehypeCodeHtml } from "./plugins/rehype-code-html.ts"
import { pageFrontMatter } from "./plugins/page-front-matter.ts"
import { samples } from "./plugins/samples.ts"

// The storefronts' Shiki themes, light and dark as CSS variables (#365).
const { themes, defaultColor } = highlightOptions("page.tsx")

// Wardic's docs site (#558): Solid 2 in @solidjs/vite-plugin's start mode, rendered on the server, then
// prerendered page by page, as the Solid 2 storefront is set up.
// - Pages are MDX (src/content), compiled to JSX that Solid's compiler then compiles, each element
//   through the provider's components (src/mdx/provider.tsx), with HTML's attribute names and CSS's
//   property names, as Solid takes them; GitHub's Markdown (tables); headings get ids and anchors, and code fences Shiki, each
//   block one HTML string (plugins/rehype-code-html.ts).
// - Code samples are real files (samples/), highlighted at build when imported with `?code`
//   (plugins/samples.ts).
// - Each page is a chunk of its own, its title and description read from its front matter at build
//   (plugins/page-front-matter.ts), so the route doesn't import every page to know them.
// - `@wardic/*` from its source in the repo (#554).
export default defineConfig({
  plugins: [
    wardicSource(),
    samples(fileURLToPath(new URL("./samples", import.meta.url))),
    pageFrontMatter(fileURLToPath(new URL("./src/content", import.meta.url))),
    {
      enforce: "pre",
      ...mdx({
        jsx: true,
        jsxImportSource: "@solidjs/web",
        providerImportSource: "~/mdx/provider.tsx",
        elementAttributeNameCase: "html",
        stylePropertyNameCase: "css",
        remarkPlugins: [remarkFrontmatter, remarkMdxFrontmatter, remarkGfm],
        rehypePlugins: [rehypeSlug, [rehypeAutolinkHeadings, { behavior: "wrap" }], [rehypeShiki, { themes, defaultColor }], rehypeCodeHtml],
      }),
    },
    solid({ start: {}, ssr: true, extensions: [".jsx", ".tsx", ".mdx"] }),
    fileRoutes({ types: true }),
  ],
  resolve: {
    alias: {
      "~": fileURLToPath(new URL("./src", import.meta.url)),
      // The hooks (probe: behaviour-runes), as the Solid 2 storefront reaches them: no export of the package's yet.
      // `makeWard` gives the site's Wardic instances since `createWardic` was deleted from Solid 2.
      "@wardic/solid/hooks": fileURLToPath(new URL("../packages/solid/src/hooks/index.ts", import.meta.url)),
    },
    // As the Solid 2 storefront: Solid from this app, for @wardic/solid's source among the importers.
    dedupe: ["solid-js", "@solidjs/web", "@solidjs/router", "effect", "three"],
  },
  ssr: { noExternal: ["@wardic/core", "@wardic/dom", "@wardic/solid", "@wardic/object", "@wardic/three", "@wardic/example-storefront-shared", "@kobalte/core"] },
  server: { port: 3110 },
  preview: { port: 4110 },
  // three.js, with the Stage, is a 583 KB chunk (151.6 gzipped), which only the 3D guide's demos load as
  // each scrolls into view: Vite's 500 KB warning is three.js's own size.
  build: { target: "esnext", chunkSizeWarningLimit: 600 },
})
