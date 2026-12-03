// Development's checks on where a hook ward is made and how it's placed (solid-next, step 2 of the skill
// grill's order, Q20): each fires once on its misuse, and never on the forms written as the skill says.
//
// - WK1: a ward made with no owner (outside a component or a root) throws WARDIC_WARD_WITHOUT_OWNER, on
//   Solid's channel once: where Solid's own error ("Context can only be accessed under a reactive root")
//   named neither the call nor the fix.
// - WK2: one made in a component, or in a root, isn't.
// - WK5: a `style` beside the spread, replacing the ward's, is WARDIC_STYLE_BESIDE_SPREAD, once.
// - WK6: a style given through `ward.with({ style })`, or as the ward's own `style`, isn't.
//
// WK3 and WK4, WARDIC_WARD_NEVER_PLACED (a ward spread on nothing by its owner's settle), went back to the
// owner: it fired on a ward spread inside a `<Show>` closed at the settle, a dialog's, made where it's drawn.
import { createRoot, OBSERVE, type DiagnosticEvent } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import { createWard } from "../src/hooks/index.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"
import { settle } from "./reorder-scene.tsx"

const BOX = { width: "40px", height: "40px" } as const

/** How many times Solid's channel carried `code` while `run` ran and settled. Its prints kept off the console. */
const timesDuring = async (code: string, run: () => void): Promise<number> => {
  const capture = OBSERVE!.diagnostics.capture()
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  let events: ReadonlyArray<DiagnosticEvent> = []
  try {
    run()
    await settle()
  } finally {
    events = capture.stop()
    warn.mockRestore()
  }
  return events.filter((event) => (event.code as string) === code).length
}

describe("development's checks on a hook ward's making and placing", () => {
  it("WK1: a ward made with no owner throws WARDIC_WARD_WITHOUT_OWNER, on the channel once", async () => {
    const code = "WARDIC_WARD_WITHOUT_OWNER"
    allowDiagnostic(code, "WK1 makes it on purpose")
    let thrown = ""
    const times = await timesDuring(code, () => {
      try {
        createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
      } catch (error) {
        thrown = String(error)
      }
    })
    expect(thrown, "its code first, and what to do").toMatch(/\[WARDIC_WARD_WITHOUT_OWNER\] .*Make it in the component that draws its Subject/)
    expect(times).toBe(1)
  })

  it("WK2: a ward made in a component, or in a root, isn't", async () => {
    const times = await timesDuring("WARDIC_WARD_WITHOUT_OWNER", () => {
      const Card = () => {
        const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        return <div {...card} />
      }
      mount(() => <Card />)
      createRoot((dispose) => {
        const card = createWard({ animate: { opacity: 1 } })
        mount(() => <div {...card} />)
        return dispose
      })
    })
    expect(times).toBe(0)
  })

  it("WK5: a style beside the spread, replacing the ward's, is WARDIC_STYLE_BESIDE_SPREAD, once", async () => {
    const code = "WARDIC_STYLE_BESIDE_SPREAD"
    allowDiagnostic(code, "WK5 makes it on purpose")
    const times = await timesDuring(code, () => {
      const Card = () => {
        const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        return <div {...card} style={BOX} />
      }
      mount(() => <Card />)
    })
    expect(times).toBe(1)
  })

  it("WK6: a style through ward.with({ style }), or as the ward's own, isn't", async () => {
    const times = await timesDuring("WARDIC_STYLE_BESIDE_SPREAD", () => {
      const Given = () => {
        const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        return <div {...card.with({ style: BOX })} />
      }
      const Own = () => {
        const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, style: BOX })
        return <div {...card} />
      }
      mount(() => (
        <>
          <Given />
          <Own />
        </>
      ))
    })
    expect(times).toBe(0)
  })
})
