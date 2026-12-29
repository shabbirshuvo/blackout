import { expect, test, type Page } from '@playwright/test'
import { accessible, openList, openSample, shot, shotNoise, sideways, reviewOpen } from './helpers.ts'

test.use({ locale: 'de-DE' })
const PASSWORD = 'ein langes Passwort'
const newName = () => `u${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`

async function register(page: Page, name: string) {
  await page.goto('/#account')
  await page.getByRole('group').getByRole('button', { name: 'Konto anlegen' }).click()
  await page.getByLabel('Benutzername').fill(name)
  await page.getByLabel('Passwort', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Passwort wiederholen').fill(PASSWORD)
  await page.locator('form .main').click()
  await expect(page.getByRole('heading', { name: `Hallo, ${name}` })).toBeVisible()
}
async function signIn(page: Page, name: string, password: string) {
  await page.goto('/#account')
  await page.getByLabel('Benutzername').fill(name)
  await page.getByLabel('Passwort', { exact: true }).fill(password)
  await page.locator('form .main').click()
}
async function saveLists(page: Page, always: string, never: string) {
  await page.getByLabel('Immer schwärzen').fill(always)
  await page.getByLabel('Nie schwärzen').fill(never)
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Gespeichert.', { exact: true })).toBeVisible()
}

test('lists are saved locked, and are used on the next document', async ({ page, context, browser }) => {
  const sent: string[] = [], problems: string[] = []
  page.on('request', (r) => { if (r.url().includes('/api/')) sent.push(`${r.url()} ${r.postData() ?? ''}`) })
  page.on('console', (m) => { if (m.type() === 'error' && !shotNoise(m.text())) problems.push(m.text()) })
  const name = newName()
  await page.goto('/#account')
  await expect(page.getByLabel('Benutzername')).toBeVisible()
  await shot(page, 'account-enter', true)
  await accessible(page)
  expect(await sideways(page)).toBe(0)
  await register(page, name)
  await page.getByRole('checkbox', { name: 'IBAN' }).uncheck()
  await saveLists(page, 'Kaution\nÜbergabe', 'Sabine Kruse')
  await shot(page, 'account', true)
  await accessible(page)
  expect(await sideways(page)).toBe(0)

  await openSample(page)
  await openList(page)
  await expect(page.getByText(/Ihre Listen wurden angewendet/)).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'IBAN: alle' })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Kaution' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Sabine Kruse' })).not.toBeChecked()
  await expect(page.getByText('Netzanfragen seit dem Öffnen: 0')).toBeVisible()

  // Nothing readable has left the page: not the password, not a word of the lists.
  expect(sent.some((s) => s.includes('/api/vault'))).toBe(true)
  for (const word of [PASSWORD, 'Kaution', 'Kruse', 'IBAN', '.pdf']) expect(sent.filter((s) => s.includes(word))).toEqual([])

  // On another device the same lists appear.
  const other = await (await browser.newContext({ locale: 'de-DE' })).newPage()
  await signIn(other, name, PASSWORD)
  await expect(other.getByLabel('Immer schwärzen')).toHaveValue('Kaution\nÜbergabe')
  // Both change something: the second one is told instead of overwriting.
  await saveLists(other, 'Kaution', '')
  await page.goto('/')
  await context.setOffline(false)
  await page.goto('/#account')
  await expect(page.getByLabel('Immer schwärzen')).toHaveValue('Kaution')
  await saveLists(other, 'Miete', '')
  await page.getByLabel('Immer schwärzen').fill('Wohnung')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'auf einem anderen Gerät geändert' })).toBeVisible()
  await expect(page.getByLabel('Immer schwärzen')).toHaveValue('Miete')
  await other.context().close()
  expect(problems.filter((p) => !p.includes('409'))).toEqual([])
})

test('the lists also work without a connection', async ({ page, context }) => {
  await register(page, newName())
  await saveLists(page, 'Kaution', '')
  await page.goto('/')
  await expect(page.getByText('Sie können das WLAN jetzt ausschalten')).toBeVisible({ timeout: 20_000 })
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('link', { name: /^u/ }).click()
  await expect(page.getByText('Keine Verbindung. Ihre Listen gelten trotzdem')).toBeVisible()
  await openSample(page)
  await openList(page)
  await expect(page.getByRole('checkbox', { name: 'Kaution' })).toBeChecked()
})

