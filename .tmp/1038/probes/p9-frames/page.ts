// PROTOTYPE, throwaway (#1038 slice 0, P9): the harness's landing page, which does nothing. `drive.mjs`
// builds the probe itself (`build.ts`: this worktree has no node_modules, so `run.mjs`'s `bun build`
// can't resolve `@wardic/*`), serves it cross-origin isolated (5 µs timers), and opens one page per cell.
;(window as any).__log = []
