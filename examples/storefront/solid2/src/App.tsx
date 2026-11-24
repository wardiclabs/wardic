/**
 * The storefront showcase on Solid 2 (#296): the router over the file routes, every page inside the
 * shop's frame. No `<WardicProvider>` (probe: hooks-first): the hooks need nothing set up, and one
 * `<WardicConfig>` follows the header's reduced-motion switch.
 */
import "@wardic/example-storefront-shared/styles.css"
// The one setting the page gives, `strict`, with the elements of the examples still on `w.*`: given as
// this module loads, before anything renders.
import "~/lib/wardic.ts"
import { WardicConfig } from "@wardic/solid"
import type { JSX } from "@solidjs/web"
import { Loading } from "solid-js"
import { Seo } from "~/components/Seo.tsx"
import { Shell } from "~/components/Shell.tsx"
import { PreferencesProvider, usePreferences } from "~/lib/preferences.tsx"
import { Router } from "~/router.ts"

const REDUCED: Record<string, "always" | "user"> = { true: "always", false: "user" }

/**
 * The header's "Reduce motion" switch, for every page: a visitor's own setting, read at each request,
 * which a module's setup can't hold on a server. The one Wardic component at the root, and an optional one.
 */
function Motion(props: { readonly children: JSX.Element }) {
  const preferences = usePreferences()
  return <WardicConfig reducedMotion={REDUCED[String(preferences.reduceMotion())]}>{props.children}</WardicConfig>
}

export default function App() {
  return (
    <PreferencesProvider>
      <Motion>
        <Router>
          {(props) => (
            <Shell>
              <Seo />
              <Loading fallback={<main class="page hero muted">Loading…</main>}>{props.children}</Loading>
            </Shell>
          )}
        </Router>
      </Motion>
    </PreferencesProvider>
  )
}
