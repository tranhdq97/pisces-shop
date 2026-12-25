/** Price tiers and order totals. Mirrors resolve_price_tier / totals.py on the server. */
import { roundMoney } from '../../lib/money'

export const canSellWholesale = (user) =>
  user?.can_sell_wholesale === true || user?.price_tier === 'wholesale' || user?.role === 'superadmin'

export const defaultPriceTier = (user) => (user?.price_tier === 'wholesale' ? 'wholesale' : 'retail')

/** Items without a wholesale price sell at retail, same as the server. */
export const effectivePrice = (item, tier) =>
  Number(tier === 'wholesale' && item?.wholesale_price != null ? item.wholesale_price : item?.price ?? 0)

export const orderPriceTier = (order) =>
  order.details.some((d) => d.price_tier === 'wholesale') ? 'wholesale' : 'retail'

export const orderTitle = (order, t) =>
  order.order_flow === 'takeaway'
    ? t('orders.flow_takeaway')
    : t('orders.table', { n: order.table_name ?? '—' })

/** A cancelled order is closed; a paid one is for superadmins only. */
export const canEditOrder = (order, { canEdit, isSuperadmin }) =>
  canEdit && order.status !== 'cancelled' && (order.status !== 'completed' || isSuperadmin)

export const itemsEditable = (order) => ['pending', 'in_progress'].includes(order.status)

/** Unpaid orders of a table; what the next bill will collect. */
export const isOpenOrder = (order) => !['cancelled', 'completed'].includes(order.status)

export const sumTotals = (orders) => roundMoney(orders.reduce((sum, o) => sum + Number(o.total), 0))
