// A rune's `props` (probe: hooks-first), in a real browser: what a rune sets on its ward's Subject
// beside moving it. On the page, an element's attributes, through the ward's spread.
//
// - HT1: a rune's props are its element's attributes as it's rendered: `true` an empty one, `false`
//   and `undefined` none.
// - HT2: a value that's an accessor follows its signal, on and off.
// - HT3: across a ward's runes a later one wins a name, its `undefined` saying nothing and its
//   `false` saying none; a list of ids joins in the runes' order.
// - HT4: beside the element's own attributes, Solid's rule: after the spread wins, before it is replaced.
// - HT5: `ward.with({ ref, style })` carries them through.
// - HT6: a function rune's follow its ward's own reads, with a real pointer.
// - HT7: a list's rows each carry their own, a function of the row's among them; a presence's ward
//   carries its on each value's element.
// - HT8: a ward given its Subject sets them on that element, follows them, and puts back what was
//   there as it lets go.
// - HT9: a component the ward is spread on takes them as props of its own.
// - HT10: a Reorder row's `tabindex` and `aria-describedby` take a rune's as they take the row's own;
//   through `with` they're as the binding's `with` has them, left out.
// - HT11: they're on the element as it leaves, and hidden where it is.
// - HT12: where the binding sets a name itself it keeps it: a ward that drags stays `draggable="false"`.
// - HT15: a `layoutId` twin's ward carries them as any ward does.
//
// HT13 and HT14 are the hydrated ones (`hooks-first-props.hydrate.browser.test.tsx`).
import type { JSX } from "@solidjs/web"
import { createSignal, flush, For, Show, untrack } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createPresence, createReorder, createRune, createWard, createWards, type HookWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { again, centreOf, hover, mouse, OFF, resetScene } from "./reorder-scene.tsx"

afterEach(resetScene)

// A square at left 60 and top 60: inside the test iframe.
const CSS = ".ht-piece{position:absolute;left:60px;top:60px;width:80px;height:80px;background:#9cf}"

/** A fade slow enough to be caught part way: 300 ms each way. */
const fades = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.3, ease: "linear" } })


