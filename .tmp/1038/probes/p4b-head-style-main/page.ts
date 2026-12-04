// PROTOTYPE, throwaway (#1038, P4b on main): the client half (see server.ts). Before hydration it
// logs the computed colors and the style elements; then it watches the document with a
// MutationObserver, hydrates `Page` from the state script, waits for `root.adopted`, logs again, sends
// `Bump` and logs once more.
import { HtmlHydrate } from "effect/ui/html"
import { Effect } from "effect"
import { Page, PageMsg } from "./app.ts"

const g = window as any
const log: Array<Record<string, unknown>> = (g.__log = [])
const note = (ev: string, extra: Record<string, unknown> = {}) => log.push({ ev, ...extra })

const color = (selector: string) => {
  const el = document.querySelector(selector)
  return el === null ? "(none)" : getComputedStyle(el).color
}
const styles = new Map<string, Element>()
const snap = (phase: string) => {
  const out: Record<string, unknown> = {
    phase,
    x: color("p.x"),
    y: color("p.y"),
    d: color("p.d"),
    count: document.getElementById("count")?.textContent,
  }
  for (const id of ["with-nonce", "without-nonce"]) {
    const el = document.getElementById(id) as HTMLStyleElement | null
    if (el === null) {
      out[id] = "(gone)"
      continue
    }
    if (!styles.has(id)) styles.set(id, el)
    out[id] = {
      sameNode: styles.get(id) === el,
      parent: el.parentElement?.localName,
      nonceAttr: el.getAttribute("nonce"),
      nonceProp: el.nonce,
      text: el.textContent,
      sheet: el.sheet === null ? "null" : `${el.sheet.cssRules.length} rules`,
    }
  }
  out.headLinks = Array.from(document.head.querySelectorAll("link")).map((l) => l.outerHTML)
  out.csp = [...g.__csp]
  note("snap", out)
}

const mutations: Array<string> = []
const describe = (node: Node) =>
  node.nodeType === 1 ? `<${(node as Element).localName}${(node as Element).id ? "#" + (node as Element).id : ""}>` : node.nodeName
const handle = (records: ReadonlyArray<MutationRecord>) => {
  for (const r of records) {
    if (r.type === "attributes") {
      mutations.push(`attr ${describe(r.target)} ${r.attributeName}: ${JSON.stringify(r.oldValue)} -> ${JSON.stringify((r.target as Element).getAttribute(r.attributeName!))}`)
    } else if (r.type === "childList") {
      for (const n of Array.from(r.addedNodes)) mutations.push(`add ${describe(n)} to ${describe(r.target)}`)
      for (const n of Array.from(r.removedNodes)) mutations.push(`remove ${describe(n)} from ${describe(r.target)}`)
    } else {
      mutations.push(`text ${describe(r.target.parentNode!)}`)
    }
  }
}
const observer = new MutationObserver(handle)
const flush = (phase: string) => {
  handle(observer.takeRecords())
  note("mutations", { phase, list: mutations.splice(0) })
}

snap("server HTML, before hydration")
observer.observe(document, { subtree: true, childList: true, attributes: true, attributeOldValue: true, characterData: true })

const program = Effect.gen(function* () {
  const state = JSON.parse(document.getElementById("state")!.textContent!)
  const root = yield* HtmlHydrate.hydrateEffect(Page, {}, document.getElementById("app")!, state)
  yield* root.adopted
  yield* Effect.sleep("100 millis")
  flush("hydration")
  snap("adopted")
  root.send(PageMsg.Bump())
  yield* Effect.sleep("100 millis")
  flush("after Bump")
  snap("after Bump")
  g.__done = true
  return yield* Effect.never
}).pipe(Effect.scoped)

Effect.runFork(program)
