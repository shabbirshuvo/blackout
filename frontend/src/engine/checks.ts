// Check digits. They tell a real number from a random one.

const tight = (text: string) => text.replace(/\s/g, '').toUpperCase()

export function ibanOk(text: string): boolean {
  const s = tight(text)
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false
  let rest = 0
  for (const c of s.slice(4) + s.slice(0, 4)) for (const d of String(parseInt(c, 36))) rest = (rest * 10 + Number(d)) % 97
  return rest === 1
}

/** German tax identification number (11 digits). */
export function taxIdOk(text: string): boolean {
  const s = tight(text)
  if (!/^[1-9]\d{10}$/.test(s)) return false
  let product = 10
  for (const c of s.slice(0, 10)) product = (((Number(c) + product) % 10 || 10) * 2) % 11
  return (11 - product) % 10 === Number(s[10])
}

/** German social insurance number. */
export function socialOk(text: string): boolean {
  const s = tight(text)
  if (!/^\d{8}[A-Z]\d{3}$/.test(s)) return false
  const digits = s.slice(0, 8) + String(s.charCodeAt(8) - 64).padStart(2, '0') + s.slice(9, 11)
  const factors = [2, 1, 2, 5, 7, 1, 2, 1, 2, 1, 2, 1]
  const sum = factors.reduce((all, f, i) => { const n = Number(digits[i]) * f; return all + Math.floor(n / 10) + (n % 10) }, 0)
  return sum % 10 === Number(s[11])
}

export function cardOk(text: string): boolean {
  const s = text.replace(/[\s-]/g, '')
  if (!/^[2-6]\d{12,18}$/.test(s)) return false
  let sum = 0
  for (let i = 0; i < s.length; i++) {
    let n = Number(s[s.length - 1 - i])
    if (i % 2) n = n * 2 > 9 ? n * 2 - 9 : n * 2
    sum += n
  }
  return sum % 10 === 0
}
