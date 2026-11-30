/** A seeded generator of numbers in [0, 1), so every run of a test that draws from it checks the same values. */
export const seeded = (seed: number): (() => number) => {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}
