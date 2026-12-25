import { expect, it } from 'vitest'
import { itemTotals, mergeCategoryItems, peak } from './stats'

const row = (id, qty, cost, complete = true) => ({
  item_id: id, total_qty: qty, total_revenue: String(qty * 10), total_cost: cost, cost_complete: complete,
})

it('merges a dish listed in several categories, best seller first', () => {
  const merged = mergeCategoryItems([{ items: [row('a', 1, 4), row('b', 2, null, false)] }, { items: [row('a', 3, 6)] }])
  expect(merged.map((r) => [r.item_id, r.total_qty, r.total_revenue, r.total_cost])).toEqual([['a', 4, 40, 10], ['b', 2, '20', null]])
})

it('marks the cost total incomplete when any dish has no cost', () => {
  expect(itemTotals([row('a', 1, 4)]).costComplete).toBe(true)
  expect(itemTotals([row('a', 1, 4), row('b', 1, null)])).toMatchObject({ cost: 4, costComplete: false })
})

it('has no peak when nothing was sold', () => {
  expect(peak([{ n: 0 }, { n: 0 }], 'n')).toBeNull()
  expect(peak([{ n: 1 }, { n: 3 }], 'n')).toEqual({ n: 3 })
})
