// `noscript: "css"` in a browser on Solid 2 (#1111): a page's server render shown in an `<iframe>` with no
// script (sandboxed without `allow-scripts`, where `scripting` is `none` in Chromium, Firefox and WebKit, as
// the grill's probe found), with scripts and no hydration, and hydrated. The app's CSS here: `.card` at half
// opacity, `.layered` the same in a layer as Tailwind's utilities are, and a switch's thumb moved by its
// checkbox's `:checked`.
//
// - NB1: with no script, an element shows its CSS: a plain class's and a layered one's.
// - NB2: with no script, a switch's thumb follows its checkbox, as its CSS says.
// - NB3 (guard): with scripts that haven't hydrated it, the starting look, as before.
// - NB4 (guard): with no script and no rule (a head that never came), the starting look, as before.
// - NB5 (the grill's Q5, as revised): with no script, an element playing an Appear animation shows its first
//   frame through its delay, not its CSS, and its target after.
// - NH1: hydrated, an element starts at its starting look and animates as before; once it's landed, its
//   style keeps nothing of the switch.
// - NH2 (Q5, as revised): hydrated, an element playing an Appear animation goes on from its CSS, with no jump
//   back, and keeps nothing of the switch.
// - NH3: hydrated, a Batch's member, whose client renders no Starting style: nothing of the switch once the
//   Batch draws it.
import { afterAll, describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import "./browser-commands.ts"
import { until } from "./browser-helpers.ts"
import { hydrateFixture2 } from "./hydrate.ts"
import * as Fixtures from "./noscript-fixtures.tsx"

const FILE = "./test/noscript-fixtures.tsx"

const APP_CSS = `<style>
.card { opacity: 0.5 }
@layer utilities { .layered { opacity: 0.5 } }
.thumb { display: inline-block; width: 10px; height: 10px; transform: none }
.peer:checked + .thumb { transform: translateX(20px) }
</style>`

const frames: Array<HTMLIFrameElement> = []

/** Options for {@link framed}: whether scripts run, and the server's head as the page gets it. */
interface Framed {
  readonly scripts: boolean
  readonly head?: (head: string) => string
}

/** `name`'s server render as a page in an `<iframe>`: same-origin, so the test reads it, and scripted or not. */
const framed = async (name: string, options: Framed): Promise<{ readonly at: (k: string) => HTMLElement; readonly view: Window }> => {
  const { html, head, error } = await commands.serverRender2(FILE, name, `${name}-${frames.length}`)
  if (error !== "") throw new Error(`server render of ${name} failed: ${error}`)
  let given = head
  if (options.head !== undefined) given = options.head(head)
  const frame = document.createElement("iframe")
  let sandbox = "allow-same-origin"
  if (options.scripts) sandbox = "allow-same-origin allow-scripts"
  frame.setAttribute("sandbox", sandbox)
  frames.push(frame)
  await new Promise<void>((loaded) => {
    frame.onload = () => loaded()
    frame.srcdoc = `<!doctype html><html><head>${APP_CSS}${given}</head><body>${html}</body></html>`
    document.body.append(frame)
  })
  const doc = frame.contentDocument!
  return { at: (k) => doc.querySelector<HTMLElement>(`[data-k="${k}"]`)!, view: frame.contentWindow! }
}

const read = (view: Window, el: HTMLElement) => {
  const style = view.getComputedStyle(el)
  return { opacity: style.opacity, transform: style.transform }
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

describe("noscript: \"css\" in a browser on Solid 2 (#1111)", () => {
  it("NB1: with no script, an element shows its CSS, a plain class's and a layered one's", async () => {
    const page = await framed("NFade", { scripts: false })
    expect(read(page.view, page.at("card"))).toEqual({ opacity: "0.5", transform: "none" })
    expect(read(page.view, page.at("layered"))).toEqual({ opacity: "0.5", transform: "none" })
  })

  it("NB2: with no script, a switch's thumb follows its checkbox", async () => {
    const page = await framed("NSwitch", { scripts: false })
    const thumb = page.at("thumb")
    expect(read(page.view, thumb).transform).toBe("none")
    ;(page.at("box") as HTMLInputElement).click()
    expect(read(page.view, thumb).transform, "moved by its CSS").toBe("matrix(1, 0, 0, 1, 20, 0)")
  })

  it("NB3 (guard): with scripts that haven't hydrated it, the starting look", async () => {
    const page = await framed("NFade", { scripts: true })
    expect(read(page.view, page.at("card"))).toEqual({ opacity: "0", transform: "matrix(1, 0, 0, 1, 0, 40)" })
    expect(read(page.view, page.at("layered"))).toEqual({ opacity: "0", transform: "matrix(1, 0, 0, 1, 0, 40)" })
  })

  it("NB4 (guard): with no script and no rule, the starting look", async () => {
    const page = await framed("NFade", { scripts: false, head: (head) => head.replace(/<style data-wardic-noscript[^>]*>[\s\S]*?<\/style>/, "") })
    expect(read(page.view, page.at("card"))).toEqual({ opacity: "0", transform: "matrix(1, 0, 0, 1, 0, 40)" })
  })

  it("NB5: with no script, an Appear element shows its first frame through its delay, then its target", async () => {
    const page = await framed("NAppear", { scripts: false })
    const late = page.at("late")
    expect(late.style.animation, "it plays one").toMatch(/^var\(--wardic-a/)
    expect(read(page.view, late).opacity, "in its delay: its first frame, not its CSS").toBe("0")
    await wait(1400)
    expect(read(page.view, late).opacity, "its target, held").toBe("1")
  })

  it("NH1: hydrated, it starts at its starting look and animates; landed, its style keeps nothing of the switch", async () => {
    const page = await hydrateFixture2("NFade", Fixtures.NFade, { file: FILE })
    const card = page.host.querySelector<HTMLElement>('[data-k="card"]')!
    expect(getComputedStyle(card).opacity, "its starting look as it hydrates").toBe("0")
    expect(await risesToOne(card), "rising from its starting look, with no jump back").toBe(true)
    expect(card.getAttribute("style") ?? "", "nothing of the switch").not.toMatch(/--wardic-(js|s-)/)
    page.dispose()
  })

  it("NH2: hydrated, an element playing an Appear animation goes on from its CSS, and keeps nothing of the switch", async () => {
    const page = await hydrateFixture2("NAppear", Fixtures.NAppear, { file: FILE })
    const late = page.host.querySelector<HTMLElement>('[data-k="late"]')!
    expect(await risesToOne(late), "through its delay, the Handoff and on, with no jump back").toBe(true)
    expect(late.getAttribute("style") ?? "", "nothing of the switch").not.toMatch(/--wardic-(js|s-)/)
    page.dispose()
  })

  it("NH3: hydrated, a Batch's member keeps nothing of the switch once the Batch draws it", async () => {
    const page = await hydrateFixture2("NBatch", Fixtures.NBatch, { file: FILE })
    const member = page.host.querySelector<HTMLElement>('[data-k="member"]')!
    expect(await risesToOne(member), "rising from its start, with no jump back").toBe(true)
    expect(member.getAttribute("style") ?? "", "nothing of the switch").not.toMatch(/--wardic-(js|s-)/)
    page.dispose()
  })
})

/** Whether `el`'s opacity rises to 1 with no frame below the last: no jump back to its CSS or its start. */
const risesToOne = async (el: HTMLElement): Promise<boolean> => {
  let last = Number(getComputedStyle(el).opacity)
  let rose = true
  await until(() => {
    const now = Number(getComputedStyle(el).opacity)
    if (now < last) rose = false
    last = now
    return now === 1
  }, 4000, "landing at full opacity")
  return rose
}

// The frames go with the file: each test's own is left on the page until then.
afterAll(() => {
  for (const frame of frames.splice(0)) frame.remove()
})
