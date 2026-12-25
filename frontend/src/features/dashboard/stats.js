/** Pure calculations behind the dashboard tables and charts. */

const addNullable = (a, b) => (a == null && b == null ? null : Number(a ?? 0) + Number(b ?? 0))

/** The same dish can appear in several categories; add it up once, best seller first. */
export function mergeCategoryItems(categories) {
  const byId = new Map()
  for (const item of categories.flatMap((c) => c.items)) {
    const row = byId.get(item.item_id)
    byId.set(item.item_id, row ? {
      ...row,
      total_qty: row.total_qty + item.total_qty,
      total_revenue: Number(row.total_revenue) + Number(item.total_revenue),
      total_cost: addNullable(row.total_cost, item.total_cost),
      cost_complete: row.cost_complete && item.cost_complete,
    } : item)
  }
  return [...byId.values()].sort((a, b) => b.total_qty - a.total_qty)
}

export const itemTotals = (items) => items.reduce((sum, r) => ({
  qty: sum.qty + r.total_qty,
  revenue: sum.revenue + Number(r.total_revenue),
  cost: addNullable(sum.cost, r.total_cost),
  costComplete: sum.costComplete && r.cost_complete && r.total_cost != null,
}), { qty: 0, revenue: 0, cost: null, costComplete: true })

/** Row with the largest `key`, or null when everything is zero. */
export const peak = (rows, key) =>
  rows.reduce((best, r) => (r[key] > (best?.[key] ?? 0) ? r : best), null)

/** 135 → "2 giờ 15 phút" (words come from `t`). */
export function formatMinutes(minutes, t) {
  if (!(minutes > 0)) return '—'
  const total = Math.round(minutes)
  const parts = [
    ['dash.n_days', Math.floor(total / 1440)],
    ['dash.n_hours', Math.floor((total % 1440) / 60)],
    ['dash.n_minutes', total % 60],
  ].filter(([, n]) => n > 0)
  return parts.length ? parts.map(([key, n]) => t(key, { n })).join(' ') : t('dash.n_minutes', { n: 0 })
}
