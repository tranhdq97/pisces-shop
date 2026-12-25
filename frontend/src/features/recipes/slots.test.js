import { describe, expect, it } from 'vitest'
import { isIncomplete, newSlot, toLines, toSlots } from './slots'

const line = (id, quantity, group = null, priority = 0) => ({
  stock_item_id: id, quantity, notes: null, substitute_group: group, priority,
})
const ids = (slots) => slots.map((s) => s.options.map((o) => o.stock_item_id))

describe('recipe slots', () => {
  it('groups alternatives in order of preference', () => {
    expect(ids(toSlots([line('bread', 1), line('coffee', 1, 1, 1), line('tea', 1, 1, 0)]))).toEqual([['bread'], ['tea', 'coffee']])
  })
  it('round-trips through the API shape', () => {
    const lines = [line('bread', 1), line('tea', 2, 2, 0), line('coffee', 3, 2, 1)]
    expect(toLines(toSlots(lines))).toEqual(lines)
  })
  it('repairs a group saved without its main ingredient, like the server does', () => {
    expect(ids(toSlots([line('alt', 1, 1), line('main', 1), line('salt', 5)]))).toEqual([['main', 'alt'], ['salt']])
  })
  it('skips untouched rows and flags half-filled ones', () => {
    const [option] = newSlot().options
    expect(toLines([{ options: [option] }])).toEqual([])
    expect(isIncomplete(option)).toBe(false)
    expect(isIncomplete({ ...option, stock_item_id: 'tea' })).toBe(true)
    expect(isIncomplete({ ...option, stock_item_id: 'tea', quantity: '0' })).toBe(true)
  })
})
