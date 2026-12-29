// Signing in, saving and leaving. The server only gets the login key and locked settings.
import { api, ApiError } from './api.ts'
import { deriveKeys, newDataKey, openDataKey, seal, unseal, wrapAgain } from './crypto.ts'
import { forget, keep, kept } from './device.ts'
import { NONE, readSettings, type Settings } from './settings.ts'

interface Vault { wrapped_key: string; data: string; version: number }
interface Answer { username: string; role: 'user' | 'admin'; vault: Vault | null }
export interface Account { username: string; role: Answer['role']; vault: Vault; key: CryptoKey; settings: Settings; offline?: boolean }
export interface Start { account: Account | null; registration: boolean; imprint?: string | null; cleaned?: number }

async function open(answer: Answer, vault: Vault, key: CryptoKey): Promise<Account> {
  const account = { ...answer, vault, key, settings: readSettings(await unseal(key, vault.data)) }
  await keep(account)
  return account
}

/** Who was signed in here? Without a connection the copy on this device is used. */
export async function start(): Promise<Start> {
  const old = await kept()
  try {
    const { account, ...rest } = await api<{ account: Answer | null; registration: boolean; imprint: string | null; cleaned: number }>('/start')
    if (account?.vault && old?.username === account.username) {
      const opened = await open(account, account.vault, old.key).catch(() => null)
      if (opened) return { account: opened, ...rest }
    }
    if (old) await forget()
    return { account: null, ...rest }
  } catch (problem) {
    if (!(problem instanceof ApiError) || !old) return { account: null, registration: true }
    const settings = await unseal(old.key, old.vault.data).then(readSettings, () => null)
    return { account: settings && { ...old, settings, offline: true }, registration: true }
  }
}

export async function register(username: string, password: string): Promise<Account> {
  const { login, wrap } = await deriveKeys(username, password), { key, wrapped } = await newDataKey(wrap)
  const answer = await api<Answer>('/register', 'POST', { username, key: login, wrapped_key: wrapped, data: await seal(key, NONE) })
  return open(answer, answer.vault!, key)
}

export async function signIn(username: string, password: string): Promise<Account> {
  const { login, wrap } = await deriveKeys(username, password)
  const answer = await api<Answer>('/login', 'POST', { username, key: login })
  if (answer.vault) return open(answer, answer.vault, await openDataKey(wrap, answer.vault.wrapped_key))
  // A new admin, or a password that an admin has reset: start with empty settings.
  const { key, wrapped } = await newDataKey(wrap), data = await seal(key, NONE)
  const { version } = await api<{ version: number }>('/vault', 'PUT', { wrapped_key: wrapped, data, version: 0 })
  return open(answer, { wrapped_key: wrapped, data, version }, key)
}

export async function save(account: Account, settings: Settings): Promise<Account> {
  const vault = { ...account.vault, data: await seal(account.key, settings) }
  const { version } = await api<{ version: number }>('/vault', 'PUT', vault)
  const next = { ...account, settings, vault: { ...vault, version } }
  await keep(next)
  return next
}

export async function changePassword(account: Account, before: string, after: string): Promise<Account> {
  const [from, to] = await Promise.all([deriveKeys(account.username, before), deriveKeys(account.username, after)])
  const wrapped = await wrapAgain(from.wrap, to.wrap, account.vault.wrapped_key).catch(() => { throw new ApiError(403, 'wrong_password') })
  await api('/password', 'POST', { old_key: from.login, new_key: to.login, wrapped_key: wrapped })
  const next = { ...account, vault: { ...account.vault, wrapped_key: wrapped } }
  await keep(next)
  return next
}

export async function signOut() {
  await forget()
  await api('/logout', 'POST')
}

export async function deleteAccount(account: Account, password: string) {
  await api('/account', 'DELETE', { key: (await deriveKeys(account.username, password)).login })
  await forget()
}
