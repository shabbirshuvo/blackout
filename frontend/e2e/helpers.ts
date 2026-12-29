import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'

export const SHOTS = '../.tmp/shots'
mkdirSync(SHOTS, { recursive: true })
export const shot = (page: Page, name: string, fullPage = false) => page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png`, fullPage })
/** In Safari's engine, the screenshot tool of the tests adds a style of its own, and our strict rules refuse it. */
export const shotNoise = (text: string) => test.info().project.name === 'safari' && text.startsWith('Refused to apply a stylesheet')
export const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
export async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
}
/** On a phone the message stands above the pages, because the list is closed. */
export const reviewOpen = (page: Page) => expect(page.getByText('Blackout übersieht manches.').filter({ visible: true })).toBeVisible()
export async function openSample(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Mit Musterbrief ausprobieren' }).click()
  await reviewOpen(page)
  await expect(page.locator('canvas[data-drawn]').first()).toBeVisible()
}
export const phone = () => test.info().project.name === 'phone'
export const openList = async (page: Page) => { if (phone()) await page.getByRole('button', { name: 'Liste öffnen' }).click() }
