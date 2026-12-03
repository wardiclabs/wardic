// P1's driver: one cause at a time, with time between for frames to pass.
export const drive = async (page) => {
  await page.waitForSelector("#subject")
  await page.waitForTimeout(150)
  await page.evaluate(() => window.__log.push({ at: performance.now(), ev: "=== a: click" }))
  await page.click("#next")
  await page.waitForTimeout(150)
  await page.evaluate(() => window.__log.push({ at: performance.now(), ev: "=== a(i): Command" }))
  await page.click("#cmd")
  await page.waitForTimeout(200)
  await page.evaluate(() => window.__log.push({ at: performance.now(), ev: "=== a(ii): Subscription" }))
  await page.click("#sub")
  await page.waitForTimeout(300)
  await page.evaluate(() => window.__log.push({ at: performance.now(), ev: "=== b: onAnimationFrame" }))
  await page.click("#anim")
  await page.waitForTimeout(200)
  await page.evaluate(() => window.__log.push({ at: performance.now(), ev: "=== c2: a later mount" }))
  await page.click("#add")
  await page.waitForTimeout(150)
  await page.evaluate(() => {
    window.__done = true
  })
}
