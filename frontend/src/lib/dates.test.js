import { describe, expect, it } from 'vitest'
import { addDays, addMonths, formatDay, shopDay, startOfWeek } from './dates'

describe('shopDay', () => {
  it('uses the shop timezone, whatever the device is set to', () => {
    expect(shopDay('2026-12-23T16:59:59Z')).toBe('2026-12-23') // 23:59 in Vietnam
    expect(shopDay('2026-12-23T17:00:00Z')).toBe('2026-12-24') // midnight in Vietnam
  })
})

it('steps days across months and leap years', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
})

it('starts weeks on Monday', () => {
  expect(startOfWeek('2026-12-24')).toBe('2026-12-21') // Thursday
  expect(startOfWeek('2026-12-27')).toBe('2026-12-21') // Sunday belongs to the same week
  expect(startOfWeek('2026-12-21')).toBe('2026-12-21')
})

it('steps months across years', () => {
  expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
  expect(addMonths({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 })
})

it('formats a day string', () => {
  expect(formatDay('2026-12-24')).toBe('24/12/2026')
  expect(formatDay(null)).toBe('—')
})
