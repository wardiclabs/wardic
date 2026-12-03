// PROTOTYPE, throwaway (#1038 slice 0, P4): the client half. Run from the probes dir:
//
//   bun p4-server-render/main.ts && node run.mjs p4-server-render
//
// Puts each root's server HTML (server-output.json, written by main.ts) in its own container,
// remembers every server node, watches each container with a MutationObserver (attributes with
// old values, child lists, text), then `HtmlHydrate.hydrateEffect`s each root with its state and
// waits for `root.adopted`. Logs:
//   init / parts      what ran on the client (parts logs p.id and the Model's createdOn)
//   mount-start       the ward mount: node id, connected, same node as the server HTML's?
//   mutations         every DOM mutation in a container, per phase
//   snap              every element: style attribute, data-created-on, still the server's node?
// Then sends App `Reveal` (opacity 0 → 1) to see the style change once something changes it.
import type { Renderer } from "@effect/ui"
import { HtmlHydrate } from "@effect/ui/html"
import { Effect } from "effect"
import { App, AppDeclare, AppMessage, AppRedacted, AppTransient, log, note } from "./app.ts"
import out from "./server-output.json"

const g = window as any
g.__log = log

type Rendered = { readonly html: string; readonly head: string; readonly state: any }
const server = out as unknown as Record<string, Rendered>

const roots = [
  ["App", App],
  ["AppDeclare", AppDeclare],
  ["AppRedacted", AppRedacted],
  ["AppTransient", AppTransient],
] as const

const app = document.getElementById("app")!
document.head.insertAdjacentHTML("beforeend", server["App"]!.head)

const containers = new Map<string, HTMLElement>()
const serverNodes = new Map<string, Element>()
const serverAll = new Map<string, ReadonlyArray<Node>>()
g.__serverNodes = serverNodes
for (const [name] of roots) {
  const container = document.createElement("div")
  container.id = `root-${name}`
  container.innerHTML = server[name]!.html
  app.appendChild(container)
  containers.set(name, container)
  for (const el of Array.from(container.querySelectorAll("[id]"))) serverNodes.set(el.id, el)
  const all: Array<Node> = []
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_ALL)
  while (walker.nextNode()) all.push(walker.currentNode)
  serverAll.set(name, all)
}

const label = (node: Node | null) => {
  if (node === null) return null
  if (node.nodeType === 1) {
    const el = node as Element
    return el.localName + (el.id === "" ? "" : "#" + el.id)
  }
  if (node.nodeType === 8) return "<!--" + (node as Comment).data + "-->"
  return "#text " + JSON.stringify(node.textContent)
}

const mutations = new Map<string, Array<unknown>>()
const observers = new Map<string, readonly [MutationObserver, (records: ReadonlyArray<MutationRecord>) => void]>()
for (const [name, container] of containers) {
  const list: Array<unknown> = []
  mutations.set(name, list)
  const record = (records: ReadonlyArray<MutationRecord>) => {
    for (const r of records) {
      list.push({
        type: r.type,
        target: label(r.target),
        attribute: r.attributeName,
        oldValue: r.oldValue,
        newValue: r.attributeName === null ? undefined : (r.target as Element).getAttribute(r.attributeName),
        added: Array.from(r.addedNodes, label),
        removed: Array.from(r.removedNodes, label),
      })
    }
  }
  const observer = new MutationObserver(record)
  observers.set(name, [observer, record])
  observer.observe(container, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeOldValue: true,
    characterData: true,
  })
}

const flushMutations = (phase: string) => {
  // takeRecords: the records still queued for the observer's callback belong to this phase
  for (const [observer, record] of observers.values()) record(observer.takeRecords())
  for (const [name, list] of mutations) {
    note("mutations", { phase, root: name, count: list.length, records: list.splice(0) })
  }
}

const snap = (phase: string) => {
  for (const [name, container] of containers) {
    const all = serverAll.get(name)!
    note("snap", {
      phase,
      root: name,
      elements: Array.from(container.querySelectorAll("*"), (el) => ({
        el: label(el),
        style: el.getAttribute("style"),
        createdOn: el.getAttribute("data-created-on"),
        serverNode: el.id === "" ? undefined : serverNodes.get(el.id) === el,
      })),
      serverNodesStillConnected: all.filter((n) => n.isConnected).length,
      serverNodes: all.length,
      serverNodesGone: all.filter((n) => !n.isConnected).map(label),
    })
  }
}

note("server-ids", {
  ids: Array.from(serverNodes.keys()),
  stateKeys: Object.fromEntries(roots.map(([name]) => [name, Object.keys(server[name]!.state)])),
})
snap("before-hydrate")

const program = Effect.gen(function* () {
  const live: Record<string, Renderer.Root<unknown, any, any>> = {}
  for (const [name, component] of roots) {
    note("hydrate", { root: name })
    live[name] = yield* HtmlHydrate.hydrateEffect(
      component as typeof App,
      {},
      containers.get(name)!,
      server[name]!.state,
    )
  }
  yield* Effect.forEach(Object.values(live), (root) => root.adopted, { discard: true })
  note("adopted")
  flushMutations("hydration")
  snap("adopted")
  note("head-after-adopted", { head: document.head.innerHTML, htmlAttrs: document.documentElement.outerHTML.slice(0, 120) })
  yield* Effect.sleep("300 millis")
  flushMutations("300ms after adoption")
  snap("300ms after adoption")
  note("send", { msg: "Reveal" })
  live["App"]!.send(AppMessage.Reveal())
  yield* Effect.sleep("100 millis")
  flushMutations("after Reveal")
  snap("after Reveal")
  g.__done = true
  return yield* Effect.never
}).pipe(Effect.scoped)

// The loop over four roots of different types widens the requirements to `unknown`; none has any.
Effect.runFork(program as Effect.Effect<never>)
