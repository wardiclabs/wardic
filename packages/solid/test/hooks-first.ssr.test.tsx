// The hooks-first probe on a server (probe: hooks-first): a page with no `<WardicProvider>`, set up by
// `makeWard`, its wards made of parts. The two risks removing the provider brings, which a demo
// alone wouldn't catch:
//
// - HF1: two renders in flight at once keep their Appear animations apart: each one's head holds its
//   own rules alone, and each counts its slots from its own start.
// - HF2: a ward under a `<Loading>` still waiting on data, the first ward its render makes, doesn't
//   hold back the shell's rules: the shell's first write carries the head's `<style>`, with the rule
//   of an element outside the boundary.
// - HF3: what a ward made of parts renders: its parts joined into one Starting style, a `show` ward
//   not shown hidden at its `initial`, and a follower at its leader's `initial` name, keeping its own
//   gesture's name.
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import { type JSX, renderToStream, renderToString } from "@solidjs/web"
import { type Accessor, createMemo, Loading } from "solid-js"
import { describe, expect, it } from "vitest"
import { makeWard } from "../src/hooks/index.ts"
import { headCss, propertyOf, timing } from "./appear-markup.ts"
import { tagsOf } from "./ssr.ts"

const { createWard } = makeWard({ env: DomLive, features: domAnimation })

/** A whole document with a head, as a start-mode app renders it: no provider. */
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

/** A value an async memo gives after `ms`, read under `<Loading>`. */
const after = <A,>(ms: number, value: A) =>
  createMemo(async () => {
    await new Promise((r) => setTimeout(r, ms))
    return value
  })

const Rise = (props: { readonly k: string; readonly text?: Accessor<string> }) => {
  const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } }, { initial: { y: 20 }, animate: { y: 0 } })
  return (
    <div data-k={props.k} {...card}>
      {props.text?.()}
    </div>
  )
}

const Slide = (props: { readonly k: string; readonly text?: Accessor<string> }) => {
  const card = createWard({ initial: { opacity: 0, x: -40 }, animate: { opacity: 1, x: 0 } })
  return (
    <p data-k={props.k} {...card}>
      {props.text?.()}
    </p>
  )
}

const tag = (html: string, k: string) => tagsOf(html).find((t) => t.attrs["data-k"] === k)

describe("the hooks-first probe on a server: no provider (probe: hooks-first)", () => {
  it("HF1: two renders at once keep their Appear animations apart", async () => {
    const [a, b] = await Promise.all([
      stream(() => {
        const late = after(40, "a")
        return (
          <>
            <Rise k="rise" />
            <Loading fallback={<i>loading</i>}>
              <Rise k="late" text={late} />
            </Loading>
          </>
        )
      }),
      stream(() => {
        const late = after(20, "b")
        return (
          <>
            <Slide k="slide" />
            <Loading fallback={<i>loading</i>}>
              <Slide k="late" text={late} />
            </Loading>
          </>
        )
      }),
    ])
    const all = (writes: ReadonlyArray<string>) => writes.join("")
    const riseCss = headCss(a[0]!)
    const slideCss = headCss(b[0]!)
    expect(riseCss, "the first render's head has its own rule").toContain("translateY(20px)")
    expect(all(a), "and none of the second's, in any write").not.toContain("translateX(-40px)")
    expect(slideCss, "the second render's head has its own rule").toContain("translateX(-40px)")
    expect(all(b), "and none of the first's, in any write").not.toContain("translateY(20px)")
    const riseSlot = propertyOf(tag(a[0]!, "rise")?.style.animation)
    const slideSlot = propertyOf(tag(b[0]!, "slide")?.style.animation)
    expect(riseSlot).toMatch(/^--wardic-a\d+$/)
    expect(slideSlot, "each render counts its slots from its own start").toBe(riseSlot)
    expect(timing(riseCss, riseSlot).normal).not.toBe("")
    expect(timing(slideCss, slideSlot).normal).not.toBe("")
  })

  it("HF2: a ward under a pending <Loading>, the render's first, doesn't hold back the shell's rules", async () => {
    const writes = await stream(() => {
      const late = after(300, "late")
      return (
        <>
          <Loading fallback={<i>loading</i>}>
            <Slide k="pending" text={late} />
          </Loading>
          <Rise k="shell" />
        </>
      )
    })
    const shell = writes[0]!
    expect(shell, "the shell went out before the data").not.toContain("late</p>")
    const slot = propertyOf(tag(shell, "shell")?.style.animation)
    expect(slot).toMatch(/^--wardic-a\d+$/)
    const css = headCss(shell)
    expect(css, "the shell's first write carries the head's <style>").not.toBe("")
    expect(timing(css, slot).normal, "with the shell element's rule").not.toBe("")
  })

  it("HF3: a ward made of parts renders its joined Starting style, a hidden `show`, and a follower's", () => {
    const Card = () => {
      const card = createWard({ initial: "rest", animate: "rest", whileHover: "hover", variants: { rest: { opacity: 0.5 }, hover: { opacity: 1 } } })
      const cover = createWard({ follow: card, variants: { rest: { scale: 0.8 }, hover: { scale: 1 }, pressed: { scale: 0.7 } }, whileTap: "pressed" })
      const panel = createWard({ show: () => false, initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 } })
      // A leader that only names its variants, with none of its own: its follower joins it all the same.
      const back = createWard({ initial: "away", animate: "away", whileHover: "near" })
      const arrow = createWard({ follow: back, variants: { away: { x: 6 }, near: { x: 0 } } })
      return (
        <article data-k="card" {...card}>
          <img data-k="cover" {...cover} />
          <aside data-k="panel" {...panel} />
          <a data-k="back" {...back}>
            <span data-k="arrow" {...arrow} />
          </a>
        </article>
      )
    }
    const html = page(() => <Card />)
    expect(tag(html, "card")?.style.opacity).toBe("0.5")
    expect(tag(html, "cover")?.style.transform, "the follower starts at its leader's `initial` name, though it names its own gesture").toBe("scale(0.8)")
    const panel = tag(html, "panel")
    expect(panel?.style.display, "a `show` ward not shown is hidden").toBe("none")
    expect(panel?.style.opacity, "at its `initial`").toBe("0")
    expect(panel?.style.animation ?? "", "with no entrance to play").toBe("")
    expect(tag(html, "arrow")?.style.transform, "a follower of a leader that only names").toBe("translateX(6px)")
  })
})
