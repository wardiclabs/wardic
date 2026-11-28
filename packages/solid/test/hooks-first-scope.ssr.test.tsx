// A presence scope on a server (probe: hooks-first, the gap grill's Q9): one made as a module loads is
// shared by every request there, so it keeps nothing of any render. Nothing leaves on a server.
//
// - HW4: a module's scope given to a `<Presence>`, two renders one after the other: each renders its
//   own child, the scope says nothing is leaving, and it carries nothing more after them than before.
import { type JSX, renderToString } from "@solidjs/web"
import { describe, expect, it } from "vitest"
import { createPresenceScope, createWard, Presence } from "../src/hooks/index.ts"

// As `src/lib/pages.ts` would make it: under no owner, as the module loads.
const pages = createPresenceScope({ pop: true })

const Page = (props: { readonly name: string }): JSX.Element => {
  const page = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })
  return (
    <p data-page={props.name} {...page}>
      {props.name}
    </p>
  )
}

const render = (name: string): string =>
  renderToString(() => (
    <main>
      <Presence scope={pages}>
        <Page name={name} />
      </Presence>
    </main>
  ))

describe("a presence scope on a server (probe: hooks-first)", () => {
  it("HW4: a module's scope, two renders: each its own child, nothing leaving, nothing kept", () => {
    const before = Reflect.ownKeys(pages)
    const first = render("a")
    const second = render("b")
    expect(first, "the first render's child").toContain('data-page="a"')
    expect(second, "the second's").toContain('data-page="b"')
    expect(second, "and nothing of the first's").not.toContain('data-page="a"')
    expect(pages.exiting(), "nothing leaves on a server").toBe(false)
    expect(Reflect.ownKeys(pages), "nothing added to the scope by either render").toEqual(before)
  })
})
