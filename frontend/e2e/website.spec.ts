import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { accessible, openList, openSample, phone, reviewOpen, shot, shotNoise, SHOTS, sideways } from './helpers.ts'

const seeAll = async (page: Page) => { for (const sheet of await page.locator('.sheet').all()) await sheet.locator('.end').scrollIntoViewIfNeeded(); await expect(page.locator('.seen')).toHaveText('Alle Seiten angesehen') }
async function save(page: Page) {
  const wait = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Neue Datei speichern' }).click()
  const file = await wait
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) }
}
async function textOf(page: Page, bytes: Buffer, words: string[]) {
  return page.evaluate(async ([data, list]) => {
    const e = new window.EngineClient()
    await e.open(new Uint8Array(data))
    const counts: number[] = []
    for (const w of list) counts.push((await e.search(w)).length)
    e.close()
    return counts
  }, [[...bytes], words] as const)
}

test.use({ locale: 'de-DE' })

test('from the sample to the finished file', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (m) => { if (m.type() === 'error' && !shotNoise(m.text())) problems.push(m.text()) })
  page.on('pageerror', (e) => problems.push(String(e)))
  await openSample(page)
  await expect(page.getByText('Netzanfragen seit dem Öffnen: 0')).toBeVisible()
  await page.waitForTimeout(300)
  await shot(page, 'review')
  expect(await sideways(page)).toBe(0)
  await openList(page)
  await shot(page, 'list')
  await accessible(page)

  await page.getByRole('checkbox', { name: 'IBAN: alle' }).click()
  await expect(page.locator('.bar.off')).toHaveCount(1)
  await page.getByLabel('Wort suchen und schwärzen').fill('Übergabe')
  await page.getByRole('button', { name: 'Schwärzen', exact: true }).click()
  await expect(page.getByText('„Übergabe“ 4 Mal geschwärzt')).toBeVisible()

  await page.getByRole('button', { name: /Stellen löschen/ }).click()
  await expect(page.getByRole('heading', { name: 'Sie haben noch nicht alles angesehen' })).toBeVisible()
  await page.getByRole('button', { name: 'Weiter prüfen' }).click()
  if (phone()) await page.getByRole('button', { name: 'Liste schließen' }).click()
  await seeAll(page)
  await page.getByRole('button', { name: /Stellen löschen/ }).click()
  await expect(page.getByRole('heading', { name: 'Gelöscht und geprüft' })).toBeVisible()
  if (!phone()) await expect(page.locator('canvas[data-drawn]').first()).toBeVisible()
  await shot(page, 'done')
  await accessible(page)
  expect(await sideways(page)).toBe(0)
  await expect(page.getByText('Netzanfragen seit dem Öffnen: 0')).toBeVisible()

  const { name, bytes } = await save(page)
  expect(name).toBe('geschwaerzt.pdf')
  expect(await textOf(page, bytes, ['Kruse', 'Übergabe', 'DE89 3704', 'Kaution'])).toEqual([0, 0, 1, 1])
  expect(problems).toEqual([])
})

test('the signature is found, a drawn box deletes a drawing, and undo brings it back', async ({ page }) => {
  await openSample(page)
  await openList(page)
  // Found by itself. Switched off here, so that the box has to do the work.
  await page.getByRole('checkbox', { name: 'Unterschrift', exact: true }).uncheck()
  await page.getByRole('button', { name: 'Kasten zeichnen' }).click()
  const sheet = page.locator('.sheet').first()
  await sheet.locator('.end').scrollIntoViewIfNeeded()
  const r = (await sheet.boundingBox())!, at = (x: number, y: number) => [r.x + r.width * x, r.y + r.height * y] as const
  await page.mouse.move(...at(0.1, 0.58)); await page.mouse.down(); await page.mouse.move(...at(0.15, 0.6)); await page.mouse.move(...at(0.2, 0.64)); await page.mouse.up()
  await expect(page.locator('.own:not(.draft)')).toHaveCount(1)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.own')).toHaveCount(0)
  await page.keyboard.press('Control+y')
  await expect(page.locator('.own')).toHaveCount(1)
  await page.getByRole('button', { name: /Stellen löschen/ }).click()
  await page.getByRole('button', { name: 'Trotzdem löschen' }).click()
  await expect(page.getByText(/Seite 1 ist jetzt ein Bild/)).toBeVisible()
  await expect(page.locator('canvas[data-drawn]').first()).toBeVisible()
  await shot(page, 'signature')
})

test('a long document stays usable', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'one browser is enough')
  await page.goto('/')
  test.setTimeout(120_000)
  await page.getByTestId('file').setInputFiles('../.tmp/proof/big/text-12.pdf')
  // About 15 seconds of model work, more when other tests run at the same time.
  await expect(page.getByRole('heading', { name: 'Bitte prüfen' })).toBeVisible({ timeout: 90_000 })
  await page.locator('.sheet').last().scrollIntoViewIfNeeded()
  await expect(page.locator('.sheet').last().locator('canvas[data-drawn]')).toBeVisible()
  // Pages far away are not kept in memory.
  expect(await page.locator('.sheet canvas').count()).toBeLessThan(8)
  await expect(page.getByText('Netzanfragen seit dem Öffnen: 0')).toBeVisible()
})

