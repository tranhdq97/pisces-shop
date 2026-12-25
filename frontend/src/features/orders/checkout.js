/** State and validation behind DiscountFields and PaymentFields. */

export const NO_DISCOUNT = { type: 'none', value: '' }

export const discountOf = (order) =>
  order.discount_type
    ? { type: order.discount_type, value: Number(order.discount_value ?? 0) }
    : NO_DISCOUNT

/** Translation key of the problem, or null. */
export function discountError({ type, value }) {
  if (type === 'none') return null
  const n = Number(value)
  const valid = value !== '' && n >= 0 && (type !== 'percent' || n <= 100)
  if (valid) return null
  return type === 'percent' ? 'orders.err_discount_pct' : 'orders.err_discount_fixed'
}

export const discountBody = ({ type, value }) =>
  type === 'none'
    ? { discount_type: null, discount_value: null }
    : { discount_type: type, discount_value: Number(value) }

export const sameDiscount = (a, b) =>
  a.type === b.type && (a.type === 'none' || Number(a.value) === Number(b.value))

export const DEFAULT_PAYMENT = { method: 'transfer', cash: '' }

/** A mixed payment needs a cash part strictly between zero and the total. */
export const paymentValid = ({ method, cash }, total) =>
  method !== 'mixed' || (Number(cash) > 0 && Number(cash) < total)

export const paymentBody = ({ method, cash }) => ({
  payment_method: method,
  ...(method === 'mixed' && { cash_amount: Number(cash) }),
})
