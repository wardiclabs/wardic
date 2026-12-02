import { colourOf, FAMILIES, type FamilyId, familyName, type Glaze } from "@wardic/example-storefront-shared/glazes"
import { type GlazeYear, highest, type MeasureId, MEASURES, YEAR } from "@wardic/example-storefront-shared/year"
import { createBatch, stagger } from "@wardic/solid"
import { Presence } from "@wardic/solid/hooks"
import { createEffect, createMemo, createSignal, For, Show } from "solid-js"
import { wordOf } from "~/lib/words.ts"

/** The plot's edges in the chart's own units: room on the left for the axis's numbers, below for its words. */
const PLOT = { left: 52, right: 620, top: 16, bottom: 312 }

/** Across: the palest glazes on the left, the darkest on the right. */
const xOf = (glaze: Glaze) => PLOT.left + ((92 - glaze.lightness) / 82) * (PLOT.right - PLOT.left)

// A point as it comes and as it goes: shrunk to nothing.
const GONE = { scale: 0, opacity: 0 }
// The points travel on one spring, a moment apart.
const WAVE = { type: "spring", visualDuration: 0.5, bounce: 0.2, delay: stagger(0.002) } as const
// And leave quicker than they came.
const AWAY = { duration: 0.2, delay: stagger(0.002) } as const
// Under the pointer, a point doubles.
const POINTED = { scale: 2, transition: { duration: 0.15 } } as const

/**
 * The studio's year, a glaze a point, as state.
 *
 * - `measure()` and `family()` are what the chart shows, and `show(measure)` and `pick(family)` change them.
 * - `shown()` is the glazes of the family picked, `top()` the measure's highest, the axis's end, and
 *   `yOf(glaze)` how high a glaze's point is drawn for the measure.
 * - `pointed()` is the glaze under the pointer, and `point(glaze)` says which it is, or none.
 */
export function createStudioYear() {
  const [measure, setMeasure] = createSignal<MeasureId>("sold")
  const [family, setFamily] = createSignal<FamilyId | "all">("all")
  const [pointed, setPointed] = createSignal<GlazeYear>()
  const shown = createMemo(() => YEAR.filter((one) => family() === "all" || one.glaze.family === family()))
  const top = createMemo(() => highest(measure()))
  return {
    measure,
    family,
    show: (next: MeasureId) => void setMeasure(next),
    pick: (next: FamilyId | "all") => void setFamily(next),
    shown,
    top,
    yOf: (one: GlazeYear) => PLOT.bottom - (one[measure()] / top()) * (PLOT.bottom - PLOT.top),
    pointed,
    point: (one: GlazeYear | undefined) => void setPointed(one),
  }
}

export default function StudioYear() {
  const year = createStudioYear()
  // One Batch of SVG circles, so a measure or a family is one change for all of them: `points.member(id)`
  // is a glaze's handle, spread on its circle. Keyed by glaze: a new measure moves every point up or
  // down in one change, from where it is; a family picked shrinks the rest away, and brings them back
  // from the axis.
  const points = createBatch({
    each: year.shown,
    key: (one) => one.glaze.id,
    initial: (one) => ({ x: xOf(one.glaze), y: PLOT.bottom, ...GONE }),
    animate: (one) => ({ x: xOf(one.glaze), y: year.yOf(one), scale: 1, opacity: 1 }),
    transition: WAVE,
    exit: { ...GONE, transition: AWAY },
    whileHover: POINTED,
  })
  // The Batch tells of each hover: the glaze under the pointer is the caption's.
  createEffect(points.when("hoverStart"), ({ item }) => {
    year.point(item as GlazeYear)
  })
  createEffect(points.when("hoverEnd"), () => {
    year.point(undefined)
  })
  // The measure shown, its name and unit: read by the axis, the caption and the table.
  const named = createMemo(() => MEASURES.find((one) => one.id === year.measure())!)
  const said = (one: GlazeYear) => `${named().unit}${one[year.measure()]}`

  return (
    <figure class="chart">
      <div class="chart-tools">
        <div class="segmented chart-measures" role="group" aria-label="Measure">
          <For each={MEASURES}>
            {(one) => (
              <button aria-pressed={wordOf(year.measure() === one.id)} onClick={() => year.show(one.id)}>
                {one.name}
              </button>
            )}
          </For>
        </div>
        <div class="chips" role="group" aria-label="Family">
          <For each={[{ id: "all", name: "All" } as const, ...FAMILIES]}>
            {(one) => (
              <button class="chip" aria-pressed={wordOf(year.family() === one.id)} onClick={() => year.pick(one.id)}>
                {one.name}
              </button>
            )}
          </For>
        </div>
      </div>
      <svg class="chart-plot" viewBox="0 0 640 352" aria-hidden="true">
        <line class="chart-axis" x1={PLOT.left} y1={PLOT.bottom} x2={PLOT.right} y2={PLOT.bottom} />
        <line class="chart-axis" x1={PLOT.left} y1={PLOT.top} x2={PLOT.left} y2={PLOT.bottom} />
        <For each={[0, 0.5, 1]}>
          {(share) => (
            <text class="chart-tick" x={PLOT.left - 8} y={PLOT.bottom - share * (PLOT.bottom - PLOT.top) + 4} text-anchor="end">
              {named().unit}
              {Math.round(share * year.top())}
            </text>
          )}
        </For>
        <text class="chart-tick" x={PLOT.left} y={PLOT.bottom + 26}>
          ← paler glazes
        </text>
        <text class="chart-tick" x={PLOT.right} y={PLOT.bottom + 26} text-anchor="end">
          darker glazes →
        </text>
        {/* The one boundary here. A Batch plays its members' exits itself, and what keeps a leaving
            point's circle on the page until its exit lands is above it. */}
        <Presence>
          <For each={year.shown()}>{(one) => <circle class="chart-point" r="4" fill={colourOf(one.glaze)} {...points.member(one.glaze.id)} />}</For>
        </Presence>
      </svg>
      <figcaption class="chart-caption">
        <Show when={year.pointed()} fallback={<span class="muted">Point at a glaze to read it.</span>}>
          {(one) => (
            <>
              <span class="glaze-chip" style={{ background: colourOf(one().glaze) }} />
              <strong>{one().glaze.name}</strong> · {named().name.toLowerCase()}: {said(one())}
            </>
          )}
        </Show>
      </figcaption>
      {/* The chart as a table, for a screen reader, or to read the numbers. */}
      <details class="chart-numbers">
        <summary>The numbers</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Glaze</th>
              <th scope="col">Family</th>
              <th scope="col">{named().name}</th>
            </tr>
          </thead>
          <tbody>
            <For each={year.shown()}>
              {(one) => (
                <tr>
                  <td>{one.glaze.name}</td>
                  <td>{familyName(one.glaze.family)}</td>
                  <td>{said(one)}</td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </details>
    </figure>
  )
}
