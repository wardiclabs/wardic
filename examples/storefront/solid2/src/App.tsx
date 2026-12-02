/**
 * The storefront showcase on Solid 2 (#296): the router over the file routes, every page inside the
 * shop's frame. No `<WardicProvider>` (probe: hooks-first): the hooks need nothing set up, and one config
 * scope follows the header's reduced-motion switch.
 */
import "@wardic/example-storefront-shared/styles.css"
// The one setting the page gives, `strict`: given as this module loads, before anything renders.
import "~/lib/wardic.ts"
import { createConfigScope } from "@wardic/solid/hooks"
import type { JSX } from "@solidjs/web"
import { Loading } from "solid-js"
import { Seo } from "~/components/Seo.tsx"
import { Shell } from "~/components/Shell.tsx"
import { PreferencesProvider, usePreferences } from "~/lib/preferences.tsx"
import { wordOf } from "~/lib/words.ts"
import { Router } from "~/router.ts"

const REDUCED = { true: "always", false: "user" } as const

/**
 * The header's "Reduce motion" switch, for every page: a visitor's own setting, read at each request,
 * which a page's setup can't hold on a server, where its module serves every request. So a config scope,
 * made here, in the request's own component, with every page built inside its `within`.
 */
function Motion(props: { readonly children: JSX.Element }) {
  const preferences = usePreferences()
  const motion = createConfigScope({ reducedMotion: () => REDUCED[wordOf(preferences.reduceMotion())] })
  return motion.within(() => props.children)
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