test('everything works with the keyboard', async ({ page }) => {
  test.skip(phone(), 'no keyboard')
  await page.goto('/')
  const sample = page.getByRole('button', { name: 'Mit Musterbrief ausprobieren' })
  for (let i = 0; i < 10 && !(await sample.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Bitte prüfen' })).toBeVisible()
  await page.getByRole('button', { name: 'Kasten zeichnen' }).press('Enter')
  await page.getByRole('button', { name: 'Kasten auf dieser Seite einfügen' }).press('Enter')
  const box = page.getByRole('group', { name: 'Eigener Kasten auf Seite 1' })
  await expect(box).toBeFocused()
  const before = (await box.boundingBox())!
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowRight')
  const after = (await box.boundingBox())!
  expect(after.x).toBeGreaterThan(before.x)
  expect(after.width).toBeGreaterThan(before.width)
  await page.keyboard.press('Delete')
  await expect(box).toHaveCount(0)
})

test('works without a connection', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.getByText('Sie können das WLAN jetzt ausschalten')).toBeVisible({ timeout: 20_000 })
  await context.setOffline(true)
  await page.reload()
  await page.getByTestId('file').setInputFiles('../.tmp/proof/fpdf.pdf')
  await reviewOpen(page)
  await page.getByRole('button', { name: /Stellen löschen/ }).click()
  if (await page.getByRole('button', { name: 'Trotzdem löschen' }).isVisible()) await page.getByRole('button', { name: 'Trotzdem löschen' }).click()
  await expect(page.getByRole('heading', { name: 'Gelöscht und geprüft' })).toBeVisible()
})

test('the browser refuses to send anything to another server', async ({ page, request }) => {
  const answer = await request.get('/')
  expect(answer.headers()['content-security-policy']).toContain("connect-src 'self'")
  await page.goto('/')
  // The worker holds the document, and it follows the rules that come with its own file.
  await page.waitForFunction(() => performance.getEntriesByType('resource').some((e) => e.name.includes('worker-')))
  const results = await page.evaluate(async () => {
    const out = 'http://localhost:8201/icon.svg' // another address of the same computer
    const fromPage = await fetch(out, { mode: 'no-cors' }).then(() => 'sent', () => 'refused')
    const address = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('worker-'))
    return { fromPage, worker: (await fetch(address!)).headers.get('content-security-policy') }
  })
  expect(results.fromPage).toBe('refused')
  expect(results.worker).toContain("connect-src 'self'")
})

test('start page: both languages, accessible, no sideways scrolling', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await page.waitForTimeout(3200)
  await shot(page, 'start')
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-start-full.png`, fullPage: true })
  await accessible(page)
  expect(await sideways(page)).toBe(0)
  await page.getByRole('button', { name: 'Nur überdeckt: Text unter dem Balken kopieren' }).click()
  await expect(page.locator('.covered .copied')).toHaveText('Kopiert: Jonas Kruse')
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Redacts PDFs without sending them anywhere')
  expect(await sideways(page)).toBe(0)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('the results page can be reached and read', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Alle Ergebnisse und schwachen Stellen' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Was das Modell findet und was es übersieht')
  await expect(page.getByRole('row', { name: /Blackout/ })).toContainText('4,5')
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-results.png`, fullPage: true })
  await accessible(page)
  expect(await sideways(page)).toBe(0)
  await page.getByRole('link', { name: 'Zurück zur Startseite' }).click()
  await expect(page.getByRole('button', { name: 'PDF auswählen' })).toBeVisible()
})

test('a scan is read, and the page says so', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('file').setInputFiles('../.tmp/proof/strange/scan.pdf')
  await reviewOpen(page)
  await openList(page)
  await expect(page.getByText(/Auf Seite 1 wurde Text aus einem Bild gelesen/)).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Mercedes Hörle' })).toBeChecked()
  await expect(page.locator('canvas[data-drawn]').first()).toBeVisible()
  await shot(page, 'scan')
  await accessible(page)
})

test('wrong files, passwords and scans are explained', async ({ page }) => {
  await page.goto('/')
  const file = page.getByTestId('file')
  await file.setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') })
  await expect(page.getByRole('alert')).toContainText('Das ist kein PDF')
  await file.setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 broken') })
  await expect(page.getByRole('alert')).toContainText('lässt sich nicht lesen')
  await file.setInputFiles('../.tmp/proof/locked/password.pdf')
  await page.getByRole('textbox', { name: 'Passwort' }).fill('falsch')
  await page.getByRole('button', { name: 'Öffnen' }).click()
  await expect(page.getByText('Das Passwort stimmt nicht.')).toBeVisible()
  await accessible(page)
  await page.getByRole('textbox', { name: 'Passwort' }).fill('geheim')
  await page.getByRole('button', { name: 'Öffnen' }).click()
  await openList(page)
  await expect(page.getByText('Auf Seite 1 wurde kein lesbarer Text gefunden')).toBeVisible()
})

test('the legal pages can be reached and read', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Impressum' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Impressum')
  await expect(page.getByText('12345 Musterstadt')).toBeVisible()
  await accessible(page)
  await page.getByRole('link', { name: 'Datenschutz' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Datenschutzerklärung')
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-privacy.png`, fullPage: true })
  await accessible(page)
  expect(await sideways(page)).toBe(0)
})
