// Appear animations, the Solid binding's server half (#48, ADR-0044): an element whose whole mount
// animation the server knows plays it in CSS from first paint; the provider writes every rule and
// timing into a `<style>` in the head once the render is done.
//
// - AR1: a qualifying element gets `animation: var(--wardic-aN)`, and the head its rule and timing.
// - AR2: the provider's `appear={false}` and an element's own turn it off; so does `initial={false}`.
// - AR3: an element the server can't play keeps its Starting style alone: an animate-only key, a
//   value the DOM reads (`auto`, `var()`), an easing with no name, its own `animation`, a length in
//   two units.
// - AR4: reduced motion: `"user"` adds the reduced rules under the media query; `"always"` and
//   `"never"` write one set.
// - AR5: a Variant child's stagger: `delayChildren` plus its place, in render order, by `from` and
//   `staggerDirection`, as the client works it out.
// - AR6: `when`: a child starts once its parent settles; a parent once its last child does; a start
//   that depends on an element with no rule has none.
// - AR7: a forever-repeating tween: an `infinite` cycle, its own delay in `animation-delay`; one with
//   no `type` is a tween too (ADR-0051).
// - AR8: the markup's hydration keys are the same with or without it.
// - AR18 (#357): with no transition, a key samples the DOM's Default transition: an opacity's 0.3 s ease.
// - AR9: a render with no `</head>` drops the style, and its elements keep their Starting style.
// - AR10: a component wrap passes its `animation` through `style`.
// - AR11: a spec's key doesn't hang on its keys' order; an easing with no name gives none.
// - AR12 (#245): an svg-inner element's attributes play as CSS; a group whose rules write SVG
//   geometry is defined, whole, under one `@supports`, its reduced block too; one that writes none
//   isn't; `width` still keeps its Starting style.
// - AR14 (#245): a stream's late chunk brings its own rules: one keyless `<style>` after its first
//   root, with the rules the head didn't send and the chunk's slots; a late Variant child of a
//   group the shell led is timed as a fresh mount (stagger among the late ones); a group led in
//   the chunk as in the shell; the head holds none of the chunk's slots.
// - AR13 (#245, #363): a layout node plays, drawn through its projection at rest as the client draws
//   it: its Starting style and its rule draw its own `x` and `y` on the projection's translate, with
//   its rotate and opacity, and its rule is named apart from a plain element's.
// - AR15 (#277): a target's own transition times its Appear animation: an `animate` map's, and a
//   dynamic variant's resolved with `custom` (its delay from the item's index, held in its rule).
// - AR20 (#359): a spring set by time plays for its duration: a duration spring's rule ends at it.
// - AR16 (#301): a transition's entries time each key in the rule: a fast `opacity` entry lands a
//   fifth of the way through a rule the slow own fields set the length of.
// - AR17 (#301): a value's own transition beside a forever repeat has no rule, as one CSS cycle can't
//   hold both: an entry that repeats under own fields that don't, and own fields that repeat beside
//   an entry that doesn't, or beside `default` driving every key. A `layout` entry alone leaves the
//   cycle playing.
// - AR22 (#429): Keyframes play on the server: the rule goes through every stop, a first `null` one
//   from `initial`; Keyframes whose last stop is `initial`'s still play, and two that differ only in
//   their middle stop get two rules; an `initial` with Keyframes renders its first stop, and
//   `initial={false}` the last of `animate`'s, with no rule.
// - AR21 (#448): a key already at its target, coerced to its shape, is left out of the rule, as the
//   client starts it no leg: one at `1` beside a key that moves, `"0px"` against `0`, and an `auto` the
//   DOM would read, which no longer stops the rule. An element whose every key is there has none.
// - AR23 (#434): a `WardicConfig`'s transition times the rule of an element with none of its own;
//   one with its own keeps it, and an inner config with `inherit: true` lays its delay over it.
// - AR24 (#434): an element under a `WardicConfig`'s `reducedMotion` renders as a page with that setting
//   at its provider would: "always" its reduced play alone, "never" its normal one alone, and "user"
//   both, the reduced under the media query, which a provider's "never" then writes for it alone.
// - AR26 (#468): under a `WardicConfig`'s `skipAnimations`, or its transition's own, an element's rule is
//   0 s, holding its end from first paint, with no reduced play under the media query, a forever-repeating
//   one too; beside it, outside, its own timing.
// - AR27 (#468): a skipped Variant child holds no stagger, and waits no time for its skipped parent's
//   `when: "beforeChildren"`.
// - AR28 (#436): a `delayChildren: stagger()` times each Variant child's rule by its index.
// - AR29 (#438): an entrance on a `transition.path`: its rule follows the curve, `y` off 0 midway, and
//   ends on its target; two paths name two rules.
// - AR30 (#585): the provider's `appear="explain"` says, at Warning, why each element that doesn't play
//   waits for the JavaScript, naming its tag and keys; `true`, or no `appear`, says nothing.
// - AR31 (#618, P1): the provider's `nonce`: the head's `<style>` carries it (a late chunk's, dom's
//   `Appear.chunkStyle`, in `dom/test/appear.node.test.ts`).
// - AR32 (#1004): a transform key already at its target, beside one that moves, is held in every stop of the
//   rule at its value, as the client writes it beside the moving ones: the rule's `transform` replaces the
//   element's whole, so one left out jumped while the CSS played. A layout node's and a templated element's
//   rule writes a transform in every stop, so theirs are held beside any moving key.
// - AR33 (#1018): a key at its target that its transition gives a velocity is kicked, as the client kicks it,
//   unless the mount starts at its `animate`: a spring's out and back, an inertia's gliding to its bound. A
//   string isn't kicked: an `auto` at its target is left out, as before, and its element's fade plays.
// - AR34 (#1019): a Path's axis the target leaves still goes along it from its own value, as the client's does
//   (`withPathAxes`): x at 10 starts and ends at 10, bent off it midway, where it ran from 0 to 0. One that
//   isn't a number takes no path, as on the client: `var()` x held, y straight.
// - AR35 (#1022): a transform key only `initial` sets is held in every stop where `initial` put it, as the
//   client keeps it; one with a property of its own is left to the inline style, as before.
// - AR25 (#434): a Variant child that follows the user waits, in its reduced timing too, for a parent
//   under a config's "never" to settle as that parent plays: its move, not a snap.
import { DomLive } from "@wardic/dom"
import * as Appear from "@wardic/dom/Appear"
import * as Easing from "@wardic/core/Easing"
import { arc, createWard, stagger, wardic, WardicConfig, WardicProvider, type WardicTransition, type WardicVariants } from "@wardic/solid/v1"
import { createResource, For, type JSX, Suspense } from "solid-js"
import { renderToStream, renderToString } from "solid-js/web"
import { describe, expect, it } from "vitest"
import { animationOf, delayOf, headCss, propertyOf, said, stopsOf, timing, xIn } from "../appear-markup.ts"
import { tagsOf } from "./ssr-helpers.ts"
import * as AppearAnimations from "@wardic/dom/unstable/AppearAnimations"
import * as Option from "effect/Option"

/** A whole document with a head, as SolidStart renders it, and `ui` under a provider. */
const page = (ui: () => JSX.Element, provider: { readonly appear?: boolean | "explain"; readonly reducedMotion?: "user" | "always" | "never"; readonly nonce?: string } = {}): string =>
  renderToString(() => (
    <html>
      <head>
        <title>t</title>
      </head>
      <body>
        <WardicProvider env={DomLive} {...provider}>
          {ui()}
        </WardicProvider>
      </body>
    </html>
  ))

const rise = { initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 } } as const

