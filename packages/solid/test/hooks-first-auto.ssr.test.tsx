// The hooks with nothing set up, on a server (probe: hooks-first): no `<WardicProvider>`, no `makeWard`
// and no list of Features. In a file of its own, since what a page has set up is its module's state:
// `hooks-first.ssr.test.tsx` calls `makeWard`, and this one must not.
//
// - HF4: a ward whose config uses a gesture, a drag and a layout prop renders its Starting style and its
//   entrance's rule, with the head's `<style>`: the page's context is the default one, and a server
//   render has every Feature at once, loading none.
// - HF5: a colour only the `colors` Feature reads is rendered as a colour: a server render has that
//   Feature too, though no ward or page names it.
// - HF7: `createRune` given a config is that config, and joins as a plain object does; given a
//   function of its ward, what the function returns joins, once for each ward that takes the rune.
// - HF11: a rune's `ref` never runs on a server, whichever rune gives it, and nothing of it is in the
//   markup: its Subject is on show in a browser alone.
// - HF12, HF13: a rune's `props` are in a server's markup, through `ward.with()` too.
// - HF14: what a function rune reads of whether its ward is shown is right in a server's markup.
// - HF15: its limit: a memo made in a rune's body, of a ward whose `show` is a function rune's.
import * as CoreRune from "@wardic/core/unstable/Rune"
import { type JSX, renderToString } from "@solidjs/web"
import { createMemo, For, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { createRune, createPresence, createWard, createWards } from "../src/hooks/index.ts"
import { headCss, propertyOf, timing } from "./appear-markup.ts"
import { tagsOf } from "./ssr.ts"

const page = (ui: () => JSX.Element): string =>
  renderToString(() => (
    <html>
      <head>
        <title>t</title>
      </head>
      <body>{ui()}</body>
    </html>
  ))

const tag = (html: string, k: string) => tagsOf(html).find((t) => t.attrs["data-k"] === k)

describe("the hooks with nothing set up, on a server (probe: hooks-first)", () => {
  it("HF4: a ward that hovers, drags and lays out renders with no provider, no makeWard and no Features listed", () => {
    const Card = () => {
      const card = createWard({ initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 }, whileHover: { scale: 1.05 }, whileTap: { scale: 0.95 }, drag: "x", layout: true })
      const rows = createWards(() => [1, 2], { initial: { opacity: 0 }, animate: { opacity: 1 }, whileInView: { scale: 1 } })
      return (
        <article data-k="card" {...card}>
          <For each={rows()}>{(row) => <i data-k={`row-${row.item}`} {...row} />}</For>
        </article>
      )
    }
    const html = page(() => <Card />)
    const card = tag(html, "card")
    expect(card?.style.opacity, "the ward's Starting style").toBe("0")
    const slot = propertyOf(card?.style.animation)
    expect(slot, "its entrance plays from the server's CSS").not.toBe("")
    expect(timing(headCss(html), slot).normal, "whose rule is in the head's <style>").not.toBe("")
    expect(tag(html, "row-1")?.style.opacity, "a row's ward renders too").toBe("0")
  })

  it("HF6: a swap is given a ward, the ward is what's spread, and it renders as the ward of the value showing", () => {
    const Tabs = () => {
      const panel = createWard({ initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 } })
      const shown = createPresence(panel, () => "one")
      const quiet = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, enter: false })
      const still = createPresence(quiet, () => "one")
      const none = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
      const absent = createPresence(none, () => undefined as string | undefined)
      return (
        <>
          <Show when={shown()} keyed>
            {(tab) => (
              <div data-k="panel" {...panel}>
                {tab}
              </div>
            )}
          </Show>
          <Show when={still()} keyed>
            {(tab) => (
              <div data-k="still" {...quiet}>
                {tab}
              </div>
            )}
          </Show>
          <Show when={absent()} keyed>
            {(tab) => (
              <div data-k="absent" {...none}>
                {tab}
              </div>
            )}
          </Show>
        </>
      )
    }
    const html = page(() => <Tabs />)
    const panel = tag(html, "panel")
    expect(panel?.style.opacity, "the value there at first enters: its ward's Starting style").toBe("0")
    expect(propertyOf(panel?.style.animation), "from the server's CSS").not.toBe("")
    const still = tag(html, "still")
    expect(still, "with `initial: false` it's rendered").toBeDefined()
    expect(still?.style.opacity ?? "1", "at its `animate`").toBe("1")
    expect(propertyOf(still?.style.animation), "with no entrance").toBe("")
    expect(tag(html, "absent"), "and no value renders nothing").toBeUndefined()
  })

  it("HF5: a wide-gamut colour is read on a server, with the colors Feature named nowhere", () => {
    const Swatch = () => {
      const swatch = createWard({ initial: { "background-color": "oklch(0.7 0.15 30)" }, animate: { "background-color": "oklch(0.7 0.15 250)" } })
      return <b data-k="swatch" {...swatch} />
    }
    const html = page(() => <Swatch />)
    const swatch = tag(html, "swatch")
    expect(swatch?.style["background-color"] ?? "", "its Starting style holds the colour").not.toBe("")
    const slot = propertyOf(swatch?.style.animation)
    expect(slot, "and the colour's entrance plays from the server's CSS").not.toBe("")
    expect(timing(headCss(html), slot).normal).not.toBe("")
  })

  it("HF7: createRune is a rune of core's with the config's own keys, or a function of its ward run once for each ward", () => {
    const written = { initial: { opacity: 0 }, animate: { opacity: 1 } }
    // #1124's PR 2: a rune of core's (`Rune.make`), which pipes, its keys the config's own.
    const fadeIn = createRune(written)
    expect(Object.keys(fadeIn), "given a config, it has that config's keys").toEqual(["initial", "animate"])
    expect(fadeIn.animate, "and their values").toBe(written.animate)
    expect(CoreRune.isRune(fadeIn), "a rune of core's").toBe(true)
    // A literal keeps its type with no `as const`: this line is the check, by compiling.
    const spring = createRune({ transition: { type: "spring", stiffness: 400, damping: 28 } })
    let runs = 0
    const lowered = createRune(() => {
      runs += 1
      return { initial: { y: 12 }, animate: { y: 0 } }
    })
    const Pair = () => {
      const first = createWard(fadeIn, spring, lowered)
      const second = createWard(fadeIn, lowered)
      return (
        <>
          <b data-k="first" {...first} />
          <b data-k="second" {...second} />
        </>
      )
    }
    const html = page(() => <Pair />)
    expect(runs, "a function rune runs once for each ward that takes it").toBe(2)
    const first = tag(html, "first")
    expect(first?.style.opacity, "the config rune's `initial`").toBe("0")
    expect(first?.style.transform, "joined with the function rune's").toBe("translateY(12px)")
    expect(tag(html, "second")?.style.transform, "and the second ward has its own").toBe("translateY(12px)")
  })

  it("HF8: runes that each add to one variant join by its name, a function of custom among them", () => {
    // Where a name puts it, by its custom; how the name fades it; and what it's called as it starts.
    const travels = createRune({ variants: { enter: (way: number) => ({ x: way * 30 }), center: { x: 0 } } })
    const fades = createRune({ variants: { enter: { opacity: 0 }, center: { opacity: 1 } } })
    const stages = createRune({ initial: "enter", animate: "center" })
    const Slide = () => {
      const forward = createWard(travels, fades, stages, { custom: 1 })
      const back = createWard(fades, travels, stages, { custom: -1 })
      return (
        <>
          <b data-k="forward" {...forward} />
          <b data-k="back" {...back} />
        </>
      )
    }
    const html = page(() => <Slide />)
    const forward = tag(html, "forward")
    expect(forward?.style.transform, "the function's target, by its custom").toBe("translateX(30px)")
    expect(forward?.style.opacity, "and the plain target under the same name").toBe("0")
    const back = tag(html, "back")
    expect(back?.style.transform, "whichever rune comes first").toBe("translateX(-30px)")
    expect(back?.style.opacity).toBe("0")
  })

  it("HF9: a ward's reads are false on a server, and its markup can read them", () => {
    const Card = () => {
      const card = createWard({ whileHover: { y: -4 }, drag: true })
      const reads = () => [card.hovering(), card.pressing(), card.dragging(), card.viewing(), card.focusing(), card.animating()].join()
      return (
        <b data-k="card" data-reads={reads()} {...card}>
          {["Away", "Over"][Number(card.hovering())]}
        </b>
      )
    }
    const html = page(() => <Card />)
    expect(html, "its markup").toContain("Away")
    expect(html, "every read, as a server has it").toContain('data-reads="false,false,false,false,false,false"')
    // None of them is written on the element.
    expect(html).not.toMatch(/ (hovering|pressing|dragging|viewing|focusing|animating)=/)
  })

  it("HF10: a function rune reads the ward it's handed on a server, where each read is false", () => {
    const read: Array<string> = []
    const dims = createRune((ward) => {
      read.push([ward.hovering(), ward.pressing(), ward.dragging(), ward.viewing(), ward.focusing(), ward.animating()].join())
      return { animate: () => ({ opacity: [1, 0.5][Number(ward.hovering())] as number }) }
    })
    const Card = () => {
      const card = createWard(dims)
      return <b data-k="card" {...card} />
    }
    const html = page(() => <Card />)
    expect(read, "what the rune read of its ward").toEqual(["false,false,false,false,false,false"])
    expect(tag(html, "card"), "its element, rendered").toBeDefined()
    expect(html, "not dimmed: nothing hovers on a server").not.toContain("0.5")
  })

  it("HF11: a rune's ref never runs on a server, a function rune's and a row's among them, and none of it is in the markup", () => {
    const ran: Array<string> = []
    const tells = (rune: string) => createRune({ ref: () => void ran.push(rune) })
    const bodies: Array<string> = []
    const fromItsBody = createRune(() => {
      bodies.push("body")
      return { ref: () => void ran.push("a function rune's") }
    })
    const Page = () => {
      const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } }, tells("a constant's"), { ref: () => void ran.push("one written there") }, fromItsBody)
      const rows = createWards(
        () => ["a", "b"],
        () => ({ ref: () => void ran.push("a row's") }),
      )
      return (
        <section>
          <b data-k="card" {...card} />
          <For each={rows()}>{(row) => <i data-k={row.item} {...row} />}</For>
        </section>
      )
    }
    const html = page(() => <Page />)
    expect(ran, "no ref ran").toEqual([])
    expect(bodies, "though a function rune's body did, as it does").toEqual(["body"])
    expect(tag(html, "card")?.style.opacity, "and its ward rendered as any other").toBe("0")
    expect(tag(html, "a"), "its rows too").toBeDefined()
    expect(html, "with no `ref` written on an element").not.toMatch(/ ref=/)
  })

  it("HF12: a rune's props are in a server's markup: a value, an accessor as it reads there, a list of ids joined, and a row's own", () => {
    const modal = createRune({ props: { role: "dialog", "aria-modal": "true", "data-open": true, hidden: false, "aria-describedby": "summary" } })
    const marksHover = createRune((ward) => ({ props: { "data-hovering": ward.hovering, "aria-describedby": "hint", title: () => "From an accessor" } }))
    const Page = () => {
      const drawer = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } }, modal, marksHover)
      const rows = createWards(
        () => ["a", "b"],
        (row) => ({ props: { "data-id": row.item, role: "listitem" } }),
      )
      return (
        <aside data-k="drawer" {...drawer}>
          <For each={rows()}>{(row) => <i data-k={`row-${row.item}`} {...row} />}</For>
        </aside>
      )
    }
    const html = page(() => <Page />)
    const drawer = tag(html, "drawer")
    expect([drawer?.attrs.role, drawer?.attrs["aria-modal"], drawer?.attrs.title], "a value, and an accessor's").toEqual(["dialog", "true", "From an accessor"])
    expect(drawer?.attrs["data-open"], "`true` an empty attribute").toBe("")
    expect(drawer?.attrs["aria-describedby"], "both runes' ids, in their order").toBe("summary hint")
    expect(Object.keys(drawer?.attrs ?? {}), "`false` none, and a read that's false on a server none").not.toEqual(expect.arrayContaining(["hidden"]))
    expect(Object.keys(drawer?.attrs ?? {})).not.toEqual(expect.arrayContaining(["data-hovering"]))
    expect(drawer?.style.opacity, "beside its ward's Starting style").toBe("0")
    expect([tag(html, "row-a")?.attrs["data-id"], tag(html, "row-a")?.attrs.role], "a row's own").toEqual(["a", "listitem"])
    expect(tag(html, "row-b")?.attrs["data-id"]).toBe("b")
    expect(html, "and the key itself is no attribute").not.toMatch(/ props=/)
  })

  it("HF13: through ward.with() a server's markup carries them too, beside the element's own style", () => {
    const Page = () => {
      const through = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } }, { props: { role: "dialog", "data-kind": "panel" } })
      const plain = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
      return (
        <section>
          <div data-k="through" {...through.with({ style: { color: "red" } })} />
          <div data-k="plain" {...plain.with({ style: { color: "red" } })} />
        </section>
      )
    }
    const html = page(() => <Page />)
    expect(tag(html, "through")?.style.color, "its own style is rendered").toBe("red")
    expect(tag(html, "through")?.style.opacity, "over its ward's Starting style").toBe("0")
    expect([tag(html, "through")?.attrs.role, tag(html, "through")?.attrs["data-kind"]], "with its runes' attributes").toEqual(["dialog", "panel"])
    expect([tag(html, "plain")?.style.color, tag(html, "plain")?.attrs.role], "and a ward with no props is as it was").toEqual(["red", undefined])
  })

  it("HF14: what a function rune reads of whether its ward is shown is right in a server's markup: by its `show`, and under a presence", () => {
    const marks = createRune((ward) => {
      // A memo made in its body runs at once, before its ward is finished, on a server as in a browser.
      const leaving = createMemo(() => ward.exiting())
      return { props: { "data-shown": ward.shown, "data-mounted": ward.mounted, inert: leaving } }
    })
    const fades = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })
    const Page = () => {
      const there = createWard({ show: () => true }, fades, marks)
      const hidden = createWard({ show: () => false }, fades, marks)
      const panel = createWard(fades, marks)
      const shown = createPresence(panel, () => "a")
      return (
        <section>
          <b data-k="there" {...there} />
          <b data-k="hidden" {...hidden} />
          <Show when={shown()} keyed>
            {(name) => <p data-k={`panel-${name}`} {...panel} />}
          </Show>
        </section>
      )
    }
    const html = page(() => <Page />)
    const marked = (k: string): string => ["data-shown", "data-mounted", "inert"].filter((name) => name in (tag(html, k)?.attrs ?? {})).join(" ")
    expect(marked("there"), "shown").toBe("data-shown data-mounted")
    expect(marked("hidden"), "not shown: neither, and never inert").toBe("")
    expect(tag(html, "hidden")?.style.display, "hidden where it is").toBe("none")
    expect(marked("panel-a"), "a presence's ward, its value there").toBe("data-shown data-mounted")
  })

  it("HF15: a limit: where a ward's `show` is a function rune's, a memo made in a rune's body says shown in a server's markup; read as a value, it's right", () => {
    // A memo runs once on a server, as it's made: before the rune that gives `show` has been asked.
    const marks = createRune((ward) => {
      const memoed = createMemo(() => ward.shown())
      return { props: { "data-shown": ward.shown, "data-memoed-shown": memoed } }
    })
    const hides = createRune(() => ({ show: () => false }))
    const Page = () => {
      const hidden = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } }, marks, hides)
      return <b data-k="hidden" {...hidden} />
    }
    const html = page(() => <Page />)
    const attrs = Object.keys(tag(html, "hidden")?.attrs ?? {})
    expect(tag(html, "hidden")?.style.display, "not shown: hidden where it is").toBe("none")
    expect(attrs, "read as it's rendered, it's right").not.toEqual(expect.arrayContaining(["data-shown"]))
    expect(attrs, "the limit: the memo was made, and ran, before its ward's `show` was known").toEqual(expect.arrayContaining(["data-memoed-shown"]))
  })

  it("HF16: a frozen rune is a ward's as any other: its accessor read, and its `show` hiding it", () => {
    // Read through as it's written, its Features found by its keys as they read: an accessor's
    // result, and a hidden ward's `animate`, aren't what the frozen rune holds under those keys.
    const fades = Object.freeze({ initial: { opacity: 0 }, animate: () => ({ opacity: 1 }) })
    const Page = () => {
      const shown = createWard(fades)
      const hidden = createWard({ show: () => false }, fades)
      return (
        <>
          <b data-k="shown" {...shown} />
          <b data-k="hidden" {...hidden} />
        </>
      )
    }
    const html = page(() => <Page />)
    expect(tag(html, "shown")?.style.opacity, "its entrance, from its initial").toBe("0")
    expect(tag(html, "hidden")?.style.display, "hidden where it is").toBe("none")
  })
})
