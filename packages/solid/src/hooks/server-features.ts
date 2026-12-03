/**
 * Every Feature, for a server render of the hooks (solid-next): what `#server-features` is in any build
 * but a browser's (`package.json`'s `imports`). A browser build resolves it to
 * `server-features.client.ts`, which has none, so no Feature is in a page's first chunk: each is a chunk of
 * its own, fetched the first time a ward asks for it (`auto.ts`).
 *
 * @module
 */
// A bundler that keeps a module a dead branch imports (Vite 8's Rolldown, where `isServer` folds after
// the chunks are made) put every Feature in the first chunk when `auto.ts` imported `features/All` itself:
// 133.5 KB gzip against 109.7 for the pack check's compiled fixture. Vite 6's Rollup drops it first.
export { ALL } from "@wardic/dom/unstable/features/All"
