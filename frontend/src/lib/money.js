const VND = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })

export const currency = (n) => VND.format(Number(n) || 0)

export const roundMoney = (n) => Math.round(Number(n) * 100) / 100

/** Discount in VND, capped the same way as the server. `type`: 'percent' | 'fixed' | anything else = none. */
export function discountAmount(subtotal, type, rawValue) {
  const sub = Number(subtotal)
  const value = Number(rawValue)
  if (rawValue === '' || rawValue == null || !(value > 0)) return 0
  if (type === 'percent') return roundMoney((sub * Math.min(100, value)) / 100)
  if (type === 'fixed') return roundMoney(Math.min(sub, value))
  return 0
}

/** Short axis label in the reader's language: 1500000 → "1,5 Tr" / "1.5M". */
export const compactMoney = (n, lang = 'vi') =>
  new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'vi-VN', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
