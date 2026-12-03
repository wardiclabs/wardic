// PROTOTYPE, throwaway (#1038 slice 0, P2): two parts on one element. `node run.mjs p2-parts-one-element`
//
// One App, one section shown at a time (`drive.mjs` switches them through `window.__act`, which
// sends the root messages, so a modal dialog's inert page doesn't block the driver):
//   a      a Ward part + an Other part (each with a mount) on one h.div, both orders
//   b      a Ward part + the consumer's own .onMount, before and after the part; a second
//          .onMount on one builder (caught)
//   c1/c2  a Ward part with ui-kit Dialog's popup, both orders, with holdExit
//   d      style conflicts, and inline styles a mount writes through element.style across
//          later view style patches
//   e1/e2  a Ward part on Dialog's portal, which is `undefined` while closed: a consumer-side
//          guard (e1) and a ward-side wrapPart that takes `undefined` (e2)
//   eThrow the unguarded part given `undefined` at run time (cast), last because it may fail the tree
import { UiSchema } from "@effect/ui"
import { BrowserHost, Html } from "@effect/ui/html"
import { Dialog } from "@effect/ui-kit"
import { Effect, Schema } from "effect"
import { ConsumerMount, log, nodes, note, Other, Ward } from "./ward.ts"

const w = window as any
w.__log = log

const Section = Schema.Literals(["none", "a", "b", "c1", "c2", "d", "e1", "e2", "eThrow"])
type Section = typeof Section.Type

const AppMessage = UiSchema.TaggedEnum({
  Show: { section: Section },
  SetOpen: { open: Schema.Boolean },
  SetHold: { hold: Schema.Boolean },
  SetD: { opacity: Schema.String, color: Schema.String, styleOn: Schema.Boolean },
  Settled: { open: Schema.Boolean },
})

const noWrites: Record<string, string> = {}
const wardProps = (label: string, opacity = "0", writes: Record<string, string> = noWrites) => ({
  label,
  opacity,
  writes,
})
const mountWrites = { opacity: "0.5", transform: "translateX(5px)", "--wardic-x": "7" }

