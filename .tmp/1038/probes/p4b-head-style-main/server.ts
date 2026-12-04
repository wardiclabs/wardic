// PROTOTYPE, throwaway (#1038, P4b on main): the server half. Run from the probes dir:
//
//   bun p4b-head-style-main/server.ts && node p4b-head-style-main/open.mjs
//
// Renders `Page` with `HtmlServer.renderToHtml`, prints what it gave, bundles page.ts, and writes
// dist/index.html with `HtmlServer.document`: the template carries the CSP `style-src 'nonce-n0nce'`
// (a meta tag, since the page is opened from a file) and an inline listener for CSP violations.
import { HtmlServer } from "effect/ui/html"
import { Effect } from "effect"
import { Page } from "./app.ts"

const fs: {
  writeFileSync: (path: URL, data: string) => void
  mkdirSync: (path: URL, options: { recursive: boolean }) => void
} = await import("node:fs" as string)
const cp: {
  spawnSync: (cmd: string, args: Array<string>, options: { encoding: string }) => { status: number; stdout: string; stderr: string }
} = await import("node:child_process" as string)

const rendered = await Effect.runPromise(HtmlServer.renderToHtml(Page, {}))
console.log("head:", rendered.head)
console.log("html:", rendered.html)
console.log("failures:", JSON.stringify(rendered.failures))

const template = [
  "<!doctype html><html><head><meta charset=\"utf-8\">",
  "<meta http-equiv=\"Content-Security-Policy\" content=\"style-src 'nonce-n0nce'\">",
  "<script>window.__csp=[];document.addEventListener('securitypolicyviolation',function(e){",
  "window.__csp.push({directive:e.violatedDirective,blocked:e.blockedURI,sample:e.sample})})</script>",
  "<title>p4b</title></head><body><div id=\"app\"><!--app-html--></div>",
  "<script defer src=\"page.js\"></script></body></html>",
].join("")
const page = HtmlServer.document(template, rendered)

const dist = new URL("./dist/", import.meta.url)
fs.mkdirSync(dist, { recursive: true })
fs.writeFileSync(new URL("./index.html", dist), page)
fs.writeFileSync(
  new URL("./server-output.json", import.meta.url),
  JSON.stringify({ head: rendered.head, html: rendered.html, document: page }, null, 2),
)
const dir = new URL(".", import.meta.url).pathname
const build = cp.spawnSync(
  "bun",
  ["build", dir + "page.ts", "--outfile", dir + "dist/page.js", "--target", "browser", "--format", "iife"],
  { encoding: "utf8" },
)
if (build.status !== 0) throw new Error(build.stdout + build.stderr)
console.log("document:", page)
