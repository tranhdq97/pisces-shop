/** Every cache that an order, payment or stock movement can change (first part of the query key). */
const SALES_KEYS = new Set([
  'orders', 'table-orders', 'tables', 'order-payment', 'items',
  'cashier-shift', 'cashier-shifts', 'cashier-shift-detail',
  'inventory-items', 'inventory-entries', 'inventory-log',
  'dashboard', 'financials-pnl', 'financials-yearly',
])

/** Only queries on screen refetch right away; the rest refresh when next opened. */
export const invalidateSales = (qc) =>
  qc.invalidateQueries({ predicate: (query) => SALES_KEYS.has(query.queryKey[0]) })
