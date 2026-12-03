// P0's driver: wait for the subject, click "next", wait 10 frames, click "remove", wait, done.
export const drive = async (page) => {
  await page.waitForSelector("#subject")
  await page.waitForTimeout(200)
  await page.click("#next")
  await page.waitForTimeout(200)
  await page.click("#remove")
  await page.waitForTimeout(200)
  await page.evaluate(() => {
    window.__done = true
  })
}
