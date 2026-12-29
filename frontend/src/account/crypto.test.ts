import { expect, test } from 'vitest'
import example from '../../../shared/key-example.json'
import { deriveKeys, newDataKey, openDataKey, seal, SEALED_SIZE, TooLong, unseal, wrapAgain } from './crypto.ts'

test('the login key is the same as on the server', async () => {
  expect((await deriveKeys(example.username, example.password)).login).toBe(example.key)
  expect((await deriveKeys(example.username.toUpperCase(), example.password)).login).toBe(example.key)
})

test('settings can only be opened with the right password', async () => {
  const mine = await deriveKeys('anna', 'a long password'), other = await deriveKeys('anna', 'another password')
  const { key, wrapped } = await newDataKey(mine.wrap), box = await seal(key, { always: ['Müller'] })
  expect(await unseal(await openDataKey(mine.wrap, wrapped), box)).toEqual({ always: ['Müller'] })
  await expect(openDataKey(other.wrap, wrapped)).rejects.toThrow()
  await expect(openDataKey(mine.wrap, box)).rejects.toThrow()
})

test('a new password opens the same settings, the old one does not', async () => {
  const old = await deriveKeys('anna', 'a long password'), next = await deriveKeys('anna', 'the next password')
  const { key, wrapped } = await newDataKey(old.wrap), box = await seal(key, [1]), again = await wrapAgain(old.wrap, next.wrap, wrapped)
  expect(await unseal(await openDataKey(next.wrap, again), box)).toEqual([1])
  await expect(openDataKey(old.wrap, again)).rejects.toThrow()
})

test('the size tells nothing, and the keys cannot be read out', async () => {
  const { wrap } = await deriveKeys('anna', 'a long password'), { key } = await newDataKey(wrap)
  expect((await seal(key, [])).length).toBe(SEALED_SIZE(1))
  expect((await seal(key, ['x'.repeat(900)])).length).toBe(SEALED_SIZE(1))
  await expect(seal(key, ['x'.repeat(33_000)])).rejects.toThrow(TooLong)
  for (const k of [wrap, key]) await expect(crypto.subtle.exportKey('raw', k)).rejects.toThrow()
})