const App = Html.component({
  name: "App",
  model: Schema.Struct({
    section: Section,
    open: Schema.Boolean,
    holdExit: Schema.Boolean,
    dOpacity: Schema.String,
    dColor: Schema.String,
    dStyleOn: Schema.Boolean,
  }),
  message: AppMessage,
}).make({
  init: () => ({
    section: "none" as Section,
    open: false,
    holdExit: false,
    dOpacity: "0",
    dColor: "green",
    dStyleOn: true,
  }),
  update: {
    Show: ($, { section }) => $.evolve({ section, open: false, holdExit: false }),
    SetOpen: ($, { open }) => {
      note("update", { msg: "SetOpen", open })
      return $.evolve({ open })
    },
    SetHold: ($, { hold }) => {
      note("update", { msg: "SetHold", hold })
      return $.evolve({ holdExit: hold })
    },
    SetD: ($, { color, opacity, styleOn }) => $.evolve({ dOpacity: opacity, dColor: color, dStyleOn: styleOn }),
    Settled: ($, { open }) => {
      note("dialog-settled", { open })
      return $.model
    },
  },
  view: (h, model) => {
    const dialogEmit = {
      RequestedOpen: () => AppMessage.SetOpen({ open: true }),
      RequestedClose: () => AppMessage.SetOpen({ open: false }),
      Settled: ({ open }: { readonly open: boolean }) => AppMessage.Settled({ open }),
    }
    switch (model.section) {
      case "none":
        return h.div.id("none")
      case "a":
        return h.div(
          Ward(h, {
            key: "a1",
            props: wardProps("a1"),
            view: (ward) =>
              Other(h, {
                key: "a1",
                props: { label: "a1" },
                // ward part applied last (outermost)
                view: (other) => ward.subject(other.panel(h.div.id("a1"))).children("a1"),
              }),
          }),
          Ward(h, {
            key: "a2",
            props: wardProps("a2"),
            view: (ward) =>
              Other(h, {
                key: "a2",
                props: { label: "a2" },
                // other part applied last (outermost)
                view: (other) => other.panel(ward.subject(h.div.id("a2"))).children("a2"),
              }),
          }),
        )
      case "b":
        return h.div(
          Ward(h, {
            key: "b1",
            props: wardProps("b1"),
            // consumer's onMount before the part
            view: (ward) =>
              ward.subject(h.div.id("b1").onMount(ConsumerMount({ label: "b1", writes: noWrites }))).children("b1"),
          }),
          Ward(h, {
            key: "b2",
            props: wardProps("b2"),
            // consumer's onMount after the part
            view: (ward) =>
              ward.subject(h.div.id("b2")).onMount(ConsumerMount({ label: "b2", writes: noWrites })).children("b2"),
          }),
          Ward(h, {
            key: "b3",
            props: wardProps("b3"),
            // a second onMount on the consumer's own builder: View.ts:1815
            view: (ward) => {
              const once = ward.subject(h.div.id("b3")).onMount(ConsumerMount({ label: "b3", writes: noWrites }))
              try {
                ;(once as any).onMount(ConsumerMount({ label: "b3-second", writes: noWrites }))
                note("b3-second-onMount", { threw: false })
              } catch (error) {
                note("b3-second-onMount", { threw: true, message: String((error as Error).message) })
              }
              return once.children("b3")
            },
          }),
        )
      case "c1":
      case "c2":
        return Ward(h, {
          key: model.section,
          props: wardProps(model.section),
          view: (ward) =>
            Dialog(h, {
              key: model.section,
              props: { open: model.open, holdExit: model.holdExit },
              onEmit: dialogEmit,
              view: (dialog) => {
                const content = [
                  dialog.title(h.h2).children("Title"),
                  dialog.close(h.button.id("c-close")).children("close"),
                ] as const
                const popup =
                  model.section === "c1"
                    ? ward.subject(dialog.popup(h.div.class("popup"))).children(...content)
                    : dialog.popup(ward.subject(h.div.class("popup"))).children(...content)
                return h.div(
                  dialog.trigger(h.button.id("c-trigger")).children("open"),
                  dialog.portal(h.div.id("c-portal"))?.children(popup),
                )
              },
            }),
        })
      case "d":
        return h.div(
          // d1: the consumer's style set BEFORE the ward part
          Ward(h, {
            key: "d1",
            props: wardProps("d1", model.dOpacity),
            view: (ward) => ward.subject(h.div.id("d1").style({ color: model.dColor })).children("d1"),
          }),
          // d2: the consumer's style set AFTER the ward part
          Ward(h, {
            key: "d2",
            props: wardProps("d2", model.dOpacity),
            view: (ward) => ward.subject(h.div.id("d2")).style({ color: model.dColor }).children("d2"),
          }),
          // d3: two parts' styles, ward's applied last
          Ward(h, {
            key: "d3",
            props: wardProps("d3", model.dOpacity),
            view: (ward) =>
              Other(h, {
                key: "d3",
                props: { label: "d3" },
                view: (other) => ward.subject(other.panel(h.div.id("d3"))).children("d3"),
              }),
          }),
          // d4: two parts' styles, other's applied last
          Ward(h, {
            key: "d4",
            props: wardProps("d4", model.dOpacity),
            view: (ward) =>
              Other(h, {
                key: "d4",
                props: { label: "d4" },
                view: (other) => other.panel(ward.subject(h.div.id("d4"))).children("d4"),
              }),
          }),
          // d6: the mount writes opacity/transform/--wardic-x; the ward's own style text changes later
          Ward(h, {
            key: "d6",
            props: wardProps("d6", model.dOpacity, mountWrites),
            view: (ward) => ward.subject(h.div.id("d6")).children("d6"),
          }),
          // d7: the mount writes; the consumer's style (after the part) replaces the ward's and changes later
          Ward(h, {
            key: "d7",
            props: wardProps("d7", "0", mountWrites),
            view: (ward) => ward.subject(h.div.id("d7")).style({ color: model.dColor }).children("d7"),
          }),
          // d8: the mount writes; the consumer removes the style attribute entirely later
          Ward(h, {
            key: "d8",
            props: wardProps("d8", "0", mountWrites),
            view: (ward) =>
              ward
                .subject(h.div.id("d8"))
                .attr("style", model.dStyleOn ? `color:${model.dColor}` : undefined)
                .children("d8"),
          }),
          // d9: the mount writes the SAME opacity as the view's ("0"); the view's opacity changes later
          Ward(h, {
            key: "d9",
            props: wardProps("d9", model.dOpacity, { opacity: "0" }),
            view: (ward) => ward.subject(h.div.id("d9")).children("d9"),
          }),
          // d10: the mount writes opacity 0.5, then removes it (removeProperty) 100 ms later; the
          // view's opacity changes after that
          Ward(h, {
            key: "d10",
            props: wardProps("d10", model.dOpacity, { opacity: "0.5", "release:opacity": "100" }),
            view: (ward) => ward.subject(h.div.id("d10")).children("d10"),
          }),
          // d5a/d5b: the merging part (`forward`), the consumer's style before / after it
          Ward(h, {
            key: "d5a",
            props: wardProps("d5a", model.dOpacity),
            view: (ward) => ward.subjectMerged(h.div.id("d5a").style({ color: model.dColor })).children("d5a"),
          }),
          Ward(h, {
            key: "d5b",
            props: wardProps("d5b", model.dOpacity),
            view: (ward) => ward.subjectMerged(h.div.id("d5b")).style({ color: model.dColor }).children("d5b"),
          }),
        )
      case "e1":
      case "e2":
      case "eThrow":
        return Ward(h, {
          key: model.section,
          props: wardProps(model.section),
          view: (ward) =>
            Dialog(h, {
              key: model.section,
              props: { open: model.open, modal: false },
              onEmit: dialogEmit,
              view: (dialog) => {
                const popup = dialog.popup(h.div.class("popup")).children(
                  dialog.title(h.h2).children("Title"),
                  dialog.close(h.button.id("e-close")).children("close"),
                )
                const trigger = dialog.trigger(h.button.id("e-trigger")).children("open")
                if (model.section === "e1") {
                  // consumer-side guard
                  const portal = dialog.portal(h.div.id("e-portal"))
                  return h.div(trigger, portal !== undefined && ward.subject(portal).children(popup))
                }
                if (model.section === "e2") {
                  // ward-side: a wrapped part that takes `undefined`
                  return h.div(trigger, ward.subjectMaybe(dialog.portal(h.div.id("e-portal")))?.children(popup))
                }
                // eThrow: the plain part given `undefined` (a non-null assertion past the type error)
                return h.div(trigger, ward.subject(dialog.portal(h.div.id("e-portal"))!).children(popup))
              },
            }),
        })
    }
  },
})

