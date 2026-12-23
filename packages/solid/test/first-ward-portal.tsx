// What #1166's two tests share, PF1 and PF2, each in a file of its own for a page of its own: a panel that fades in,
// and a tree mounted with it as the page's first ward, read as it renders and enters.
import type { JSX } from "@solidjs/web"
import { flush } from "solid-js"
import { expect } from "vitest"
import { createWard } from "../src/hooks/index.ts"
import { recordErrors, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

/** A panel that fades in as it's shown and out as it leaves. */
export const Panel = (): JSX.Element => {
  const panel = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.1 } })
  return <div data-panel {...panel} />
}

/** `tree` mounted, its {@link Panel} the page's first ward: nothing thrown as it renders, and the panel there and entered. */
export const entersFirst = async (tree: () => JSX.Element): Promise<void> => {
  const errors = recordErrors()
  try {
    mount(tree)
    flush()
    expect(errors.messages(), "nothing thrown").toEqual([])
    const panel = document.querySelector<HTMLElement>("[data-panel]")
    expect(panel, "rendered").not.toBeNull()
    await until(() => Number(getComputedStyle(panel as HTMLElement).opacity) > 0.99, 2000, "entered")
  } finally {
    errors.stop()
  }
}
