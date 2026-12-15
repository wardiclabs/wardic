// Solid 2's reactivity for the binding-free modules (`src/solid-reactivity.ts`), where its own rules decide
// what a module sees.
//
// - SRW1 (#1124's PR 4, Q24): a scoped watch, a ward's for its life, is an effect under the ward's owner
//   itself, no root of its own: a re-run of the computation it's made in leaves it, and the owner's end ends it.
import { createEffect, createMemo, createRoot, createSignal, flush } from "solid-js"
import { describe, expect, it } from "vitest"
import { endableOwnerHere, reactivityIn } from "../src/solid-reactivity.ts"

describe("Solid 2's reactivity for core", () => {
  it("SRW1: a scoped watch outlives a re-run of the computation it's made in, and ends with its ward's owner", () => {
    const heard: Array<number> = []
    const [value, setValue] = createSignal(0)
    const [turn, setTurn] = createSignal(0)
    const { end, dispose } = createRoot((disposeRoot) => {
      const ward = endableOwnerHere()
      const reactivity = reactivityIn(ward.owner)
      let made = false
      // A computation that makes the watch at its first run, as a `style` read makes a Live value's.
      const reads = createMemo(() => {
        const now = turn()
        if (!made) {
          made = true
          reactivity.watchScoped?.(value, (next) => heard.push(next))
        }
        return now
      })
      createEffect(reads, () => undefined)
      return { end: ward.end, dispose: disposeRoot }
    })
    flush()
    setValue(1)
    flush()
    expect(heard).toEqual([1])
    // The computation it was made in runs again: the watch is the ward's, and stays.
    setTurn(1)
    flush()
    setValue(2)
    flush()
    expect(heard).toEqual([1, 2])
    // Its ward's owner ends: so does the watch.
    end()
    setValue(3)
    flush()
    expect(heard).toEqual([1, 2])
    dispose()
  })
})
