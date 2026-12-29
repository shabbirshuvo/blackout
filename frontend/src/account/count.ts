// Counts how often the tool is used: only numbers, no name, no document, no time. They are sent when no document is open.
import { MODEL_VERSION } from '../engine/version.ts'
import { api, ApiError } from './api.ts'

export type CountName = 'visits' | 'opened' | 'cleaned' | 'refused' | 'failed'
type Numbers = Partial<Record<CountName, number>>
const MOST = 10

/** Some browsers can say that nothing should be counted. */
function unwanted() {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean }
  return n.globalPrivacyControl === true || n.doNotTrack === '1'
}
// Only in memory: storing numbers on the visitor's device would need their consent.
let kept: Numbers = {}
const read = () => kept, write = (numbers: Numbers) => { kept = numbers }

export function count(name: CountName) {
  if (unwanted()) return
  const now = read()
  write({ ...now, [name]: Math.min(MOST, (now[name] ?? 0) + 1) })
}

export async function sendCounts() {
  const numbers = read()
  if (unwanted() || !Object.keys(numbers).length) return
  write({})
  try { await api('/count', 'POST', { model: MODEL_VERSION, ...numbers }) } catch (problem) {
    // The server does not want them. Sending them again would not help.
    if (problem instanceof ApiError && problem.status) return
    const newer = read(), names = new Set([...Object.keys(numbers), ...Object.keys(newer)]) as Set<CountName>
    write(Object.fromEntries([...names].map((n) => [n, Math.min(MOST, (numbers[n] ?? 0) + (newer[n] ?? 0))])))
  }
}
