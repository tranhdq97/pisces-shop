import { expect, it } from 'vitest'
import { apiErr } from './apiErr'

const MESSAGES = { 'errors.shift_closed': 'Ca đã đóng', 'errors.unknown': 'Lỗi', 'errors.network': 'Mất mạng', 'errors.validation_error': 'Sai dữ liệu' }
const t = (key) => MESSAGES[key] ?? key
const failed = (status, data) => ({ isAxiosError: true, response: { status, data } })

it('translates known codes', () => {
  expect(apiErr(failed(409, { error: 'Shift closed.', code: 'shift_closed' }), t)).toBe('Ca đã đóng')
})
it('shows the server text for unknown codes, but never for a crash', () => {
  expect(apiErr(failed(409, { error: 'Readable reason', code: 'new_code' }), t)).toBe('Readable reason')
  expect(apiErr(failed(500, { error: 'Traceback…' }), t)).toBe('Lỗi')
})
it('tells a lost connection from a bug', () => {
  expect(apiErr({ isAxiosError: true }, t)).toBe('Mất mạng')
  expect(apiErr(new TypeError('x'), t)).toBe('Lỗi')
})
it('explains validation errors without a code', () => {
  expect(apiErr(failed(422, { detail: [] }), t)).toBe('Sai dữ liệu')
})
