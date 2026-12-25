import { expect, it } from 'vitest'
import { searchable } from './text'

it('matches Vietnamese typed without accents', () => {
  expect(searchable('Cà phê sữa đá')).toBe('ca phe sua da')
  expect(searchable('ĐẬU HŨ')).toBe('dau hu')
})
