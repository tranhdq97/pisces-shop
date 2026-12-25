import { describe, expect, it } from 'vitest'
import { currency, discountAmount } from './money'

describe('discountAmount', () => {
  it('takes a percentage, capped at 100', () => {
    expect(discountAmount(200_000, 'percent', 10)).toBe(20_000)
    expect(discountAmount(200_000, 'percent', 150)).toBe(200_000)
  })
  it('never takes off more than the subtotal', () => {
    expect(discountAmount(50_000, 'fixed', 80_000)).toBe(50_000)
  })
  it('ignores empty, negative and unknown input', () => {
    for (const value of ['', null, -5, 'abc']) expect(discountAmount(50_000, 'percent', value)).toBe(0)
    expect(discountAmount(50_000, 'none', 10)).toBe(0)
  })
})

it('formats missing amounts as zero', () => {
  expect(currency(undefined)).toBe(currency(0))
  expect(currency('135000')).toMatch(/^135\.000/)
})
