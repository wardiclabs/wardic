// Server markup read back, for both bindings' server tests (#209): Solid-free.

/** One opening tag in server markup: its name, attributes and parsed inline style. */
export interface Tag {
  readonly name: string
  readonly attrs: Readonly<Record<string, string>>
  readonly style: Readonly<Record<string, string>>
}

/** Every opening tag in `html`, in document order, with its attributes and its parsed inline style. */
export const tagsOf = (html: string): ReadonlyArray<Tag> =>
  [...html.matchAll(/<([a-z][a-z0-9]*)((?:\s+[^\s=>]+(?:=(?:"[^"]*"|[^\s">]+))?)*)\s*\/?>/g)].map(([, name, rest]) => {
    // A value is quoted, or (Solid 2's hydration key, `_hk=0040`) bare.
    const attrs = Object.fromEntries([...rest!.matchAll(/([^\s=>]+)(?:=(?:"([^"]*)"|([^\s">]+)))?/g)].map(([, k, quoted, bare]) => [k!, quoted ?? bare ?? ""]))
    const style = Object.fromEntries(
      (attrs.style ?? "")
        .split(";")
        .map((d) => d.trim())
        .filter((d) => d !== "")
        .map((d) => {
          const i = d.indexOf(":")
          return [d.slice(0, i).trim(), d.slice(i + 1).trim()]
        }),
    )
    return { name: name!, attrs, style }
  })

/**
 * `key` at `value` behind a page's `noscript: "css"` switch (#1111), as `tagsOf` parses it: its own custom
 * property and the key reading it, as dom's NS1 writes them. The switch itself parses as `"--wardic-js": ""`.
 */
export const switched = (key: string, value: string): Readonly<Record<string, string>> => ({
  [`--wardic-s-${key}`]: `var(--wardic-js) ${value}`,
  [key]: `var(--wardic-s-${key}, revert-layer)`,
})

/** The `<style>`s carrying a page's `noscript` rule in `html` (#1111), whole. */
export const noscriptStylesOf = (html: string): ReadonlyArray<string> => [...html.matchAll(/<style data-wardic-noscript[^>]*>[\s\S]*?<\/style>/g)].map((m) => m[0])
