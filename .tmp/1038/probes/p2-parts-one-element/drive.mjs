// P2's driver: one section at a time, through window.__act (root.send), with snapshots.
const wait = (page, ms) => page.waitForTimeout(ms)
const act = (page, name, ...args) =>
  page.evaluate(([name, args]) => window.__act[name](...args), [name, args])
const snap = (page, tag) => page.evaluate((tag) => window.__snap(tag), tag)
const mark = (page, ev, extra = {}) =>
  page.evaluate(([ev, extra]) => window.__log.push({ at: performance.now(), ev, ...extra }), [ev, extra])

export const drive = async (page) => {
  await page.waitForFunction(() => window.__ready === true)

  // a: two parts with mounts on one element
  await act(page, "show", "a")
  await wait(page, 200)
  await snap(page, "a:mounted")
  await mark(page, "driver", { step: "a:remove" })
  await act(page, "show", "none")
  await wait(page, 200)

  // b: ward part + consumer's own onMount
  await act(page, "show", "b")
  await wait(page, 200)
  await snap(page, "b:mounted")
  await mark(page, "driver", { step: "b:remove" })
  await act(page, "show", "none")
  await wait(page, 200)

  // d: styles
  await act(page, "show", "d")
  await wait(page, 200)
  await snap(page, "d:mounted")
  await mark(page, "driver", { step: "d:setD opacity 0.3, color blue, styleOn false" })
  await act(page, "setD", "0.3", "blue", false)
  await wait(page, 200)
  await snap(page, "d:after-view-patch")
  await act(page, "show", "none")
  await wait(page, 200)

  // c1: ward.subject(dialog.popup(h.div)), with holdExit
  await act(page, "show", "c1")
  await wait(page, 150)
  await act(page, "hold", true)
  await wait(page, 50)
  await mark(page, "driver", { step: "c1:click trigger" })
  await page.click("#c-trigger")
  await wait(page, 300)
  await snap(page, "c1:open")
  await mark(page, "driver", { step: "c1:Escape (holdExit true)" })
  await page.keyboard.press("Escape")
  await wait(page, 300)
  await snap(page, "c1:closed+held 300ms")
  await wait(page, 500)
  await snap(page, "c1:closed+held 800ms")
  await mark(page, "driver", { step: "c1:holdExit false" })
  await act(page, "hold", false)
  await wait(page, 400)
  await snap(page, "c1:released")
  await act(page, "show", "none")
  await wait(page, 200)

  // c2: dialog.popup(ward.subject(h.div)), no holdExit, closed with its close button
  await act(page, "show", "c2")
  await wait(page, 150)
  await mark(page, "driver", { step: "c2:click trigger" })
  await page.click("#c-trigger")
  await wait(page, 300)
  await snap(page, "c2:open")
  await mark(page, "driver", { step: "c2:click close" })
  await page.click("#c-close")
  await wait(page, 400)
  await snap(page, "c2:closed")
  await act(page, "show", "none")
  await wait(page, 200)

  // e1 / e2: a ward part on the portal (undefined while closed)
  for (const section of ["e1", "e2"]) {
    await act(page, "show", section)
    await wait(page, 150)
    await snap(page, `${section}:closed`)
    await mark(page, "driver", { step: `${section}:click trigger` })
    await page.click("#e-trigger")
    await wait(page, 300)
    await snap(page, `${section}:open`)
    await mark(page, "driver", { step: `${section}:click close` })
    await page.click("#e-close")
    await wait(page, 400)
    await snap(page, `${section}:closed again`)
    await act(page, "show", "none")
    await wait(page, 200)
  }

  // eThrow: the unguarded part given undefined
  await mark(page, "driver", { step: "eThrow:show" })
  await act(page, "show", "eThrow")
  await wait(page, 300)
  await snap(page, "eThrow:after show")
  await mark(page, "driver", { step: "eThrow:show none" })
  await act(page, "show", "none").catch((e) => mark(page, "driver-error", { message: String(e) }))
  await wait(page, 200)
  await snap(page, "eThrow:after show none")

  await page.evaluate(() => {
    window.__done = true
  })
}
