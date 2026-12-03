// P6's driver: each step clicks a button, then waits so the Subscription ticks (every 100 ms)
// show whether it kept running.
const mark = (page, what) => page.evaluate((what) => window.__log.push({ at: Math.round(performance.now() * 10) / 10, ev: "driver", what }), what)

export const drive = async (page) => {
  await page.waitForSelector("#subject-k0")
  await page.waitForTimeout(350)
  for (const id of ["rerender", "swap-key", "swap-tag", "detach", "reattach", "remove"]) {
    await mark(page, `click #${id}`)
    await page.click(`#${id}`)
    await page.waitForTimeout(350)
  }
  await page.evaluate(() => {
    window.__done = true
  })
}
