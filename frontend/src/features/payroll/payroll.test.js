import { expect, it } from 'vitest'
import { defaultDay, monthRange, numberOrNull } from './payroll'

it('covers whole months', () => {
  expect(monthRange({ year: 2028, month: 2 })).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  expect(monthRange({ year: 2026, month: 12 })).toEqual({ from: '2026-12-01', to: '2026-12-31' })
})

it('starts new entries inside the month on screen', () => {
  expect(defaultDay({ year: 2026, month: 12 }, '2026-12-24')).toBe('2026-12-24')
  expect(defaultDay({ year: 2026, month: 11 }, '2026-12-24')).toBe('2026-11-01')
})

it('keeps zero but turns empty into null', () => {
  expect(numberOrNull('')).toBeNull()
  expect(numberOrNull('0')).toBe(0)
})
