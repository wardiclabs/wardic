// Focus within (#1110): `Recognizer.focus`'s `within` counts a focus on the target or inside it, as CSS's
// `:focus-within` does, and stays focused while focus moves between two elements inside it: that move's blur
// says focus stays within (`FocusLikeEvent.staysWithin`), and the focus after it decides. With `visible`, only a
// focus the Environment shows counts, as `:has(:focus-visible)`.
//
// - FW1: a focus inside counts, and the target's own; a blur that leaves ends it.
// - FW2: a move between two elements inside stays focused: no change between its blur and its focus.
// - FW3: with `visible`, a focus inside that doesn't show doesn't count, and a move to one ends it.
// - FW4 (guard): without `within`, a focus inside changes nothing, as before.
import * as InputSource from "@wardic/core/InputSource"
import * as Recognizer from "@wardic/core/Recognizer"
import { TestInput } from "@wardic/test"
import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Stream from "effect/Stream"

/** What `Recognizer.focus` with `options` tells of `events`: its first state, then each change. */
const told = (events: ReadonlyArray<InputSource.FocusLikeEvent>, options: Recognizer.FocusOptions) =>
  Effect.map(Stream.runCollect(Recognizer.focus(undefined, options)).pipe(Effect.provide(TestInput.layer([], events))), Array.from)

it.effect("FW1: a focus inside counts, and the target's own; a blur that leaves ends it", () =>
  Effect.gen(function* () {
    const events: ReadonlyArray<InputSource.FocusLikeEvent> = [
      { type: "focus", timeStamp: 0, fromTarget: false },
      { type: "blur", timeStamp: 10, fromTarget: false },
      { type: "focus", timeStamp: 20 },
      { type: "blur", timeStamp: 30 },
    ]
    expect(yield* told(events, { within: true })).toEqual([true, false, true, false])
  }))

it.effect("FW2: a move between two elements inside stays focused", () =>
  Effect.gen(function* () {
    const events: ReadonlyArray<InputSource.FocusLikeEvent> = [
      { type: "focus", timeStamp: 0, fromTarget: false },
      // Tab to the next element inside: its blur says focus stays within, then that one's focus.
      { type: "blur", timeStamp: 10, fromTarget: false, staysWithin: true },
      { type: "focus", timeStamp: 10, fromTarget: false },
      // Then out.
      { type: "blur", timeStamp: 20, fromTarget: false, staysWithin: false },
    ]
    expect(yield* told(events, { within: true }), "on once, off once").toEqual([true, false])
    // To the target itself and back inside: still within.
    const throughOwn: ReadonlyArray<InputSource.FocusLikeEvent> = [
      { type: "focus", timeStamp: 0, fromTarget: false },
      { type: "blur", timeStamp: 10, fromTarget: false, staysWithin: true },
      { type: "focus", timeStamp: 10 },
      { type: "blur", timeStamp: 20, staysWithin: true },
      { type: "focus", timeStamp: 20, fromTarget: false },
    ]
    expect(yield* told(throughOwn, { within: true })).toEqual([true])
  }))

it.effect("FW3: with visible, a focus inside that doesn't show doesn't count, and a move to one ends it", () =>
  Effect.gen(function* () {
    const events: ReadonlyArray<InputSource.FocusLikeEvent> = [
      { type: "focus", timeStamp: 0, fromTarget: false, visible: false },
      { type: "blur", timeStamp: 10, fromTarget: false, staysWithin: true },
      { type: "focus", timeStamp: 10, fromTarget: false, visible: true },
      // A click on another element inside: it doesn't show, as `:has(:focus-visible)` then fails.
      { type: "blur", timeStamp: 20, fromTarget: false, staysWithin: true },
      { type: "focus", timeStamp: 20, fromTarget: false, visible: false },
    ]
    expect(yield* told(events, { within: true, visible: true })).toEqual([false, true, false])
    expect(yield* told(events, { within: true }), "any focus: on throughout").toEqual([true])
  }))

it.effect("FW4 (guard): without within, a focus inside changes nothing", () =>
  Effect.gen(function* () {
    const events: ReadonlyArray<InputSource.FocusLikeEvent> = [
      { type: "focus", timeStamp: 0, fromTarget: false },
      { type: "blur", timeStamp: 10, fromTarget: false },
      { type: "focus", timeStamp: 20 },
    ]
    expect(yield* told(events, {})).toEqual([false, true])
  }))