describe("Appear animations on a server (#48, ADR-0044)", () => {
  it("AR1: a qualifying element gets animation: var(--wardic-aN), and the head its rule and timing", () => {
    const html = page(() => <wardic.div {...rise} />)
    const div = tagsOf(html).find((t) => t.name === "div")
    expect(div?.style.opacity, "its Starting style stays").toBe("0")
    const property = propertyOf(div?.style.animation)
    expect(property).toMatch(/^--wardic-a\d+$/)
    const css = headCss(html)
    const animation = timing(css, property).normal
    const name = animation.split(" ")[0]!
    expect(name.startsWith(Appear.PREFIX)).toBe(true)
    expect(css).toContain(`@keyframes ${name}{0%{transform:translateY(20px);opacity:0}`)
    expect(animation).toMatch(new RegExp(`^${name} [\\d.]+s linear 0s 1 forwards$`))
    expect(html.indexOf("<style data-wardic-appear"), "in the head").toBeLessThan(html.indexOf("</head>"))
  })

  it("AR2: the provider's appear={false} and an element's own turn it off; so does initial={false}", () => {
    const off = page(() => <wardic.div {...rise} />, { appear: false })
    expect(headCss(off)).toBe("")
    expect(tagsOf(off).find((t) => t.name === "div")?.style.animation).toBeUndefined()
    const html = page(() => (
      <>
        <wardic.div {...rise} appear={false} />
        <wardic.div initial={false} animate={{ opacity: 1 }} />
        <wardic.div {...rise} />
      </>
    ))
    const divs = tagsOf(html).filter((t) => t.name === "div")
    expect(divs.map((d) => d.style.animation === undefined)).toEqual([true, true, false])
  })

  it("AR3: an element the server can't play keeps its Starting style alone", () => {
    const anonymous = (t: number) => t * t
    const own = { animation: "spin 1s infinite" }
    const html = page(() => (
      <>
        <wardic.div initial={{ opacity: 0 }} animate={{ opacity: 1, color: "red" }} />
        <wardic.div initial={{ height: "0px" }} animate={{ height: "auto" }} />
        <wardic.div initial={{ color: "red" }} animate={{ color: "var(--brand)" }} />
        <wardic.div {...rise} transition={{ type: "tween", ease: anonymous }} />
        <wardic.div {...rise} style={own} />
        <wardic.div {...rise} transition={{ type: "tween", ease: Easing.cubicBezier(0.4, 0, 0.2, 1) }} />
        <wardic.div initial={{ width: "10px" }} animate={{ width: "50%" }} />
        <wardic.div {...rise} style="color: red; animation: spin 1s infinite" />
        <wardic.div initial={{ "background-color": "#000" }} animate={{ "background-color": "#fff" }} />
      </>
    ))
    const divs = tagsOf(html).filter((t) => t.name === "div")
    const css = headCss(html)
    const plays = divs.map((d) => timing(css, propertyOf(d.style.animation)).normal !== "")
    // The last, a colour pair, plays: its digits aren't two units.
    expect(plays).toEqual([false, false, false, false, false, true, false, false, true])
    expect(divs[4]?.style.animation, "its own animation stays").toBe("spin 1s infinite")
    expect(divs[7]?.style.animation, "a CSS-text style's own too").toBe("spin 1s infinite")
    // Only the two that play have their timing in the head: an element ruled out leaves its slot undefined.
    expect(css.split("@media")[0]!.match(/--wardic-a\d+:/g), css).toHaveLength(2)
  })

  it("AR4: reduced motion: user adds the reduced rules under the media query; always and never write one set", () => {
    const at = (reducedMotion: "user" | "always" | "never") => {
      const html = page(() => <wardic.div {...rise} />, { reducedMotion })
      const div = tagsOf(html).find((t) => t.name === "div")
      return timing(headCss(html), propertyOf(div?.style.animation))
    }
    const user = at("user")
    expect(user.normal).not.toBe("")
    expect(user.reduced).not.toBe("")
    expect(user.reduced.split(" ")[0], "a rule of its own: y snapped").not.toBe(user.normal.split(" ")[0])
    const always = at("always")
    expect(always.reduced).toBe("")
    expect(always.normal.split(" ")[0]).toBe(user.reduced.split(" ")[0])
    const never = at("never")
    expect(never.reduced).toBe("")
    expect(never.normal.split(" ")[0]).toBe(user.normal.split(" ")[0])
  })

  it("AR5: a Variant child's stagger: delayChildren plus its place, by from and staggerDirection", () => {
    const variants = { hidden: { opacity: 0 }, shown: { opacity: 1 } }
    const delays = (transition: WardicTransition) => {
      const html = page(() => (
        <wardic.ul initial="hidden" animate="shown" variants={variants} transition={transition}>
          <wardic.li variants={variants} />
          <wardic.li variants={variants} />
          <wardic.li variants={variants} />
        </wardic.ul>
      ))
      const css = headCss(html)
      return tagsOf(html).filter((t) => t.name === "li").map((li) => delayOf(timing(css, propertyOf(li.style.animation)).normal))
    }
    expect(delays({ staggerChildren: 0.1, delayChildren: 0.05 })).toEqual([0.05, 0.15, 0.25])
    expect(delays({ staggerChildren: 0.1, from: "last" })).toEqual([0.2, 0.1, 0])
    expect(delays({ staggerChildren: 0.1, staggerDirection: -1 })).toEqual([0.2, 0.1, 0])
    expect(delays({ staggerChildren: 0.1, from: "center" })).toEqual([0.1, 0, 0.1])
  })

  it("AR6: when: a child starts once its parent settles, a parent once its last child does", () => {
    const variants = { hidden: { opacity: 0 }, shown: { opacity: 1 } }
    const tween = { type: "tween", duration: 0.5 } as const
    const run = (when: "beforeChildren" | "afterChildren", childAppear = true) => {
      const html = page(() => (
        <wardic.section initial="hidden" animate="shown" variants={variants} transition={{ ...tween, when, staggerChildren: 0.1 }}>
          <wardic.p variants={variants} transition={tween} />
          <wardic.p variants={variants} transition={tween} appear={childAppear} />
        </wardic.section>
      ))
      const css = headCss(html)
      const [section, ...ps] = tagsOf(html).filter((t) => t.name === "section" || t.name === "p")
      return {
        parent: timing(css, propertyOf(section?.style.animation)).normal,
        children: ps.map((p) => timing(css, propertyOf(p.style.animation)).normal),
      }
    }
    const before = run("beforeChildren")
    expect(delayOf(before.parent)).toBe(0)
    // The parent's 0.5 s tween settles a 60 Hz frame after it arrives, as the client's does.
    expect(before.children.map(delayOf).map((d) => Math.round(d * 1000) / 1000)).toEqual([0.517, 0.617])
    const after = run("afterChildren")
    expect(after.children.map(delayOf)).toEqual([0, 0.1])
    expect(Math.round(delayOf(after.parent) * 1000) / 1000, "after the last child settles").toBe(0.617)
    const held = run("afterChildren", false)
    expect(held.parent, "a child with no rule: the parent has none either").toBe("")
  })

  it("AR7: a forever-repeating tween plays an infinite cycle, its own delay in animation-delay", () => {
    const html = page(() => (
      <wardic.div initial={{ rotate: 0 }} animate={{ rotate: 360 }} transition={{ type: "tween", duration: 1, repeat: Number.POSITIVE_INFINITY, delay: 0.3 }} />
    ))
    const div = tagsOf(html).find((t) => t.name === "div")
    const animation = timing(headCss(html), propertyOf(div?.style.animation)).normal
    expect(animation).toMatch(/ 2s linear 0\.3s infinite forwards$/)
    // No `type`: a repeat makes it a tween (ADR-0051), so it repeats for ever too.
    const untyped = page(() => <wardic.div initial={{ rotate: 0 }} animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Number.POSITIVE_INFINITY, delay: 0.3 }} />)
    const spin = tagsOf(untyped).find((t) => t.name === "div")
    expect(timing(headCss(untyped), propertyOf(spin?.style.animation)).normal).toMatch(/ 2s linear 0\.3s infinite forwards$/)
  })

  it("AR18: with no transition, each key samples the DOM's Default transition (ADR-0051)", () => {
    const html = page(() => <wardic.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} />)
    const animation = timing(headCss(html), propertyOf(tagsOf(html).find((t) => t.name === "div")?.style.animation)).normal
    expect(animation, "an opacity's 0.3 s ease, as the client runs it").toMatch(/ 0\.3s linear 0s 1 forwards$/)
  })

  it("AR8: the markup's hydration keys are the same with or without it", () => {
    const ui = () => (
      <wardic.ul initial="hidden" animate="shown" variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }}>
        <wardic.li variants={{ hidden: { x: -10 }, shown: { x: 0 } }} />
        <wardic.li variants={{ hidden: { x: -10 }, shown: { x: 0 } }} />
      </wardic.ul>
    )
    const keys = (html: string) => [...html.matchAll(/data-hk="([^"]+)"/g)].map((m) => m[1])
    expect(keys(page(ui))).toEqual(keys(page(ui, { appear: false })))
  })

  it("AR9: a render with no </head> drops the style; its elements keep their Starting style", () => {
    const html = renderToString(() => (
      <WardicProvider env={DomLive}>
        <wardic.div {...rise} />
      </WardicProvider>
    ))
    expect(headCss(html)).toBe("")
    expect(tagsOf(html)[0]?.style.animation, "an undefined custom property: no animation plays").toMatch(/^var\(--wardic-a\d+\)$/)
  })

  it("AR11: a spec's key: the same whatever its keys' order; none for an easing with no name", () => {
    const at = (from: Record<string, number>, to: Record<string, number>, ease: (t: number) => number = Easing.linear) =>
      AppearAnimations.keyOf({ tag: "div", from, to, transition: { type: "tween", duration: 0.3, ease }, reduced: false, layout: false })
    expect(at({ opacity: 0, y: 20 }, { opacity: 1, y: 0 })).toEqual(at({ y: 20, opacity: 0 }, { y: 0, opacity: 1 }))
    expect(Option.isSome(at({ x: 0 }, { x: 1 }, Easing.easeOutCubic))).toBe(true)
    expect(Option.isNone(at({ x: 0 }, { x: 1 }, (t) => t * t))).toBe(true)
  })

  it("AR10: a component wrap and a createWard spread pass their animation through style", () => {
    const Card = (p: { readonly ref?: (el: HTMLElement) => void; readonly style?: JSX.CSSProperties }) => <article ref={p.ref} style={p.style} />
    const WCard = wardic.create(Card)
    const Spread = () => {
      const ward = createWard(rise)
      return <aside {...ward()} />
    }
    const html = page(() => (
      <>
        <WCard {...rise} />
        <Spread />
      </>
    ))
    const css = headCss(html)
    for (const name of ["article", "aside"]) {
      const tag = tagsOf(html).find((t) => t.name === name)
      expect(timing(css, propertyOf(tag?.style.animation)).normal, name).not.toBe("")
    }
  })

  it("AR12: SVG attributes play as CSS; a group writing geometry is defined whole under one @supports (#245)", () => {
    const html = page(() => (
      <svg>
        <wardic.g initial="hidden" animate="shown" variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }} transition={{ staggerChildren: 0.1 }}>
          <wardic.circle variants={{ hidden: { cx: 0, r: 4 }, shown: { cx: 50, r: 20 } }} />
          <wardic.path d="M0 0L10 10" variants={{ hidden: { pathLength: 0 }, shown: { pathLength: 1 } }} />
        </wardic.g>
        <wardic.rect width={10} height={10} initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
        <wardic.rect data-k="sized" width={0} height={10} initial={{ width: "0px" }} animate={{ width: "10px" }} />
      </svg>
    ))
    const css = headCss(html)
    const tag = (name: string) => tagsOf(html).find((t) => t.name === name)
    const property = (name: string) => propertyOf(tag(name)?.style.animation)
    const circle = tag("circle")
    expect(circle?.attrs.cx, "its Starting style stays an attribute").toBe("0")
    expect(circle?.attrs.r).toBe("4")
    expect(css).toMatch(/@keyframes wardic-\w+\{0%\{cx:0px;r:4px\}/)
    expect(css).toMatch(/@keyframes wardic-\w+\{0%\{stroke-dasharray:0 1;stroke-dashoffset:0\}/)
    // The group, the circle's leader and the path beside it too, under the circle's condition.
    const [plain, media = ""] = css.split("@media (prefers-reduced-motion: reduce)")
    const guarded = (text: string) => /@supports \(cx:0px\) and \(r:0px\)\{:root\{([^}]*)\}\}/.exec(text)?.[1] ?? ""
    for (const name of ["g", "circle", "path"]) {
      expect(property(name), name).not.toBe("")
      expect(guarded(plain!), name).toContain(`${property(name)}:`)
      expect(guarded(media), `${name} reduced`).toContain(`${property(name)}:`)
    }
    // The rect writes no geometry: defined with no condition.
    const rect = tagsOf(html).find((t) => t.name === "rect" && t.attrs["data-k"] === undefined)
    const rectProperty = propertyOf(rect?.style.animation)
    expect(rectProperty).not.toBe("")
    expect(guarded(plain!)).not.toContain(rectProperty)
    expect(/(?:^|\})(:root\{[^}]*\})/.exec(plain!)?.[1]).toContain(`${rectProperty}:`)
    // `width` can't be guarded: the rect keeps its Starting style.
    const sized = tagsOf(html).find((t) => t.attrs["data-k"] === "sized")
    expect(timing(css, propertyOf(sized?.style.animation)).normal).toBe("")
  })

  it("AR13: a layout node plays, drawn through its projection at rest, its own translate on top (#245, #363)", () => {
    const entrance = { initial: { opacity: 0, y: 40, rotate: 10 }, animate: { opacity: 1, y: 0, rotate: 0 } } as const
    const Card = (p: { readonly ref?: (el: HTMLElement) => void; readonly style?: JSX.CSSProperties }) => <article ref={p.ref} style={p.style} />
    const WCard = wardic.create(Card)
    const html = page(() => (
      <>
        <WCard layout {...entrance} />
        <wardic.div data-k="layout" layout {...entrance} />
        <wardic.div data-k="shared" layoutId="card" {...entrance} />
        <wardic.div data-k="plain" {...entrance} />
        <wardic.div data-k="slide" layout initial={{ x: -30 }} animate={{ x: 0 }} />
      </>
    ))
    const css = headCss(html)
    const div = (k: string) => tagsOf(html).find((t) => t.attrs["data-k"] === k)
    const ruleOf = (k: string) => {
      const name = timing(css, propertyOf(div(k)?.style.animation)).normal.split(" ")[0]!
      return { name, body: new RegExp(`@keyframes ${name}\\{(.*?\\})\\}`).exec(css)?.[1] ?? "" }
    }
    // The Starting style: its own y on its projection at rest, the rotate and opacity, as the client's
    // first commit draws it (#363).
    for (const k of ["layout", "shared"]) {
      expect(div(k)?.style.transform, k).toBe("translate3d(0px, 40px, 0px) rotate(10deg)")
      expect(div(k)?.style.opacity, k).toBe("0")
    }
    expect(div("plain")?.style.transform).toBe("translateY(40px) rotate(10deg)")
    const article = tagsOf(html).find((t) => t.name === "article")
    expect(article?.style.transform, "a component wrap's too").toBe("translate3d(0px, 40px, 0px) rotate(10deg)")
    const wrapName = timing(css, propertyOf(article?.style.animation)).normal.split(" ")[0]!
    expect(new RegExp(`@keyframes ${wrapName}\\{(.*?\\})\\}`).exec(css)?.[1], "its rule draws the same").toBe(ruleOf("layout").body)
    // Its rule: the same, every stop.
    const layout = ruleOf("layout")
    expect(layout.body.startsWith("0%{transform:translate3d(0px, 40px, 0px) rotate(10deg);opacity:0}"), layout.body).toBe(true)
    expect(ruleOf("shared").name, "a layoutId node's too").toBe(layout.name)
    const plain = ruleOf("plain")
    expect(plain.body.startsWith("0%{transform:translateY(40px) rotate(10deg);opacity:0}"), plain.body).toBe(true)
    expect(plain.name, "named apart: the client's spec names it the same").not.toBe(layout.name)
    // Only its own x animating: it slides, as the client draws it (#363).
    expect(div("slide")?.style.transform).toBe("translate3d(-30px, 0px, 0px)")
    expect(ruleOf("slide").body.startsWith("0%{transform:translate3d(-30px, 0px, 0px)}"), ruleOf("slide").body).toBe(true)
    expect(ruleOf("slide").body, "it slides home").toContain("100%{transform:none}")
  })

  it("AR14: a stream's late chunk brings its own rules, after its first root, keyless (#245)", async () => {
    const items = { hidden: { opacity: 0, y: 20 }, shown: { opacity: 1, y: 0 } }
    const writes: Array<string> = []
    // Each late part resolves once the write before it is out, not on a timer: a part ready before
    // the shell is written goes into the shell, as on a slow runner's cold first render (#460).
    const waits: Array<{ readonly out: (w: string) => boolean; readonly go: () => void }> = []
    const written = (out: (w: string) => boolean): Promise<void> => new Promise((go) => void waits.push({ out, go }))
    const write = (w: string): void => {
      writes.push(w)
      waits.filter((x) => x.out(w)).forEach((x) => x.go())
    }
    await new Promise<void>((resolve) => {
      renderToStream(() => {
        const [data] = createResource(() => written(() => true).then(() => [0, 1, 2]))
        const [later] = createResource(() => written((w) => w.includes('data-k="late0"')).then(() => "later"))
        return (
          <html>
            <head>
              <title>t</title>
            </head>
            <body>
              <WardicProvider env={DomLive}>
                <wardic.h1 data-k="title" {...rise} />
                <wardic.ul
                  data-k="list"
                  initial="hidden"
                  animate="shown"
                  variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }}
                  transition={{ type: "tween", duration: 0.3, staggerChildren: 0.1, when: "beforeChildren" }}
                >
                  <wardic.li data-k="shell" variants={items} />
                  <Suspense fallback={<li>loading</li>}>
                    <For each={data()}>{(i) => <wardic.li data-k={`late${i}`} variants={items} />}</For>
                    <wardic.h1 data-k="late-title" {...rise} />
                    <wardic.ol initial="hidden" animate="shown" variants={{ hidden: {}, shown: {} }} transition={{ staggerChildren: 0.05 }}>
                      <For each={[0, 1]}>
                        {(i) => (
                          <div>
                            <wardic.li data-k={`own${i}`} variants={items} />
                          </div>
                        )}
                      </For>
                    </wardic.ol>
                  </Suspense>
                </wardic.ul>
                <Suspense fallback={<p>loading</p>}>
                  <wardic.p data-k="second" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
                    {later()}
                  </wardic.p>
                </Suspense>
              </WardicProvider>
            </body>
          </html>
        )
      }).pipe({ write, end: () => resolve() } as unknown as { write: (v: string) => void; end: () => void })
    })
    const shell = writes[0]!
    const chunks = writes.slice(1).filter((w) => w.includes("<template"))
    expect(chunks, "two chunks, one a boundary").toHaveLength(2)
    const chunk = chunks.find((w) => w.includes('data-k="late0"'))!
    // The later chunk has its own style: its element is its root too.
    const second = chunks.find((w) => w.includes('data-k="second"'))!
    const secondCss = /<style data-wardic-appear-chunk>([\s\S]*?)<\/style>/.exec(second)?.[1] ?? ""
    const secondTag = tagsOf(second).find((t) => t.attrs["data-k"] === "second")
    expect(timing(secondCss, propertyOf(secondTag?.style.animation)).normal, "the later chunk's own style").not.toBe("")
    expect(chunk, "the chunk came after the shell").toBeDefined()
    const head = headCss(shell)
    const styles = [...chunk.matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)]
    expect(styles, "one style a chunk").toHaveLength(1)
    const [, attributes, css] = styles[0]!
    expect(attributes, "server text: no hydration key").toBe(` ${Appear.CHUNK_ATTRIBUTE}`)
    expect(chunk.indexOf("<style"), "after its first root").toBeGreaterThan(chunk.indexOf('data-k="late0"'))
    const tag = (k: string) => tagsOf(chunk).find((t) => t.attrs["data-k"] === k) ?? tagsOf(shell).find((t) => t.attrs["data-k"] === k)
    const late = (k: string) => timing(css!, propertyOf(tag(k)?.style.animation))
    // The late title shares the shell title's rule: not sent again.
    const titleRule = timing(head, propertyOf(tag("title")?.style.animation)).normal.split(" ")[0]!
    expect(late("late-title").normal.split(" ")[0]).toBe(titleRule)
    expect(css).not.toContain(`@keyframes ${titleRule}{`)
    // The shell's group: its own child waits for the leader (`beforeChildren`); its late children are
    // a fresh mount from the chunk's landing, staggered among themselves, waiting on no one.
    expect(delayOf(timing(head, propertyOf(tag("shell")?.style.animation)).normal), "the shell child waits").toBeGreaterThan(0.29)
    expect(["late0", "late1", "late2"].map((k) => delayOf(late(k).normal))).toEqual([0, 0.1, 0.2])
    expect(["late0", "late1", "late2"].map((k) => late(k).reduced), "the reduced block too").not.toContain("")
    // A group led in the chunk, as in the shell: its items, each in a plain wrapper, are timed together
    // (the chunk's root is the group's leader, not each item).
    expect(["own0", "own1"].map((k) => delayOf(late(k).normal))).toEqual([0, 0.05])
    // The head holds the shell's slots only.
    expect(timing(head, propertyOf(tag("shell")?.style.animation)).normal).not.toBe("")
    for (const k of ["late0", "late-title", "own0"]) expect(timing(head, propertyOf(tag(k)?.style.animation)).normal, k).toBe("")
  })

  it("AR15: a target's own transition times its Appear animation, a dynamic variant's with custom (#277)", () => {
    const html = page(() => (
      <>
        <wardic.div data-k="map" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { type: "tween", duration: 0.7, ease: Easing.linear } }} />
        <wardic.div data-k="fn" custom={2} variants={ITEM} initial="hidden" animate="visible" />
      </>
    ))
    const css = headCss(html)
    const animationOf = (k: string): string => timing(css, propertyOf(tagsOf(html).find((t) => t.attrs["data-k"] === k)?.style.animation)).normal
    expect(animationOf("map"), "the map's own 0.7 s").toMatch(/ 0\.7s linear 0s /)
    // Its own delay is held in its rule: 2 × 0.25 s still, then its 0.3 s.
    expect(animationOf("fn"), "the variant's 0.5 s delay and 0.3 s").toMatch(/ 0\.8s linear 0s /)
  })

  it("AR19: a named ease plays on its curve, and its rule is keyed by the name (#360)", () => {
    const html = page(() => <wardic.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, ease: "easeIn" }} />)
    const css = headCss(html)
    const animation = timing(css, propertyOf(tagsOf(html).find((t) => t.name === "div")?.style.animation)).normal
    expect(animation, "a 1 s rule").toMatch(/ 1s linear 0s /)
    const name = animation.split(" ")[0]!
    const rule = new RegExp(`@keyframes ${name}\\{((?:[\\d.]+%\\{[^}]*\\})*)\\}`).exec(css)?.[1] ?? ""
    const stops = Array.from(rule.matchAll(/([\d.]+)%\{[^}]*opacity:([\d.]+)/g), (m) => ({ at: Number(m[1]) / 100, opacity: Number(m[2]) }))
    expect(stops.length, "sampled").toBeGreaterThan(3)
    for (const stop of stops) expect(stop.opacity, `at ${stop.at}`).toBeCloseTo(Easing.easeIn(stop.at), 2)
  })

  it("AR20: a duration spring's rule moves until its duration, on its target, and settles at it (#359)", () => {
    const variants = { hidden: { x: 0 }, shown: { x: 100 } }
    const spring = { type: "spring", duration: 0.8, bounce: 0.4 } as const
    const html = page(() => (
      <wardic.section initial="hidden" animate="shown" variants={variants} transition={{ ...spring, when: "beforeChildren" }}>
        <wardic.p variants={variants} transition={spring} />
      </wardic.section>
    ))
    const css = headCss(html)
    const [section, p] = tagsOf(html).filter((t) => t.name === "section" || t.name === "p")
    const animation = timing(css, propertyOf(section?.style.animation)).normal
    // Its rule ends at the last frame it's drawn moving: past 0.7 s, by 0.8 s.
    const seconds = Number(/ ([\d.]+)s linear/.exec(animation)?.[1])
    expect(seconds).toBeGreaterThan(0.7)
    expect(seconds).toBeLessThanOrEqual(0.8)
    const name = animation.split(" ")[0]!
    const rule = new RegExp(`@keyframes ${name}\\{(.*?)\\}\\}`).exec(css)?.[1] ?? ""
    expect(rule.endsWith("100%{transform:translateX(100px)"), "ends on 100px").toBe(true)
    const xs = Array.from(rule.matchAll(/translateX\(([\d.-]+)px\)/g), (m) => Number(m[1]))
    expect(Math.max(...xs), "a bounce of 0.4: past 100 on the way").toBeGreaterThan(105)
    // It settles at its 0.8 s (48 frames of 1/60 s), as the client's: the child starts then.
    expect(delayOf(timing(css, propertyOf(p?.style.animation)).normal)).toBeCloseTo(0.8, 9)
  })

  it("AR16: a transition's entries time each key in the rule (#301)", () => {
    const linear = Easing.linear
    const html = page(() => (
      <wardic.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "tween", duration: 1, ease: linear, opacity: { type: "tween", duration: 0.2, ease: linear } }} />
    ))
    const css = headCss(html)
    const animation = timing(css, propertyOf(tagsOf(html).find((t) => t.name === "div")?.style.animation)).normal
    expect(animation, "the own fields' 1 s").toMatch(/ 1s linear 0s /)
    const name = animation.split(" ")[0]!
    const rule = new RegExp(`@keyframes ${name}\\{((?:[\\d.]+%\\{[^}]*\\})*)\\}`).exec(css)?.[1] ?? ""
    const stops = Array.from(rule.matchAll(/([\d.]+)%\{([^}]*)\}/g), (m) => ({ at: Number(m[1]), body: m[2]! }))
    const faded = stops.find((stop) => /opacity:1(;|$)/.test(stop.body))
    expect(faded?.at, "opacity lands at its entry's 0.2 s").toBeGreaterThan(17)
    expect(faded?.at, "opacity lands at its entry's 0.2 s").toBeLessThan(23)
    expect(faded?.body, "y still on its way").toMatch(/translateY\((1[0-9]|[5-9])\.?[\d]*px\)/)
  })

  it("AR17: a value's own transition beside a forever repeat has no rule; a layout entry alone plays (#301)", () => {
    const quick = { type: "tween", duration: 0.3, ease: Easing.linear } as const
    const html = page(() => (
      <>
        <wardic.div data-k="entry" {...rise} transition={{ ...quick, opacity: { ...quick, repeat: Number.POSITIVE_INFINITY } }} />
        <wardic.div data-k="own" {...rise} transition={{ ...quick, repeat: Number.POSITIVE_INFINITY, opacity: quick }} />
        <wardic.div data-k="default" {...rise} transition={{ ...quick, repeat: Number.POSITIVE_INFINITY, default: quick }} />
        <wardic.div data-k="layout" {...rise} transition={{ ...quick, repeat: Number.POSITIVE_INFINITY, layout: quick }} />
      </>
    ))
    const css = headCss(html)
    const animationOf = (k: string): string => timing(css, propertyOf(tagsOf(html).find((t) => t.attrs["data-k"] === k)?.style.animation)).normal
    expect(animationOf("entry"), "an entry that repeats: no rule").toBe("")
    expect(animationOf("own"), "own fields that repeat beside an entry: no rule").toBe("")
    expect(animationOf("default"), "own fields that repeat, every key on default: no rule").toBe("")
    expect(animationOf("layout"), "a layout entry alone: the cycle plays").toMatch(/ 0\.6s linear 0s infinite /)
  })

  it("AR21: a key already at its target is left out of the rule; an element with every key there has none (#448)", () => {
    const html = page(() => (
      <>
        <wardic.div data-k="still" initial={{ opacity: 1, y: 20 }} animate={{ opacity: 1, y: 0 }} />
        <wardic.div data-k="coerced" initial={{ x: "0px", opacity: 0 }} animate={{ x: 0, opacity: 1 }} />
        <wardic.div data-k="auto" initial={{ height: "auto", opacity: 0 }} animate={{ height: "auto", opacity: 1 }} />
        <wardic.div data-k="there" initial={{ x: "0px", opacity: 1 }} animate={{ x: 0, opacity: 1 }} />
      </>
    ))
    const css = headCss(html)
    const ruleOf = (k: string): string => {
      const name = timing(css, propertyOf(tagsOf(html).find((t) => t.attrs["data-k"] === k)?.style.animation)).normal.split(" ")[0] ?? ""
      return new RegExp(`@keyframes ${name}\\{0%\\{([^}]*)\\}`).exec(css)?.[1] ?? ""
    }
    expect(ruleOf("still"), "y alone").toBe("transform:translateY(20px)")
    expect(ruleOf("coerced"), "opacity alone").toBe("opacity:0")
    expect(ruleOf("auto"), "opacity alone, the auto left out").toBe("opacity:0")
    expect(tagsOf(html).find((t) => t.attrs["data-k"] === "there")?.style.animation, "every key there: none").toBeUndefined()
  })

  it("AR22: Keyframes play on the server; initial's render its first stop, initial={false} animate's last (#429)", () => {
    const LINEAR_1S = { type: "tween", duration: 1, ease: "linear" } as const
    const html = page(() => (
      <>
        <wardic.div data-k="stops" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.5] }} transition={LINEAR_1S} />
        <wardic.div data-k="null" initial={{ x: 20 }} animate={{ x: [null, 100, 0] }} transition={LINEAR_1S} />
        <wardic.div data-k="first" initial={{ x: [30, 90] }} animate={{ x: 0 }} />
        <wardic.div data-k="last" initial={false} animate={{ x: [0, 100, 40] }} />
        <wardic.div data-k="pulse" initial={{ opacity: 1 }} animate={{ opacity: [1, 0.2, 1] }} transition={LINEAR_1S} />
        <wardic.div data-k="low" initial={{ opacity: 0 }} animate={{ opacity: [0, 0.3, 1] }} transition={LINEAR_1S} />
        <wardic.div data-k="high" initial={{ opacity: 0 }} animate={{ opacity: [0, 0.7, 1] }} transition={LINEAR_1S} />
      </>
    ))
    const css = headCss(html)
    const tag = (k: string) => tagsOf(html).find((t) => t.attrs["data-k"] === k)
    const ruleOf = (k: string): string => {
      const name = timing(css, propertyOf(tag(k)?.style.animation)).normal.split(" ")[0] ?? ""
      return new RegExp(`@keyframes ${name}\\{(.*?\\})\\}`).exec(css)?.[1] ?? ""
    }
    expect(ruleOf("stops"), "from its first stop").toMatch(/^0%\{opacity:0\}/)
    expect(ruleOf("stops"), "through its middle one").toContain("{opacity:1}")
    expect(ruleOf("stops"), "to its last").toMatch(/100%\{opacity:0\.5\}$/)
    expect(ruleOf("null"), "a null first stop from initial").toMatch(/^0%\{transform:translateX\(20px\)\}/)
    expect(ruleOf("null")).toContain("{transform:translateX(100px)}")
    expect(ruleOf("null"), "to its last, at rest").toMatch(/100%\{transform:none\}$/)
    expect(tag("first")?.style.transform, "initial's first stop").toBe("translateX(30px)")
    expect(tag("last")?.style.transform, "animate's last stop").toBe("translateX(40px)")
    expect(tag("last")?.style.animation, "and nothing plays").toBeUndefined()
    expect(ruleOf("pulse"), "its last stop initial's, still played").toContain("{opacity:0.2}")
    expect(ruleOf("low"), "its own middle stop").toContain("{opacity:0.3}")
    expect(ruleOf("high"), "its own middle stop, a rule of its own").toContain("{opacity:0.7}")
  })

  it("AR23: a WardicConfig's transition times an element with none of its own; inherit: true lays its delay over it (#434)", () => {
    const rise = { initial: { opacity: 0 }, animate: { opacity: 1 } } as const
    const html = page(() => (
      <WardicConfig transition={{ type: "tween", duration: 1.5, ease: Easing.linear }}>
        <wardic.div data-k="config" {...rise} />
        <wardic.div data-k="own" {...rise} transition={{ type: "tween", duration: 0.2, ease: Easing.linear }} />
        <WardicConfig transition={{ inherit: true, delay: 0.25 }}>
          <wardic.div data-k="inherits" {...rise} />
        </WardicConfig>
      </WardicConfig>
    ))
    const css = headCss(html)
    const tag = (k: string) => tagsOf(html).find((t) => t.attrs["data-k"] === k)
    const animationOf = (k: string): string => timing(css, propertyOf(tag(k)?.style.animation)).normal
    expect(animationOf("config"), "the config's 1.5 s").toMatch(/ 1\.5s linear 0s /)
    expect(animationOf("own"), "its own 0.2 s").toMatch(/ 0\.2s linear 0s /)
    expect(animationOf("inherits"), "the outer 1.5 s after its 0.25 s, held in the rule").toMatch(/ 1\.75s linear 0s /)
  })

  it("AR24: an element under a WardicConfig's reducedMotion renders as its provider would with that setting (#434)", () => {
    const rise = { initial: { opacity: 0, x: 20 }, animate: { opacity: 1, x: 0 }, transition: { type: "tween", duration: 0.3, ease: Easing.linear } } as const
    const timingsOf = (html: string) => {
      const css = headCss(html)
      return (k: string) => timing(css, propertyOf(tagsOf(html).find((t) => t.attrs["data-k"] === k)?.style.animation))
    }
    const alone = (reducedMotion: "user" | "always" | "never") => timingsOf(page(() => <wardic.div data-k="el" {...rise} />, { reducedMotion }))("el")
    const mixed = timingsOf(page(() => (
      <>
        <WardicConfig reducedMotion="always">
          <wardic.div data-k="always" {...rise} />
        </WardicConfig>
        <WardicConfig reducedMotion="never">
          <wardic.div data-k="never" {...rise} />
        </WardicConfig>
        <wardic.div data-k="user" {...rise} />
      </>
    )))
    expect(alone("user").reduced, "a reduced play under the media query").not.toBe("")
    expect(mixed("always"), "\"always\": its reduced play alone").toEqual(alone("always"))
    expect(mixed("never"), "\"never\": its normal play alone").toEqual(alone("never"))
    expect(mixed("user"), "the provider's \"user\": both").toEqual(alone("user"))
    const underNever = timingsOf(page(() => (
      <>
        <WardicConfig reducedMotion="user">
          <wardic.div data-k="user" {...rise} />
        </WardicConfig>
        <wardic.div data-k="never" {...rise} />
      </>
    ), { reducedMotion: "never" }))
    expect(underNever("user"), "a config's \"user\" under the provider's \"never\": both").toEqual(alone("user"))
    expect(underNever("never"), "beside it, the provider's \"never\"").toEqual(alone("never"))
  })

  it("AR25: a Variant child that follows the user waits, reduced too, for its \"never\" parent's move (#434)", () => {
    const tween = { type: "tween", duration: 0.3, ease: Easing.linear } as const
    const html = page(() => (
      <WardicConfig reducedMotion="never">
        <wardic.ul initial="hidden" animate="shown" variants={{ hidden: { x: 20 }, shown: { x: 0 } }} transition={{ ...tween, when: "beforeChildren" }}>
          <WardicConfig reducedMotion="user">
            <wardic.li data-k="child" variants={{ hidden: { opacity: 0 }, shown: { opacity: 1, transition: tween } }} />
          </WardicConfig>
        </wardic.ul>
      </WardicConfig>
    ))
    const css = headCss(html)
    const child = timing(css, propertyOf(tagsOf(html).find((t) => t.attrs["data-k"] === "child")?.style.animation))
    expect(delayOf(child.normal), "it waits for its parent's 0.3 s move").toBeCloseTo(0.3, 2)
    expect(delayOf(child.reduced), "its reduced timing waits for that move too, not a snap").toBeCloseTo(0.3, 2)
  })

  it("AR26: under skipAnimations, or a transition's own, an element's rule is 0 s, holding its end (#468)", () => {
    const tween = { type: "tween", duration: 0.3, ease: Easing.linear } as const
    const rise = { initial: { opacity: 0, x: 20 }, animate: { opacity: 1, x: 0 } } as const
    const html = page(() => (
      <>
        <WardicConfig skipAnimations>
          <wardic.div data-k="skipped" {...rise} transition={tween} />
          <wardic.div data-k="forever" {...rise} transition={{ ...tween, repeat: Number.POSITIVE_INFINITY, repeatType: "reverse" }} />
        </WardicConfig>
        <wardic.div data-k="own" {...rise} transition={{ ...tween, skipAnimations: true }} />
        <wardic.div data-k="outside" {...rise} transition={tween} />
      </>
    ), { reducedMotion: "user" })
    const css = headCss(html)
    const tag = (k: string) => tagsOf(html).find((t) => t.attrs["data-k"] === k)
    const timingOf = (k: string) => timing(css, propertyOf(tag(k)?.style.animation))
    const ruleOf = (k: string): string => {
      const name = timingOf(k).normal.split(" ")[0] ?? ""
      return new RegExp(`@keyframes ${name}\\{(.*?\\})\\}`).exec(css)?.[1] ?? ""
    }
    for (const k of ["skipped", "forever", "own"]) {
      expect(timingOf(k).normal, `${k}: 0 s, once, from first paint`).toMatch(/ 0s linear 0s 1 forwards$/)
      expect(timingOf(k).reduced, `${k}: no reduced play`).toBe("")
      expect(ruleOf(k), `${k}: its end throughout`).toMatch(/^0%,100%\{.*opacity:1/)
      expect(ruleOf(k), `${k}: x at rest`).toContain("transform:none")
    }
    expect(tag("skipped")?.style.opacity, "its Starting style, under the rule").toBe("0")
    expect(timingOf("outside").normal, "outside: its own 0.3 s").toMatch(/ 0\.3s linear 0s 1 forwards$/)
    expect(timingOf("outside").reduced, "and its reduced play").not.toBe("")
  })

  it("AR27: a skipped Variant child holds no stagger, and waits no time for its skipped parent (#468)", () => {
    const tween = { type: "tween", duration: 0.3, ease: Easing.linear } as const
    const item = { hidden: { opacity: 0 }, shown: { opacity: 1, transition: tween } }
    const html = page(() => (
      <WardicConfig skipAnimations>
        <wardic.ul initial="hidden" animate="shown" variants={{ hidden: { x: 20 }, shown: { x: 0 } }} transition={{ ...tween, staggerChildren: 0.2, when: "beforeChildren" }}>
          <wardic.li data-k="first" variants={item} />
          <wardic.li data-k="second" variants={item} />
        </wardic.ul>
      </WardicConfig>
    ))
    const css = headCss(html)
    const delayIn = (k: string): number => delayOf(timing(css, propertyOf(tagsOf(html).find((t) => t.attrs["data-k"] === k)?.style.animation)).normal)
    expect(delayIn("first"), "after its 0 s parent").toBe(0)
    expect(delayIn("second"), "no stagger slot").toBe(0)
  })

  it("AR28: a delayChildren: stagger() times each Variant child's rule by its index (#436)", () => {
    const tween = { type: "tween", duration: 0.3, ease: Easing.linear } as const
    const item = { hidden: { opacity: 0 }, shown: { opacity: 1, transition: tween } }
    const html = page(() => (
      <wardic.ul initial="hidden" animate="shown" variants={{ hidden: {}, shown: {} }} transition={{ delayChildren: stagger(0.1, { from: "last" }), staggerChildren: 1 }}>
        <wardic.li data-k="a" variants={item} />
        <wardic.li data-k="b" variants={item} />
        <wardic.li data-k="c" variants={item} />
      </wardic.ul>
    ))
    const css = headCss(html)
    const delayIn = (k: string): number => delayOf(timing(css, propertyOf(tagsOf(html).find((t) => t.attrs["data-k"] === k)?.style.animation)).normal)
    expect([delayIn("a"), delayIn("b"), delayIn("c")].map((d) => Math.round(d * 1000) / 1000), "from the last, staggerChildren unread").toEqual([0.2, 0.1, 0])
  })

  it("AR29: an entrance on a transition.path: its rule follows the curve and ends on its target; two paths, two rules (#438)", () => {
    const tween = { type: "tween", duration: 0.6, ease: Easing.linear } as const
    const html = page(() => (
      <>
        <wardic.div data-k="strong" initial={{ x: 0 }} animate={{ x: 200 }} transition={{ ...tween, path: arc({ strength: 1 }) }} />
        <wardic.div data-k="gentle" initial={{ x: 0 }} animate={{ x: 200 }} transition={{ ...tween, path: arc({ strength: 0.25 }) }} />
      </>
    ))
    const css = headCss(html)
    const ruleOf = (k: string): string => {
      const name = timing(css, propertyOf(tagsOf(html).find((t) => t.attrs["data-k"] === k)?.style.animation)).normal.split(" ")[0] ?? ""
      return new RegExp(`@keyframes ${name}\\{((?:[\\d.]+%\\{[^}]*\\})*)\\}`).exec(css)?.[1] ?? ""
    }
    const strong = ruleOf("strong")
    const ys = Array.from(strong.matchAll(/translateY\(([\d.-]+)px\)/g), (m) => Math.abs(Number(m[1])))
    expect(Math.max(...ys), "y off 0 by half the distance midway").toBeGreaterThan(90)
    expect(strong.endsWith("100%{transform:translateX(200px)}"), strong.slice(-80)).toBe(true)
    expect(ruleOf("gentle"), "another path, another rule").not.toBe(strong)
  })
  it("AR30: appear=\"explain\" says why each element that doesn't play waits, naming it; without it, nothing (#585)", async () => {
    const ui = (): JSX.Element => (
      <>
        <wardic.h1 {...rise}>Plays</wardic.h1>
        <wardic.div animate={{ opacity: 0.5 }} />
        <wardic.div initial={{ width: "10px" }} animate={{ width: "50%" }} />
        <wardic.div {...rise} style={{ animation: "spin 1s infinite" }} />
      </>
    )
    const explained = await said(() => page(ui, { appear: "explain" }))
    expect(explained).toEqual([
      "wardic.appear: <div> (opacity) waits for the JavaScript: opacity starts from the element's own value (no initial)",
      "wardic.appear: <div> (width) waits for the JavaScript: width's start and target don't take one shape",
      "wardic.appear: <div> (opacity, y) waits for the JavaScript: its own style sets an animation",
    ])
    expect(await said(() => page(ui)), "nothing without it").toEqual([])
    expect(await said(() => page(ui, { appear: true })), "nor with true").toEqual([])
  })

  it("AR31: the provider's nonce: the head's style carries it; with none, it has none (#618)", () => {
    expect(page(() => <wardic.div {...rise} />, { nonce: "r4nd0m" })).toMatch(/<style data-wardic-appear[^>]*nonce="r4nd0m"/)
    expect(page(() => <wardic.div {...rise} />)).not.toContain("nonce=")
  })

  it("AR32 (#1004): a transform key already at its target, beside one that moves, is held in every stop at its value", () => {
    const html = page(() => (
      <>
        <wardic.div data-k="x" initial={{ x: 10, rotate: 0 }} animate={{ x: 10, rotate: 45 }} />
        <wardic.div data-k="depth" initial={{ transformPerspective: 600, rotateY: 0 }} animate={{ transformPerspective: 600, rotateY: 30 }} />
        <wardic.div data-k="scale" initial={{ y: 20, scale: 2 }} animate={{ y: 0, scale: 2 }} />
        <wardic.div data-k="x20" initial={{ x: 20, rotate: 0 }} animate={{ x: 20, rotate: 45 }} />
      </>
    ))
    const x = stopsOf(html, "x")
    expect(x[0], "its first stop its Starting style").toBe("transform:translateX(10px)")
    expect(x.length, "a rule that moves").toBeGreaterThan(3)
    expect(x.every((stop) => stop.startsWith("transform:translateX(10px)")), `x held in every stop: ${x.join(" | ")}`).toBe(true)
    const depth = stopsOf(html, "depth")
    expect(depth.every((stop) => stop.startsWith("transform:perspective(600px)")), `the depth held in every stop: ${depth.join(" | ")}`).toBe(true)
    const scale = stopsOf(html, "scale")
    expect(scale.every((stop) => stop.endsWith("scale(2)")), `scale 2 held in every stop: ${scale.join(" | ")}`).toBe(true)
    // An element that differs only in its still x plays a rule of its own, holding its own x.
    const x20 = stopsOf(html, "x20")
    expect(animationOf(html, "x20").split(" ")[0], "a rule of its own").not.toBe(animationOf(html, "x").split(" ")[0])
    expect(x20.every((stop) => stop.startsWith("transform:translateX(20px)")), `its own x held: ${x20.join(" | ")}`).toBe(true)
  })

  it("AR32 (#1004): a held key isn't sampled, so its own transition doesn't time the rule; and none is held beside no moving transform key", () => {
    const tween = { type: "tween", duration: 0.5 } as const
    const shown = { hidden: { opacity: 0 }, shown: { opacity: 1 } }
    const html = page(() => (
      <>
        <wardic.section data-k="held" initial="hidden" animate="shown" variants={{ hidden: { x: 10, rotate: 0 }, shown: { x: 10, rotate: 45 } }} transition={{ ...tween, when: "beforeChildren", x: { type: "tween", duration: 3 } }}>
          <wardic.p data-k="held-child" variants={shown} transition={tween} />
        </wardic.section>
        <wardic.section data-k="plain" initial="hidden" animate="shown" variants={{ hidden: { rotate: 0 }, shown: { rotate: 45 } }} transition={{ ...tween, when: "beforeChildren" }}>
          <wardic.p data-k="plain-child" variants={shown} transition={tween} />
        </wardic.section>
        <wardic.div data-k="opacity" initial={{ x: 10, opacity: 0 }} animate={{ x: 10, opacity: 1 }} />
      </>
    ))
    expect(stopsOf(html, "held").every((stop) => stop.startsWith("transform:translateX(10px)")), "x held").toBe(true)
    expect(delayOf(animationOf(html, "held-child")), "the child waits for the moving key alone, as without the held one").toBe(delayOf(animationOf(html, "plain-child")))
    expect(animationOf(html, "held").split(" ")[1], "its rule as long as without the held key").toBe(animationOf(html, "plain").split(" ")[1])
    const opacity = stopsOf(html, "opacity")
    expect(opacity.length, "a rule that moves").toBeGreaterThan(3)
    expect(opacity.some((stop) => stop.includes("transform")), `no transform beside a moving opacity alone: ${opacity.join(" | ")}`).toBe(false)
  })

  it("AR32 (#1004): a layout node's and a templated element's still transform keys are held beside a moving opacity, as their rule writes a transform in every stop", () => {
    const html = page(() => (
      <>
        <wardic.div data-k="layout" layout initial={{ x: 10, opacity: 0 }} animate={{ x: 10, opacity: 1 }} />
        <wardic.div data-k="template" transformTemplate={(_, generated) => `perspective(500px) ${generated}`} initial={{ x: 10, opacity: 0 }} animate={{ x: 10, opacity: 1 }} />
      </>
    ))
    const layout = stopsOf(html, "layout")
    expect(layout.length, "a rule that moves").toBeGreaterThan(3)
    expect(layout.every((stop) => stop.includes("transform:translate3d(10px, 0px, 0px)")), `x held on the layout node's projection: ${layout.join(" | ")}`).toBe(true)
    const template = stopsOf(html, "template")
    expect(template.every((stop) => stop.startsWith("transform:perspective(500px) translateX(10px)")), `x held through the template: ${template.join(" | ")}`).toBe(true)
  })

  it("AR33 (#1018): a key at its target that its transition gives a velocity is kicked in the rule, as the client kicks it", () => {
    const KICK = { type: "spring", stiffness: 300, damping: 20, velocity: 800 } as const
    const html = page(() => (
      <>
        <wardic.div data-k="spring" initial={{ x: 0, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ x: KICK }} />
        <wardic.div data-k="inertia" initial={{ x: 0, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ x: { type: "inertia", velocity: 800, max: 50 } }} />
        <wardic.div data-k="alone" initial={{ x: 0 }} animate={{ x: 0 }} transition={KICK} />
        <wardic.div data-k="quiet" initial={false} animate={{ x: 0, opacity: 1 }} transition={{ x: KICK }} />
        <wardic.div data-k="still" initial={{ x: 0, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ x: { ...KICK, velocity: 0 } }} />
        <wardic.div data-k="auto" initial={{ height: "auto", opacity: 0 }} animate={{ height: "auto", opacity: 1 }} transition={{ height: { ...KICK, velocity: 100 } }} />
      </>
    ))
    const spring = stopsOf(html, "spring").map(xIn)
    expect(Math.max(...spring), `kicked out: ${spring.join(" ")}`).toBeGreaterThan(5)
    expect(spring.at(-1), "and back to its target").toBe(0)
    const inertia = stopsOf(html, "inertia").map(xIn)
    expect(Math.max(...inertia), `it glides: ${inertia.join(" ")}`).toBeGreaterThan(5)
    expect(inertia.at(-1), "to its bound").toBeCloseTo(50, 0)
    expect(animationOf(html, "alone"), "a kick alone plays").not.toBe("")
    expect(animationOf(html, "quiet"), "a mount that starts at its animate plays nothing").toBe("")
    const still = stopsOf(html, "still")
    expect(still.length, "a rule that moves").toBeGreaterThan(3)
    expect(still.some((stop) => stop.includes("transform")), `no velocity, no kick: ${still.join(" | ")}`).toBe(false)
    // A string can't be kicked, the element's own `auto` among them: left out, its fade plays.
    const auto = stopsOf(html, "auto")
    expect(auto.length, "its fade plays").toBeGreaterThan(3)
    expect(auto.some((stop) => stop.includes("height")), `no height in the rule: ${auto.join(" | ")}`).toBe(false)
  })

  it("AR34 (#1019): a Path's still axis goes along it from its own value, as the client's does", () => {
    const html = page(() => (
      <>
        <wardic.div data-k="still" initial={{ x: 10, y: 0 }} animate={{ x: 10, y: 50 }} transition={{ type: "tween", duration: 0.5, path: arc() }} />
        <wardic.div data-k="both" initial={{ x: 10, y: 0 }} animate={{ x: 60, y: 50 }} transition={{ type: "tween", duration: 0.5, path: arc() }} />
        <wardic.div data-k="no-x" initial={{ y: 0 }} animate={{ y: 50 }} transition={{ type: "tween", duration: 0.5, path: arc() }} />
        <wardic.div data-k="var-x" initial={{ x: "var(--a)", y: 0 }} animate={{ x: "var(--a)", y: 50 }} transition={{ type: "tween", duration: 0.5, path: arc() }} />
      </>
    ))
    const still = stopsOf(html, "still")
    expect(still[0], "from its Starting style").toBe("transform:translateX(10px)")
    expect(still.some((stop) => Math.abs(xIn(stop) - 10) > 1), `bent off 10 midway: ${still.join(" | ")}`).toBe(true)
    expect(still.at(-1), "to its target, x where it was").toBe("transform:translateX(10px) translateY(50px)")
    // Unchanged: both axes moving, and an element with no x, whose path's x runs from 0, as the client's does.
    const both = stopsOf(html, "both")
    expect([both[0], both.at(-1)]).toEqual(["transform:translateX(10px)", "transform:translateX(60px) translateY(50px)"])
    const noX = stopsOf(html, "no-x")
    expect([noX[0], noX.at(-1)]).toEqual(["transform:none", "transform:translateY(50px)"])
    // A still axis that isn't a number takes no path, on the client too: y runs straight, the axis held.
    const varX = stopsOf(html, "var-x")
    expect(varX.length, "its rule plays").toBeGreaterThan(3)
    expect(varX.every((stop) => stop.startsWith("transform:translateX(var(--a))")), `x held: ${varX.join(" | ")}`).toBe(true)
    expect(varX.at(-1)).toBe("transform:translateX(var(--a)) translateY(50px)")
  })

  it("AR35 (#1022): a transform key only initial sets is held in every stop where initial put it", () => {
    const html = page(() => (
      <>
        <wardic.div data-k="x" initial={{ x: 10, y: 0 }} animate={{ y: 50 }} transition={{ type: "tween", duration: 0.5 }} />
        <wardic.div data-k="opacity" initial={{ opacity: 0.2, y: 0 }} animate={{ y: 50 }} transition={{ type: "tween", duration: 0.5 }} />
        <wardic.div data-k="path" initial={{ x: 10, y: 0 }} animate={{ y: 50 }} transition={{ type: "tween", duration: 0.5, path: arc() }} />
      </>
    ))
    const x = stopsOf(html, "x")
    expect(x[0], "from its Starting style").toBe("transform:translateX(10px)")
    expect(x.every((stop) => stop.startsWith("transform:translateX(10px)")), `x held: ${x.join(" | ")}`).toBe(true)
    expect(x.at(-1)).toBe("transform:translateX(10px) translateY(50px)")
    // Unchanged: an opacity only initial sets is the inline style's, which holds it.
    const opacity = stopsOf(html, "opacity")
    expect(opacity.length, "a rule that moves").toBeGreaterThan(3)
    expect(opacity.some((stop) => stop.includes("opacity")), `no opacity in the rule: ${opacity.join(" | ")}`).toBe(false)
    // On a Path, its arc starts there too (#438): where the element is, as the client's does.
    const path = stopsOf(html, "path")
    expect([path[0], path.at(-1)]).toEqual(["transform:translateX(10px)", "transform:translateX(10px) translateY(50px)"])
  })
})

/** A list item's dynamic variant (#277): its delay from its index, `custom`. */
const ITEM: WardicVariants = {
  hidden: { opacity: 0 },
  visible: (i: number) => ({ opacity: 1, transition: { type: "tween", duration: 0.3, ease: Easing.linear, delay: i * 0.25 } }),
}
