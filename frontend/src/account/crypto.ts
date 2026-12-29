// Turns the password into two keys. One is sent for the login, the other locks the settings and never leaves this device.
// backend/src/blackout/keys.py does the same steps and checks sizes, so change both together.
const ROUNDS = 600_000, BLOCK = 1024, MAX_BLOCKS = 32, IV = 12, TAG = 16
const bytes = (text: string) => new TextEncoder().encode(text)

export function encode(data: Uint8Array): string {
  let text = ''
  for (const b of data) text += String.fromCharCode(b)
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}
export function decode(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
}

export interface Keys { login: string; wrap: CryptoKey }

export async function deriveKeys(username: string, password: string): Promise<Keys> {
  const salt = await crypto.subtle.digest('SHA-256', bytes(`blackout/v1/${username.toLowerCase()}`))
  const start = await crypto.subtle.importKey('raw', bytes(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits'])
  const master = await crypto.subtle.importKey('raw', await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, start, 256), 'HKDF', false, ['deriveBits', 'deriveKey'])
  const how = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: bytes(info) })
  return {
    login: encode(new Uint8Array(await crypto.subtle.deriveBits(how('login'), master, 256))),
    wrap: await crypto.subtle.deriveKey(how('settings'), master, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
  }
}

// The label makes sure that a key can never be passed off as settings or the other way round.
async function lock(key: CryptoKey, label: string, data: Uint8Array<ArrayBuffer>) {
  const iv = crypto.getRandomValues(new Uint8Array(IV))
  const inside = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bytes(label) }, key, data))
  const all = new Uint8Array(IV + inside.length)
  all.set(iv); all.set(inside, IV)
  return encode(all)
}
async function unlock(key: CryptoKey, label: string, text: string) {
  const all = decode(text)
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, IV), additionalData: bytes(label) }, key, all.subarray(IV)))
}
/** Can be used, but not read out again, not even by this page. */
const dataKey = (raw: Uint8Array<ArrayBuffer>) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])

export async function newDataKey(wrap: CryptoKey) {
  const raw = crypto.getRandomValues(new Uint8Array(32)), wrapped = await lock(wrap, 'key', raw), key = await dataKey(raw)
  raw.fill(0)
  return { key, wrapped }
}
export const openDataKey = async (wrap: CryptoKey, wrapped: string) => dataKey(await unlock(wrap, 'key', wrapped))
export const wrapAgain = async (from: CryptoKey, to: CryptoKey, wrapped: string) => lock(to, 'key', await unlock(from, 'key', wrapped))

export class TooLong extends Error {}

/** Filled up to full blocks, so that the size does not tell how much is stored. */
export async function seal(key: CryptoKey, value: unknown): Promise<string> {
  const text = bytes(JSON.stringify(value)), blocks = Math.max(1, Math.ceil(text.length / BLOCK))
  if (blocks > MAX_BLOCKS) throw new TooLong()
  const full = new Uint8Array(blocks * BLOCK).fill(32) // spaces after JSON are allowed
  full.set(text)
  return lock(key, 'settings', full)
}
export const unseal = async (key: CryptoKey, text: string): Promise<unknown> => JSON.parse(new TextDecoder().decode(await unlock(key, 'settings', text)))
export const SEALED_SIZE = (blocks: number) => Math.ceil(((IV + TAG + blocks * BLOCK) * 4) / 3)