test('password, signing out and deleting', async ({ page }) => {
  const name = newName(), next = 'noch ein Passwort'
  await register(page, name)
  await saveLists(page, 'Kaution', '')
  await page.getByLabel('Bisheriges Passwort').fill('falsches Passwort')
  await page.getByLabel('Neues Passwort').fill(next)
  await page.getByLabel('Passwort wiederholen').fill(next)
  await page.getByRole('button', { name: 'Ändern', exact: true }).click()
  await expect(page.getByText('Das Passwort stimmt nicht.')).toBeVisible()
  await page.getByLabel('Bisheriges Passwort').fill(PASSWORD)
  await page.getByRole('button', { name: 'Ändern', exact: true }).click()
  await expect(page.getByText('Das Passwort ist geändert.')).toBeVisible()
  await page.getByRole('button', { name: 'Abmelden' }).click()
  await signIn(page, name, PASSWORD)
  await expect(page.getByText('Benutzername oder Passwort stimmt nicht.')).toBeVisible()
  await signIn(page, name, next)
  await expect(page.getByLabel('Immer schwärzen')).toHaveValue('Kaution')
  await page.reload()
  await expect(page.getByLabel('Immer schwärzen')).toHaveValue('Kaution')
  await page.locator('form').filter({ hasText: 'Konto löschen' }).getByLabel('Passwort').fill(next)
  await page.getByRole('button', { name: 'Konto endgültig löschen' }).click()
  await expect(page.getByText('Ihr Konto ist gelöscht.')).toBeVisible()
  await signIn(page, name, next)
  await expect(page.getByText('Benutzername oder Passwort stimmt nicht.')).toBeVisible()
})

test('admins see numbers, and can help and block users', async ({ page, browser }) => {
  const visitor = await (await browser.newContext({ locale: 'de-DE' })).newPage(), name = newName()
  await register(visitor, name)
  // The sample letter is not counted, a file of one's own is.
  await openSample(visitor)
  await visitor.getByRole('button', { name: 'Dokument schließen' }).click()
  await visitor.getByTestId('file').setInputFiles('../.tmp/proof/fpdf.pdf')
  await reviewOpen(visitor)
  const counted = visitor.waitForRequest((r) => r.url().endsWith('/api/count') && (r.postData() ?? '').includes('opened'))
  await visitor.getByRole('button', { name: 'Dokument schließen' }).click()
  expect((await counted).postDataJSON()).toEqual({ model: 'own-1', opened: 1 })
  await visitor.goto('/#admin')
  await expect(visitor.getByRole('heading', { name: `Hallo, ${name}` })).toBeVisible()

  await signIn(page, 'testadmin', 'only-for-tests-123')
  await page.getByRole('link', { name: 'Verwaltung' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Verwaltung' })).toBeVisible()
  await expect(page.getByRole('row', { name: /own-1/ })).toBeVisible()
  await page.getByLabel('Benutzer suchen').fill(name)
  const row = page.locator('.users').getByRole('row', { name: new RegExp(name) })
  await expect(page.getByText('1 bis 1 von 1')).toBeVisible()
  await shot(page, 'admin', true)
  await accessible(page)
  expect(await sideways(page)).toBe(0)
  await row.getByRole('button', { name: 'Neues Passwort' }).click()
  await page.getByRole('button', { name: 'Ja, ausführen' }).click()
  const fresh = (await page.locator('.fresh').textContent())!
  await page.getByRole('button', { name: 'Schließen' }).click()
  await visitor.reload() // the reset has signed them out
  await signIn(visitor, name, fresh)
  await expect(visitor.getByRole('heading', { name: `Hallo, ${name}` })).toBeVisible()
  await row.getByRole('button', { name: 'Sperren' }).click()
  await page.getByRole('button', { name: 'Ja, ausführen' }).click()
  await expect(row).toContainText('gesperrt')
  await visitor.reload()
  await expect(visitor.getByLabel('Benutzername')).toBeVisible()
  await visitor.context().close()
})
