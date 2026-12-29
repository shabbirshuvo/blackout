import { expect, test } from 'vitest'
import type { Finding, Kind, View } from '../engine/types.ts'
import { change, EMPTY, group, mergeHits, toArea, type Action, type History } from './edits.ts'
import { toShares } from '../engine/text.ts'

const find = (id: number, start: number, end: number, text: string, kind: Kind = 'PERSON'): Finding => ({ id, start, end, text, kind, places: [] })
const run = (...actions: Action[]) => actions.reduce<History>(change, EMPTY)

test('every change can be undone and done again', () => {
  const box = { id: 1, page: 0, x1: 0, y1: 0, x2: 1, y2: 1 }
  const steps: Action[] = [{ type: 'switch', ids: [1, 2], on: false }, { type: 'switch', ids: [1], on: true }, { type: 'box', box }]
  expect([...run(...steps).now.off]).toEqual([2])
  expect(run(...steps, { type: 'undo' }).now.boxes).toEqual([])
  expect([...run(...steps, { type: 'undo' }, { type: 'undo' }).now.off]).toEqual([1, 2])
  expect(run(...steps, { type: 'undo' }, { type: 'redo' }).now.boxes).toEqual([box])
  expect(run({ type: 'undo' }, { type: 'redo' })).toEqual(EMPTY)
  // Many small moves are one step.
  const moved = run({ type: 'box', box }, { type: 'box', box: { ...box, x1: 0.1 } }, { type: 'box', box: { ...box, x1: 0.2 } })
  expect(moved.past).toHaveLength(1)
  expect(change(moved, { type: 'remove', box: 1 }).now.boxes).toEqual([])
})

test('the same text is one line in the list', () => {
  const groups = group([find(1, 0, 5, 'Ada\nLovelace'), find(2, 9, 12, 'ada lovelace'), find(3, 20, 22, 'x@y.de', 'EMAIL'), find(4, 30, 33, 'Ada', 'OWN')])
  expect(groups.map((g) => [g.kind, g.items.map((i) => [i.text, i.findings.length])])).toEqual([['OWN', [['Ada', 1]]], ['PERSON', [['Ada Lovelace', 2]]], ['EMAIL', [['x@y.de', 1]]]])
})

test('a searched word switches known places on instead of adding them twice', () => {
  const known = [find(1, 0, 12, 'Ada Lovelace')], hits = [find(8, 4, 12, 'Lovelace', 'OWN'), find(9, 50, 58, 'Lovelace', 'OWN')]
  expect(mergeHits(hits, known)).toEqual({ ids: [1], findings: [hits[1]] })
})

test('positions go to the screen and back, also on turned pages', () => {
  const views: View[] = [[1 / 595, 0, 0, -1 / 842, 0, 1], [0, 1 / 400, 1 / 400, 0, -0.75, -0.25]]
  for (const view of views) {
    const box = { left: 200, right: 280, bottom: 500, top: 514 }, back = toArea({ id: 1, page: 3, ...toShares(view, box) }, view)
    expect(back.page).toBe(3)
    for (const side of ['left', 'right', 'bottom', 'top'] as const) expect(back.box[side]).toBeCloseTo(box[side], 6)
  }
})
