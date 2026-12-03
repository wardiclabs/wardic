/**
 * The Solid docs' version, on each Solid page (solid-next): this site's, marked, and a link to the same
 * page on the other's. Each version is a site of its own, so the sidebar doesn't grow a section for it.
 */
import { For } from "solid-js"
import { SOLID_VERSIONS, THIS_VERSION, versionHref } from "~/lib/versions.ts"

/** The current version's link is the page itself. */
const CURRENT: Record<"true" | "false", "page" | undefined> = { true: "page", false: undefined }

export function VersionSelect(props: { readonly path: string }) {
  return (
    <nav class="version-select" aria-label="Solid docs version">
      <span class="version-select-label">Version</span>
      <For each={SOLID_VERSIONS}>
        {(version) => (
          <a href={versionHref(version, props.path)} aria-current={CURRENT[`${version.id === THIS_VERSION}`]}>
            {version.label} <span class="version-select-note">{version.note}</span>
          </a>
        )}
      </For>
    </nav>
  )
}
