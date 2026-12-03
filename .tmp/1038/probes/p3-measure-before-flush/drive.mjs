// P3's driver: rotate (click), reverse (keydown), remove "c" (click), insert "z" (click).
const mark = (page, label) => page.evaluate((ev) => window.__log.push({ at: performance.now(), ev }), `=== ${label}`)

export const drive = async (page) => {
  await page.waitForSelector("#list li[data-id=e]")
  await page.waitForTimeout(150)
  await mark(page, "rotate (click): a b c d e -> e a b c d")
  await page.click("#rotate")
  await page.waitForTimeout(150)
  await mark(page, "reverse (keydown): e a b c d -> d c b a e")
  await page.focus("#keys")
  await page.keyboard.press("r")
  await page.waitForTimeout(150)
  await mark(page, "remove c (click): d c b a e -> d b a e")
  await page.click("#remove")
  await page.waitForTimeout(150)
  await mark(page, "insert z (click): d b a e -> z d b a e")
  await page.click("#insert")
  await page.waitForTimeout(150)
  await page.evaluate(() => {
    window.__done = true
  })
}