describe("a rune's props (probe: hooks-first)", () => {
  it("HT1: a rune's props are its element's attributes as it's rendered", () => {
    const modal = createRune({ props: { role: "dialog", "aria-modal": "true", tabindex: -1, "data-kind": "drawer", "data-open": true, hidden: false, title: undefined } })
    const Drawer = (): JSX.Element => {
      const drawer = createWard(modal, { animate: { opacity: 1 } })
      return <aside data-drawer {...drawer} />
    }
    const { host } = mount(() => <Drawer />)
    const drawer = host.querySelector<HTMLElement>("[data-drawer]") as HTMLElement
    expect(drawer.getAttribute("role")).toBe("dialog")
    expect(drawer.getAttribute("aria-modal")).toBe("true")
    expect(drawer.getAttribute("tabindex")).toBe("-1")
    expect(drawer.getAttribute("data-kind")).toBe("drawer")
    expect(drawer.getAttribute("data-open"), "`true` writes an empty attribute").toBe("")
    expect(drawer.hasAttribute("hidden"), "`false` leaves it off").toBe(false)
    expect(drawer.hasAttribute("title"), "and so does `undefined`").toBe(false)
    expect(drawer.hasAttribute("props"), "the key itself is no attribute").toBe(false)
  })

  it("HT2: a value that's an accessor follows its signal, and comes off when it's false or undefined", () => {
    const [open, setOpen] = createSignal(false)
    const [label, setLabel] = createSignal<string | undefined>("Closed")
    const discloses = createRune({ props: { "aria-expanded": () => String(open()) as "true" | "false", "data-open": open, title: label } })
    const Button = (): JSX.Element => {
      const button = createWard(discloses)
      return <button data-button {...button} />
    }
    const { host } = mount(() => <Button />)
    const button = host.querySelector<HTMLElement>("[data-button]") as HTMLElement
    expect(button.getAttribute("aria-expanded")).toBe("false")
    expect(button.hasAttribute("data-open"), "false: off").toBe(false)
    expect(button.getAttribute("title")).toBe("Closed")
    setOpen(true)
    setLabel(undefined)
    flush()
    expect(button.getAttribute("aria-expanded")).toBe("true")
    expect(button.getAttribute("data-open"), "true: an empty attribute").toBe("")
    expect(button.hasAttribute("title"), "undefined: off").toBe(false)
    setOpen(false)
    flush()
    expect(button.getAttribute("aria-expanded")).toBe("false")
    expect(button.hasAttribute("data-open")).toBe(false)
  })

  it("HT3: across a ward's runes a later one wins a name, and a list of ids joins in their order", () => {
    const [hinted, setHinted] = createSignal(true)
    const focusable = createRune({ props: { tabindex: 0, role: "group", title: "A group", "aria-describedby": "summary" } })
    const skipped = createRune({ props: { tabindex: -1, role: undefined, title: false } })
    const hints = createRune({ props: { "aria-describedby": () => [undefined, "hint"][Number(hinted())], "aria-labelledby": "title" } })
    const Field = (): JSX.Element => {
      const field = createWard(focusable, skipped, hints, { props: { "aria-labelledby": "subtitle", "aria-describedby": "" } })
      return <div data-field {...field} />
    }
    const { host } = mount(() => <Field />)
    const field = host.querySelector<HTMLElement>("[data-field]") as HTMLElement
    expect(field.getAttribute("tabindex"), "the later rune's").toBe("-1")
    expect(field.getAttribute("role"), "a later rune's `undefined` says nothing of it").toBe("group")
    expect(field.hasAttribute("title"), "and its `false` takes the earlier rune's off").toBe(false)
    expect(field.getAttribute("aria-describedby"), "every rune's ids, in order, an empty one adding none").toBe("summary hint")
    expect(field.getAttribute("aria-labelledby")).toBe("title subtitle")
    setHinted(false)
    flush()
    expect(field.getAttribute("aria-describedby"), "one rune's gone, the other's still there").toBe("summary")
  })

  it("HT4: beside the element's own attributes, Solid's rule: what's written after the spread wins, and before it is replaced", () => {
    const marks = createRune({ props: { role: "dialog", title: "From the rune", "data-kind": "rune" } })
    const Pair = (): JSX.Element => {
      const before = createWard(marks)
      const after = createWard(marks)
      return (
        <>
          <div data-pair="before" role="note" title="Written before" {...before} />
          <div data-pair="after" {...after} role="note" title="Written after" />
        </>
      )
    }
    const { host } = mount(() => <Pair />)
    const before = host.querySelector<HTMLElement>('[data-pair="before"]') as HTMLElement
    const after = host.querySelector<HTMLElement>('[data-pair="after"]') as HTMLElement
    expect([before.getAttribute("role"), before.getAttribute("title")], "written before the spread: the rune's").toEqual(["dialog", "From the rune"])
    expect([after.getAttribute("role"), after.getAttribute("title")], "written after it: the element's own").toEqual(["note", "Written after"])
    expect([before.getAttribute("data-kind"), after.getAttribute("data-kind")], "a name only the rune sets is there on both").toEqual(["rune", "rune"])
  })

  it("HT5: ward.with({ ref, style }) carries the runes' props through", () => {
    const [open, setOpen] = createSignal(false)
    const marks = createRune({ props: { role: "dialog", "data-open": open } })
    let given: HTMLElement | undefined
    const Panel = (): JSX.Element => {
      const panel = createWard(marks, { animate: { opacity: 1 } })
      return <div data-panel {...panel.with({ ref: (element) => void (given = element), style: { color: "rgb(255, 0, 0)" } })} />
    }
    const { host } = mount(() => <Panel />)
    const panel = host.querySelector<HTMLElement>("[data-panel]") as HTMLElement
    expect(given, "its own ref ran").toBe(panel)
    expect(panel.style.color, "its own style is there").toBe("rgb(255, 0, 0)")
    expect(panel.getAttribute("role")).toBe("dialog")
    expect(panel.hasAttribute("data-open")).toBe(false)
    setOpen(true)
    flush()
    expect(panel.getAttribute("data-open"), "and followed").toBe("")
  })

  it("HT6: a function rune's props follow its ward's own reads", async () => {
    const marksHover = createRune((ward) => ({ props: { "data-hovering": ward.hovering } }))
    const Piece = (): JSX.Element => {
      const piece = createWard(marksHover)
      return (
        <section>
          <style>{CSS}</style>
          <div class="ht-piece" data-piece {...piece} />
        </section>
      )
    }
    const { host } = mount(() => <Piece />)
    const piece = host.querySelector<HTMLElement>("[data-piece]") as HTMLElement
    expect(piece.hasAttribute("data-hovering"), "not hovered as it's rendered").toBe(false)
    // `hover` is a module of its own, fetched because the read asked: hover until it has arrived.
    await again(hover(centreOf(piece)), () => piece.hasAttribute("data-hovering"), "marked as hovered, once `hover` has arrived")
    await mouse.move(OFF)
    await until(() => !piece.hasAttribute("data-hovering"), 2000, "no longer marked")
  })

  it("HT7: a list's rows each carry their own, a function of the row's among them, and a presence's ward carries its on each value's element", () => {
    const [items, setItems] = createSignal<ReadonlyArray<{ readonly id: string; readonly kind: string }>>([
      { id: "a", kind: "info" },
      { id: "b", kind: "error" },
    ])
    const [tab, setTab] = createSignal<string | undefined>("first")
    const listed = createRune({ props: { role: "listitem" } })
    const Page = (): JSX.Element => {
      const rows = createWards(items, listed, (row) => ({ props: { "data-id": row.item.id, "data-kind": row.item.kind, "aria-posinset": () => row.index() + 1 } }))
      const panel = createWard({ props: { role: "tabpanel", "data-panel": true } })
      const shown = createPresence(panel, tab)
      return (
        <section>
          <ul>
            <For each={rows()}>{(row) => <li {...row} />}</For>
          </ul>
          <Show when={shown()} keyed>
            {(name) => <p data-tab={name} {...panel} />}
          </Show>
        </section>
      )
    }
    const { host } = mount(() => <Page />)
    const row = (id: string): HTMLElement => host.querySelector<HTMLElement>(`[data-id="${id}"]`) as HTMLElement
    const read = (id: string): ReadonlyArray<string | null> => [row(id).getAttribute("role"), row(id).getAttribute("data-kind"), row(id).getAttribute("aria-posinset")]
    expect(read("a"), "the constant's, the row's own, and its place").toEqual(["listitem", "info", "1"])
    expect(read("b")).toEqual(["listitem", "error", "2"])
    const [first, second] = untrack(items) as readonly [{ readonly id: string; readonly kind: string }, { readonly id: string; readonly kind: string }]
    setItems([second, first])
    flush()
    expect([read("a")[2], read("b")[2]], "each row's place followed as the list changed").toEqual(["2", "1"])
    const panelOf = (name: string): HTMLElement => host.querySelector<HTMLElement>(`[data-tab="${name}"]`) as HTMLElement
    expect([panelOf("first").getAttribute("role"), panelOf("first").getAttribute("data-panel")]).toEqual(["tabpanel", ""])
    setTab("second")
    flush()
    expect([panelOf("second").getAttribute("role"), panelOf("second").getAttribute("data-panel")], "on the next value's element too").toEqual(["tabpanel", ""])
  })

  it("HT8: a ward given its Subject sets them on that element itself, follows them, and puts back what was there as it lets go", () => {
    const [busy, setBusy] = createSignal(false)
    let page!: HTMLElement
    const Layout = (): JSX.Element => {
      // The page is made first, as a router's outlet has it, and the ward is never spread on it.
      page = (
        <article data-page role="note" title="The page's own">
          a page
        </article>
      ) as HTMLElement
      createWard({ subject: page }, { props: { role: "main", "aria-busy": () => String(busy()) as "true" | "false", "data-routed": true } })
      return <section>{page}</section>
    }
    const { unmount } = mount(() => <Layout />)
    expect([page.getAttribute("role"), page.getAttribute("aria-busy"), page.getAttribute("data-routed")], "set on the element it was given").toEqual(["main", "false", ""])
    expect(page.getAttribute("title"), "what no rune names is left alone").toBe("The page's own")
    setBusy(true)
    flush()
    expect(page.getAttribute("aria-busy"), "followed").toBe("true")
    unmount()
    expect(page.getAttribute("role"), "what it had before is back").toBe("note")
    expect([page.hasAttribute("aria-busy"), page.hasAttribute("data-routed")], "and what it hadn't is gone").toEqual([false, false])
    expect(page.getAttribute("title")).toBe("The page's own")
  })

  it("HT9: a component the ward is spread on takes them as props of its own, to pass on", () => {
    const read: Array<unknown> = []
    const Part = (props: JSX.HTMLAttributes<HTMLDivElement>): JSX.Element => {
      read.push(untrack(() => props.role))
      return <div data-part {...props} />
    }
    const Sheet = (): JSX.Element => {
      const content = createWard({ props: { role: "dialog", "data-kind": "sheet" } }, { animate: { opacity: 1 } })
      return <Part {...content} />
    }
    const { host } = mount(() => <Sheet />)
    const part = host.querySelector<HTMLElement>("[data-part]") as HTMLElement
    expect(read, "the component read one as a prop of its own").toEqual(["dialog"])
    expect([part.getAttribute("role"), part.getAttribute("data-kind")], "and passed them on to its element").toEqual(["dialog", "sheet"])
  })

  it("HT10: a Reorder row's own two attributes take a rune's as they take the row's own: its tabindex, and what describes it before the group's instructions", async () => {
    const Lists = (): JSX.Element => {
      const plain = createReorder({ each: () => ["a"], onReorder: () => undefined })
      const runed = createReorder({ each: () => ["b"], onReorder: () => undefined })
      const through = createReorder({ each: () => ["c"], onReorder: () => undefined })
      // Their rows the app's (probe: behaviour-runes, Q10): `createWards` of each item's behaviour.
      const plainRows = createWards(() => ["a"], (row) => plain.item(row.item), { whileDrag: { scale: 1.03 } })
      const runedRows = createWards(() => ["b"], (row) => runed.item(row.item), { props: { tabindex: -1, "aria-describedby": "hint", "data-row": true } })
      const throughRows = createWards(() => ["c"], (row) => through.item(row.item), { props: { tabindex: -1, "aria-describedby": "hint", "data-row": true } })
      return (
        <section>
          <ul {...plain}>
            <For each={plainRows()}>{(row) => <li data-item={row.item} {...row} />}</For>
          </ul>
          <ul {...runed}>
            <For each={runedRows()}>{(row) => <li data-item={row.item} {...row} />}</For>
          </ul>
          <ul {...through}>
            <For each={throughRows()}>{(row) => <li data-item={row.item} {...row.with({ style: { color: "rgb(255, 0, 0)" } })} />}</For>
          </ul>
        </section>
      )
    }
    const { host } = mount(() => <Lists />)
    const item = (name: string): HTMLElement => host.querySelector<HTMLElement>(`[data-item="${name}"]`) as HTMLElement
    // The group's instructions are named on the client, once it's there.
    await until(() => (item("a").getAttribute("aria-describedby") ?? "") !== "", 3000, "the plain row described by its group's instructions")
    const instructions = item("a").getAttribute("aria-describedby") as string
    expect(instructions.includes(" "), "one id, the group's own").toBe(false)
    expect(item("a").getAttribute("tabindex"), "the binding's default").toBe("0")
    await until(() => (item("b").getAttribute("aria-describedby") ?? "").includes(" "), 3000, "the rune's row described by both")
    const described = (item("b").getAttribute("aria-describedby") as string).split(" ")
    expect(described[0], "the rune's first").toBe("hint")
    expect(described.length, "then the group's instructions").toBe(2)
    expect(document.getElementById(described[1] as string), "which are on the page").not.toBeNull()
    expect(item("b").getAttribute("tabindex"), "the rune's in the default's place").toBe("-1")
    expect(item("b").getAttribute("data-row"), "and any other name as on any ward").toBe("")
    // Through `with`: since behaviour-runes the two are a rune's props, the item's behaviour's, so `with`
    // carries them as it carries any rune's, where a Reorder row's binding once left them out.
    expect(item("c").style.color, "its own style is there").toBe("rgb(255, 0, 0)")
    expect(item("c").getAttribute("data-row"), "a rune's other names are carried").toBe("")
    expect(item("c").getAttribute("tabindex"), "the rune's tabindex, through with").toBe("-1")
    expect((item("c").getAttribute("aria-describedby") ?? "").split(" ")[0], "the rune's ids first, through with").toBe("hint")
  })

  it("HT11: they're on the element for as long as it's rendered: as it leaves, and hidden where it is", async () => {
    const [open, setOpen] = createSignal(true)
    let ward!: HookWard
    const Drawer = (): JSX.Element => {
      ward = createWard({ show: open }, fades, { props: { role: "dialog", "aria-modal": "true" } })
      return <aside data-drawer {...ward} />
    }
    const { host } = mount(() => <Drawer />)
    const drawer = host.querySelector<HTMLElement>("[data-drawer]") as HTMLElement
    const marked = (): ReadonlyArray<string | null> => [drawer.getAttribute("role"), drawer.getAttribute("aria-modal")]
    await until(() => opacityOf(drawer) >= 0.99, 2000, "it landed")
    setOpen(false)
    flush()
    await until(() => opacityOf(drawer) < 0.9, 1000, "it's leaving")
    expect(ward.mounted(), "still there as it leaves").toBe(true)
    expect(marked(), "and still marked").toEqual(["dialog", "true"])
    await until(() => !ward.mounted(), 2000, "its exit landed")
    expect(drawer.style.display, "hidden where it is").toBe("none")
    expect(marked(), "its attributes its element's still").toEqual(["dialog", "true"])
  })

  it("HT12: where the binding sets a name itself it keeps it: a ward that drags stays `draggable=\"false\"`", () => {
    const Piece = (): JSX.Element => {
      const piece = createWard({ drag: true }, { props: { draggable: "true", "data-kind": "piece" } })
      return <div data-piece {...piece} />
    }
    const { host } = mount(() => <Piece />)
    const piece = host.querySelector<HTMLElement>("[data-piece]") as HTMLElement
    expect(piece.getAttribute("draggable"), "the drag's own, which it needs").toBe("false")
    expect(piece.getAttribute("data-kind"), "the rune's other names are set").toBe("piece")
  })

  it("HT15: a `layoutId` twin's ward, made under a root of its own, carries them as any ward does", () => {
    const [marked, setMarked] = createSignal(false)
    const Card = (): JSX.Element => {
      const card = createWard({ layoutId: "ht-card" }, { props: { role: "dialog", "data-marked": marked } })
      return <article data-card {...card} />
    }
    const { host } = mount(() => <Card />)
    const card = host.querySelector<HTMLElement>("[data-card]") as HTMLElement
    expect([card.getAttribute("role"), card.hasAttribute("data-marked")]).toEqual(["dialog", false])
    setMarked(true)
    flush()
    expect(card.getAttribute("data-marked"), "and followed").toBe("")
  })
})
