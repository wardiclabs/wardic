/**
 * The Solid docs' versions (solid-next): each a deploy of its own branch's site, its samples typechecked
 * and its demos run against that branch's code, so a version is a site of its own, not a section of the
 * sidebar. The selector on a Solid page links the same page on the other.
 *
 * @module
 */

export interface SolidVersion {
  readonly id: "2.x" | "next"
  /** What the selector says. */
  readonly label: string
  /** A word on what it is, beside the label. */
  readonly note: string
  /** Where it's served. */
  readonly origin: string
}

export const SOLID_VERSIONS: ReadonlyArray<SolidVersion> = [
  { id: "2.x", label: "2.x", note: "stable", origin: "https://wardic.dev" },
  // The Pages project's branch address, which follows solid-next's latest deploy (docs/research/solid-next-prereleases.md).
  { id: "next", label: "next", note: "hooks, prerelease", origin: "https://solid-next.wardic-docs.pages.dev" },
]

/** This site's version: solid-next's. */
export const THIS_VERSION: SolidVersion["id"] = "next"

/** The Solid pages, which the selector is on: the Solid 2 start and the Solid reference. */
export const isSolidPage = (path: string): boolean => path === "/start/solid-2" || path === "/reference/solid" || path.startsWith("/reference/solid/")

/** Pages only next has, by their path's start, each with the page 2.x has in its place. */
const NEXT_ONLY: ReadonlyArray<readonly [prefix: string, instead: string]> = [["/reference/solid/hooks", "/reference/solid"]]

/** `path` on `version`'s site: this site's own path, else the other's same page, or its nearest where it has none. */
export const versionHref = (version: SolidVersion, path: string): string => {
  if (version.id === THIS_VERSION) return path
  const instead = NEXT_ONLY.find(([prefix]) => version.id === "2.x" && (path === prefix || path.startsWith(`${prefix}/`)))
  if (instead !== undefined) return `${version.origin}${instead[1]}`
  return `${version.origin}${path}`
}
