// The hooks' wards on a server, their look `DomWard.starting`'s (#1124's PR 4, Q4's step 5): what a ward core's
// ward runs in a browser renders there, as `wardWith`'s server ward wrote it.
//
// - HS1: a ward that drags renders its drag's defaults: `draggable="false"`, its axis's `touch-action` and no
//   text selection.
// - HS2: a ward whose own style sets an `animation` keeps it, and plays no Appear animation of its own.
// - HS3: a late chunk of the hooks' wards brings its own Appear rules, as a head patch that lands with it.
// - HS4: a presence's ward reads as the presence says in a server's markup, as in a browser as the page hydrates:
//   with no value, not shown and not mounted.
import { DomLive } from "@wardic/dom"
import { WardicProvider } from "@wardic/solid"
import { type JSX, renderToStream, renderToString } from "@solidjs/web"
import { createMemo, For, Loading, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { createPresence, createWard } from "../src/hooks/index.ts"
import { headCss, propertyOf, timing } from "./appear-markup.ts"
import { tagsOf } from "./ssr.ts"

/** A whole document with a head, as a start-mode app renders it. */
const document = (ui: () => JSX.Element): JSX.Element => (
  <html>
    <head>
      <title>t</title>
    </head>
    <body>{ui()}</body>
  </html>
)

const page = (ui: () => JSX.Element): string => renderToString(() => document(ui))

const stream = (ui: () => JSX.Element): Promise<ReadonlyArray<string>> => {
  const writes: Array<string> = []
  return new Promise((resolve) => {
    renderToStream(() => document(ui)).pipe({ write: (v) => void writes.push(v), end: () => resolve(writes) })
  })
}

const tag = (html: string, k: string) => tagsOf(html).find((t) => t.attrs["data-k"] === k)

/** The Appear `<style>`s a streamed write carries as head patches, each one's text. */
const appearPatches = (write: string): ReadonlyArray<string> =>
  [...write.matchAll(/\(_\$HY\.hp=_\$HY\.hp\|\|\{\}\)\["[^"]+"\]=(\[\[[\s\S]*?\]\]);/g)].flatMap((m) =>
    (JSON.parse(m[1]!) as ReadonlyArray<ReadonlyArray<unknown>>)
      .filter((patch) => patch[2] === "style" && Object.hasOwn((patch[3] ?? {}) as object, "data-wardic-appear"))
      .map((patch) => String(patch[4])),
  )

describe("the hooks' wards on a server (#1124's PR 4, step 5)", () => {
  it("HS1: a ward that drags renders its drag's defaults", () => {
    const html = page(() => {
      const piece = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, drag: "x" })
      return <div data-k="piece" {...piece} />
    })
    const piece = tag(html, "piece")
    expect(piece?.attrs.draggable, "no native drag").toBe("false")
    expect(piece?.style["touch-action"], "its axis's").toBe("pan-y")
    expect(piece?.style["user-select"], "no text selection").toBe("none")
  })

  it("HS2: a ward whose own style sets an animation keeps it, with no Appear animation of its own", () => {
    const html = page(() => {
      const spinning = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, style: { animation: "spin 1s linear infinite" } })
      const plain = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
      return (
        <section>
          <div data-k="spinning" {...spinning} />
          <div data-k="plain" {...plain} />
        </section>
      )
    })
    expect(tag(html, "spinning")?.style.animation, "its own").toBe("spin 1s linear infinite")
    expect(tag(html, "spinning")?.style.opacity, "at its Starting style").toBe("0")
    const plain = propertyOf(tag(html, "plain")?.style.animation)
    expect(plain, "one beside it plays its own").not.toBe("")
    expect([...new Set(headCss(html).match(/--wardic-a\d+/g))], "the head's rules, the plain one's alone").toEqual([plain])
  })

  it("HS3: a late chunk of the hooks' wards brings its own Appear rules", async () => {
    const Card = (props: { readonly k: string }): JSX.Element => {
      const card = createWard({ initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 } })
      return <aside data-k={props.k} {...card} />
    }
    const writes = await stream(() => {
      const data = createMemo(async () => {
        await new Promise((r) => setTimeout(r, 20))
        return ["a", "b"]
      })
      return (
        <WardicProvider env={DomLive}>
          <Loading fallback={<p>loading</p>}>
            <For each={data()}>{(k) => <Card k={k} />}</For>
          </Loading>
        </WardicProvider>
      )
    })
    expect(headCss(writes[0]!), "none in the shell's head").toBe("")
    const chunk = writes.slice(1).find((w) => w.includes('data-k="a"'))!
    const patches = appearPatches(chunk).filter((css) => css !== "")
    expect(patches, "one style with the chunk's rules").toHaveLength(1)
    for (const k of ["a", "b"]) {
      const aside = tagsOf(chunk).find((t) => t.attrs["data-k"] === k)
      expect(timing(patches[0]!, propertyOf(aside?.style.animation)).normal, k).not.toBe("")
    }
  })

  it("HS4: a presence's ward reads as the presence says: with no value, not shown and not mounted", () => {
    const html = page(() => {
      const panel = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
      const shown = createPresence(panel, () => undefined as string | undefined)
      const there = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
      const value = createPresence(there, () => "a")
      return (
        <section>
          <p data-k="reads" data-shown={panel.shown()} data-mounted={panel.mounted()} data-there={there.shown()} />
          <Show when={shown()}>{(name) => <div data-k={`panel-${name()}`} {...panel} />}</Show>
          <Show when={value()}>{(name) => <div data-k={`there-${name()}`} {...there} />}</Show>
        </section>
      )
    })
    const reads = tag(html, "reads")
    expect(Object.keys(reads?.attrs ?? {}), "with no value: neither").not.toEqual(expect.arrayContaining(["data-shown"]))
    expect(Object.keys(reads?.attrs ?? {})).not.toEqual(expect.arrayContaining(["data-mounted"]))
    expect(reads?.attrs["data-there"], "one whose value is there is shown").toBe("")
    expect(tag(html, "there-a"), "and rendered").toBeDefined()
  })
})
