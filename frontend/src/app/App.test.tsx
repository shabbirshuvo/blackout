// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { EngineError, type EngineClient } from '../engine/client.ts'
import type { CheckReport, Finding } from '../engine/types.ts'
import { App } from './App.tsx'
import { accountTexts } from './accountTexts.ts'
import { results } from './results.ts'
import { texts } from './texts.ts'

const finding: Finding = { id: 1, start: 0, end: 5, kind: 'PERSON', text: 'Hörle', places: [{ page: 0, vertical: false, box: { left: 1, bottom: 1, right: 2, top: 2 } }] }
const report: CheckReport = { ok: true, leaks: [], lost: 0, pictures: [] }
const fake = (change: object = {}) => ({
  onRequests: () => {}, close: vi.fn(), ready: async () => null, render: () => new Promise(() => {}), search: async () => [],
  open: async () => ({ pages: [{ width: 100, height: 100, letters: 5, view: [0.01, 0, 0, -0.01, 0, 1] }], unreadable: [], attachments: 0, hidden: [] }),
  find: async () => ({ findings: [finding], read: [], unreadable: [] }), clean: vi.fn(async () => ({ file: new Uint8Array(1), report })), ...change,
}) as unknown as EngineClient & { clean: ReturnType<typeof vi.fn> }

beforeEach(() => {
  localStorage.setItem('blackout-language', 'en')
  window.scrollTo = () => {}
  URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {}
})
afterEach(cleanup)

async function start(engine: EngineClient) {
  const create = () => engine, user = userEvent.setup()
  render(<App createEngine={create} />)
  await user.upload(screen.getByTestId('file'), new File(['%PDF-1.7'], 'secret.pdf', { type: 'application/pdf' }))
  return user
}

test('only what is still switched on is deleted, and unseen pages are asked about', async () => {
  const engine = fake(), user = await start(engine)
  await user.click(await screen.findByRole('checkbox', { name: 'Hörle' }))
  await user.click(screen.getByRole('button', { name: 'Delete 0 places' }))
  await user.click(await screen.findByRole('button', { name: 'Delete anyway', hidden: true }))
  expect(engine.clean).toHaveBeenCalledWith([], [])
})

test('there is no download when the check still finds something', async () => {
  const engine = fake({ clean: async () => ({ file: new Uint8Array(1), report: { ...report, ok: false, leaks: ['Hörle'] } }) }), user = await start(engine)
  await user.click(await screen.findByRole('button', { name: 'Delete 1 place' }))
  await user.click(await screen.findByRole('button', { name: 'Delete anyway', hidden: true }))
  expect(await screen.findByRole('heading', { name: 'Not everything could be deleted' })).toBeInTheDocument()
  expect(screen.getByText('Hörle')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Save the new file' })).toBeNull()
})

test('problems are told apart', async () => {
  await start(fake({ ready: async () => { throw new EngineError('failed') } }))
  expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
  cleanup()
  await start(fake({ open: async () => { throw new EngineError('broken') } }))
  expect(await screen.findByRole('alert')).toHaveTextContent('cannot be read')
})

test('the number of cleaned files is shown only when it is large enough', async () => {
  for (const [cleaned, shown] of [[1234, true], [99, false]] as const) {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ account: null, registration: true, imprint: null, cleaned }), { headers: { 'content-type': 'application/json' } }))
    render(<App createEngine={() => fake()} />)
    if (shown) expect(await screen.findByText('1,234 PDFs cleaned so far')).toBeInTheDocument()
    else { await new Promise((r) => setTimeout(r, 50)); expect(screen.queryByText(/PDFs cleaned/)).toBeNull() }
    cleanup()
  }
  vi.unstubAllGlobals()
})

test('a link can choose the language', () => {
  history.replaceState(null, '', '/?lang=de')
  render(<App createEngine={() => fake()} />)
  expect(screen.getByRole('button', { name: 'PDF auswählen' })).toBeInTheDocument()
  history.replaceState(null, '', '/')
})

test('closing throws the engine away together with the document', async () => {
  const engine = fake(), user = await start(engine)
  await user.click(await screen.findByRole('button', { name: 'Close document' }))
  expect(engine.close).toHaveBeenCalled()
  expect(screen.queryByText('Hörle')).toBeNull()
})

test('both languages say the same things', () => {
  const shape = (x: unknown): unknown => (typeof x === 'object' && x ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, shape(v)])) : typeof x)
  expect(shape(texts.en)).toEqual(shape(texts.de))
  expect(shape(accountTexts.en)).toEqual(shape(accountTexts.de))
  expect(shape(results.en)).toEqual(shape(results.de))
})