// ---------------------------------------------------------------------------

const app = document.getElementById("app")!

const describe = (raw: Element | null) => {
  if (raw === null) return null
  const node = raw as HTMLElement
  const mountedAs: Array<string> = []
  for (const [key, value] of nodes) if (value === node) mountedAs.push(key)
  return {
    tag: node.localName,
    id: node.id,
    role: node.getAttribute("role"),
    ward: node.getAttribute("data-ward"),
    other: node.getAttribute("data-other"),
    style: node.getAttribute("style"),
    connected: node.isConnected,
    mountedAs,
    dataOpen: node.hasAttribute("data-open"),
    dataClosed: node.hasAttribute("data-closed"),
    dataEnding: node.hasAttribute("data-ending-style"),
    inert: node.hasAttribute("inert"),
  }
}

w.__snap = (tag: string) =>
  note("snap", {
    tag,
    els: Array.from(app.querySelectorAll("[id], [data-ward], [role=dialog], [data-dialog-portal]"))
      .filter((el) => el.id !== "app")
      .map(describe),
    active: describe(document.activeElement),
    // node identity: is each node a mount was handed still the one in the document?
    mountedNodes: Array.from(nodes, ([key, node]) => ({ key, connected: (node as Element).isConnected })),
  })

const program = Effect.gen(function* () {
  const root = yield* BrowserHost.mountEffect(App, {}, app)
  w.__act = {
    show: (section: Section) => root.send(AppMessage.Show({ section })),
    open: (open: boolean) => root.send(AppMessage.SetOpen({ open })),
    hold: (hold: boolean) => root.send(AppMessage.SetHold({ hold })),
    setD: (opacity: string, color: string, styleOn: boolean) =>
      root.send(AppMessage.SetD({ opacity, color, styleOn })),
  }
  w.__ready = true
  return yield* Effect.never
}).pipe(Effect.scoped)

Effect.runFork(program)
