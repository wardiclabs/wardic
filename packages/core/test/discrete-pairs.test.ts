// A key's Discrete pair, told to the binding's teller (#1107): a pair no kind reads both ends of, through a leg's
// planner (`animateValues`) and a Key rule's `next`, with the key and the registry's `resolve`; never a pair
// that blends, or one a Key rule takes. What's said of it, and how often, is the teller's: `resolve` says which
// ends a kind reads on its own (`isDiscrete`).
import * as Interpolator from "@wardic/core/Interpolator"
import * as InterpolatorRegistry from "@wardic/core/InterpolatorRegistry"
import * as Machine from "@wardic/core/Machine"
import * as DiscretePairs from "@wardic/core/unstable/DiscretePairs"
import type * as Values from "@wardic/core/Values"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { expect, it } from "@effect/vitest"

/** Whether `resolve` reads `value` on its own. */
const readAlone = (resolve: InterpolatorRegistry.ResolveByValue, value: number | string) =>
  Effect.map(resolve(value, value), (blend) => !DiscretePairs.isDiscrete(blend))

/** What the teller heard, as `key: from → to (from read, to read)`, building a leg from `from` to `to` under `rules`. */
const toldOf = (from: Values.Values, to: Values.Values, rules: ReadonlyArray<InterpolatorRegistry.KeyRule> = []) =>
  Effect.gen(function* () {
    const heard: Array<string> = []
    const tell: DiscretePairs.Tell = (key, a, b, resolve) =>
      Effect.gen(function* () {
        const aRead = yield* readAlone(resolve, a)
        const bRead = yield* readAlone(resolve, b)
        heard.push(`${key}: ${String(a)} → ${String(b)} (${String(aRead)}, ${String(bRead)})`)
      })
    yield* Machine.animateValues(from, to, { duration: 0.1 }).pipe(
      Effect.provideService(DiscretePairs.DiscretePairs, tell),
      Effect.provide(Layer.effect(InterpolatorRegistry.InterpolatorRegistry)(InterpolatorRegistry.make(Interpolator.defaults, rules))),
    )
    return heard
  })

/** A rule taking `key` that blends it to its target at once. */
const takes = (key: string): InterpolatorRegistry.KeyRule => ({
  name: "takes",
  blend: (k, _from, to) => {
    if (k !== key) return Option.none()
    return Option.some(Effect.succeed((): number | string => to))
  },
})

/** A rule taking `key` that hands it on through `next` as `as` → `to`. */
const handsOn = (key: string, as: string): InterpolatorRegistry.KeyRule => ({
  name: "hands on",
  blend: (k, _from, to, _resolve, next) => {
    if (k !== key) return Option.none()
    return Option.some(next(k, as, to))
  },
})

it.effect("DP1: a Discrete pair is told with its key, and its resolve says which end a kind reads: a string's, a number's, neither", () =>
  Effect.gen(function* () {
    expect(yield* toldOf({ marginLeft: "auto" }, { marginLeft: "10px" })).toEqual(["marginLeft: auto → 10px (false, true)"])
    expect(yield* toldOf({ zIndex: 1 }, { zIndex: "auto" })).toEqual(["zIndex: 1 → auto (true, false)"])
    expect(yield* toldOf({ display: "flex" }, { display: "grid" })).toEqual(["display: flex → grid (false, false)"])
  }),
)

it.effect("DP2: a pair that blends and one a Key rule takes are told nothing", () =>
  Effect.gen(function* () {
    expect(yield* toldOf({ width: "0px", x: 0 }, { width: "10px", x: 5 }), "both blend").toEqual([])
    expect(yield* toldOf({ glow: "auto" }, { glow: "10px" }, [takes("glow")]), "a rule's").toEqual([])
  }),
)

it.effect("DP3: a pair a Key rule hands on through next is told by value, with the key", () =>
  Effect.gen(function* () {
    expect(yield* toldOf({ glow: "0px" }, { glow: "10px" }, [handsOn("glow", "auto")])).toEqual(["glow: auto → 10px (false, true)"])
  }),
)
