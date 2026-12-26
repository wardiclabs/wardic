// Presence across shadow roots on Solid 2 (#1172): a Wardic element in a web component's shadow root inside an
// `<AnimatePresence>` child leaves with the child.
//
// Each element here is drawn by a component into its own shadow root, made in that component as the rest of it is, so
// it stays in the child's Solid tree and on the page as the child leaves. A `<Portal>` into the shadow root can't hold
// one there: Solid ends a leaving child's component as its leave starts, and a Portal takes its content off the page
// then, in a shadow root or not.
//
// - SP1: a `wardic.p` with an `exit` in a shadow root inside a leaving child runs its exit, and the child stays on the
//   page until it lands.
// - SP2: a leaving child whose exit staggers its Variant children, with one before a host, one in the host's shadow
//   root, and one among the host's own children: they start to leave in that order, a stagger apart.
// - SP3: a `usePresence()` on an element in a shadow root inside a leaving child: its `next("leave")` resolves, and it
//   keeps the child on the page until `safeToRemove()`.
// - SP4: under `<AnimatePresence mode="wait">`, a `wardic.p` in a shadow root inside the entering child starts its
//   entrance once the leaving child has gone and the entering one is on the page, not while it's held off it.
import type { JSX } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { AnimatePresence, type PresenceExit, usePresence, wardic, WardicProvider } from "@wardic/solid"
import { children, createSignal, flush, Show, untrack } from "solid-js"
import { describe, expect, it } from "vitest"
import { opacityOf, raf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

/**
 * A host whose open shadow root draws `children`, and whose light DOM holds `light`, drawn at the root's `<slot>`: as a
 * component draws part of itself into its own shadow root, each made here, in its Solid tree.
 */
const Shadowed = (props: { readonly children: JSX.Element; readonly light?: JSX.Element }): JSX.Element => {
  const inside = children(() => props.children)
  const light = children(() => props.light)
  const host = document.createElement("div")
  // Read once, as the component is made: what it draws there never changes.
  untrack(() => {
    host.attachShadow({ mode: "open" }).append(...(inside.toArray() as Array<Node>), document.createElement("slot"))
    host.append(...(light.toArray() as Array<Node>))
  })
  return host
}

/** `ui` under the page's one provider, inside an `<AnimatePresence>`. */
const mountPresence = (ui: () => JSX.Element, wait = false) =>
  mount(() => (
    <WardicProvider env={DomLive}>
      <section>
        <Show when={wait} fallback={<AnimatePresence>{ui()}</AnimatePresence>}>
          <AnimatePresence mode="wait">{ui()}</AnimatePresence>
        </Show>
      </section>
    </WardicProvider>
  ))

/** Whether `el` is on the page partway through a fade. */
const fading = (el: HTMLElement): boolean => el.isConnected && opacityOf(el) > 0.05 && opacityOf(el) < 0.95

describe("presence across shadow roots on Solid 2 (#1172)", () => {
  it("SP1: a wardic.p with an exit in a shadow root inside a leaving child runs it, and the child stays until it lands", async () => {
    const [open, setOpen] = createSignal(true)
    let inner!: HTMLElement
    const { host } = mountPresence(() => (
      <Show when={open()}>
        <wardic.article data-page>
          <Shadowed>
            <wardic.p
              ref={(el: HTMLElement) => (inner = el)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { type: "tween", duration: 0.4 } }}
            >
              inside
            </wardic.p>
          </Shadowed>
        </wardic.article>
      </Show>
    ))
    const page = host.querySelector<HTMLElement>("[data-page]")!
    await until(() => opacityOf(inner) >= 0.99, 3000, "inside, in")
    setOpen(false)
    flush()
    expect(page.isConnected, "kept on the page as it leaves").toBe(true)
    let innerFaded = false
    await until(
      () => {
        if (fading(inner)) innerFaded = true
        return !page.isConnected
      },
      5000,
      "the page gone",
    )
    expect(innerFaded, "the element in the shadow root ran its exit").toBe(true)
  })

  it("SP2: a staggered exit's Variant children before a host, in its shadow root and among its children leave in that order", async () => {
    const [open, setOpen] = createSignal(true)
    const named: Record<string, HTMLElement> = {}
    const Follower = (props: { readonly name: string }): JSX.Element => (
      <wardic.p
        ref={(el: HTMLElement) => (named[props.name] = el)}
        variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }}
        transition={{ type: "tween", duration: 0.3, ease: "linear" }}
      >
        {props.name}
      </wardic.p>
    )
    const { host } = mountPresence(() => (
      <Show when={open()}>
        <wardic.article
          data-page
          variants={{ hidden: { opacity: 0, transition: { staggerChildren: 0.2 } }, shown: { opacity: 1 } }}
          initial="hidden"
          animate="shown"
          exit="hidden"
        >
          <Follower name="before" />
          <Shadowed light={<Follower name="among its children" />}>
            <Follower name="in its shadow root" />
          </Shadowed>
        </wardic.article>
      </Show>
    ))
    const page = host.querySelector<HTMLElement>("[data-page]")!
    const names = ["before", "in its shadow root", "among its children"]
    await until(() => names.every((name) => opacityOf(named[name]!) >= 0.99), 3000, "all in")
    setOpen(false)
    flush()
    const started: Record<string, number> = {}
    while (page.isConnected) {
      const now = await raf()
      for (const name of names) if (started[name] === undefined && opacityOf(named[name]!) < 0.95) started[name] = now
    }
    expect(Object.keys(started), "each started to leave").toEqual(names)
    const [first, second, third] = names.map((name) => started[name]!)
    expect(second! - first!, "the one in the shadow root a stagger after the one before the host").toBeGreaterThan(120)
    expect(third! - second!, "the host's own child a stagger after it").toBeGreaterThan(120)
  })

  it("SP3: a usePresence on an element in a shadow root inside a leaving child hears its leave, and holds the child until safeToRemove", async () => {
    const [open, setOpen] = createSignal(true)
    let exit!: PresenceExit
    const Inner = (): JSX.Element => {
      exit = usePresence()
      return <p ref={exit}>inside</p>
    }
    const { host } = mountPresence(() => (
      <Show when={open()}>
        <wardic.article data-page>
          <Shadowed>
            <Inner />
          </Shadowed>
        </wardic.article>
      </Show>
    ))
    const page = host.querySelector<HTMLElement>("[data-page]")!
    await raf()
    let left = false
    void exit.next("leave").then(() => {
      left = true
    })
    setOpen(false)
    flush()
    await until(() => left, 2000, "told its leave")
    for (let i = 0; i < 6; i++) await raf()
    expect(page.isConnected, "held on the page").toBe(true)
    exit.safeToRemove()
    await until(() => !page.isConnected, 2000, "gone once released")
  })

  it("SP4: under mode=\"wait\", a wardic.p in a shadow root inside the entering child enters once that child is on the page", async () => {
    const [which, setWhich] = createSignal<"leaving" | "entering">("leaving")
    let inner!: HTMLElement
    const { host } = mountPresence(
      () => (
        <>
          <Show when={which() === "leaving"}>
            <wardic.article exit={{ opacity: 0, transition: { type: "tween", duration: 0.5 } }}>leaving</wardic.article>
          </Show>
          <Show when={which() === "entering"}>
            <wardic.article data-entering>
              <Shadowed>
                <wardic.p
                  ref={(el: HTMLElement) => (inner = el)}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ type: "tween", duration: 0.2, ease: "linear" }}
                >
                  inside
                </wardic.p>
              </Shadowed>
            </wardic.article>
          </Show>
        </>
      ),
      true,
    )
    await raf()
    setWhich("entering")
    flush()
    await until(() => host.querySelector("[data-entering]") !== null, 3000, "on the page once the other has gone")
    expect(opacityOf(inner), "its entrance just starting, not run while it was held off the page").toBeLessThan(0.5)
    await until(() => opacityOf(inner) >= 0.99, 2000, "in")
  })
})
