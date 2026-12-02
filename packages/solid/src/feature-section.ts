/**
 * A section's **Features** (#511, ADR-0067), for the Solid 2 binding: a provider's own section (dom's
 * `Feature.makeSection`), kept by the provider (`provider.tsx`). `<LazyWardic>`'s sections, a context of
 * their own here, were deleted with it (probe: behaviour-runes, after the scopes round); Solid 1's stay
 * (`../../feature-section.ts`).
 *
 * @module
 */
import { isServer } from "@solidjs/web"
import type * as Cause from "effect/Cause"
import { getOwner, onCleanup } from "solid-js"
import * as Feature from "@wardic/dom/unstable/Feature"
import { reactivityIn } from "./solid-reactivity.ts"

/** A section under `parent`, made under the current owner (`makeSection`). */
export const sectionUnder = (
  parent: Feature.FeatureSection,
  registry: Feature.FeatureRegistry,
  prop: Feature.FeaturesProp | undefined,
  strict: boolean,
  report: (cause: Cause.Cause<unknown>) => void,
): Feature.FeatureSection => Feature.makeSection(parent, registry, prop, strict, report, { reactivity: reactivityIn(getOwner()), server: isServer, onCleanup })
