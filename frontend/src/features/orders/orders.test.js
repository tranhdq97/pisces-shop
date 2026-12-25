import { describe, expect, it } from 'vitest'
import { cartDetails, cartFromDetails, cartSubtotal, offMenuItems, stockLimit, withAdjustment, withQty } from './cart'
import { discountBody, discountError, paymentBody, paymentValid, sameDiscount } from './checkout'
import { priorityLine } from './kitchen'
import { canEditOrder, effectivePrice, sumTotals } from './pricing'

const PHO = { id: 'pho', price: '50000', wholesale_price: '45000' }
const TEA = { id: 'tea', price: '10000', wholesale_price: null }

describe('cart', () => {
  it('drops a dish when its quantity reaches zero', () => {
    expect(withQty({ pho: { qty: 1 } }, 'pho', 0)).toEqual({})
  })
  it('forgets an adjustment that returns to the recipe quantity', () => {
    const cart = withAdjustment({ pho: { qty: 1 } }, 'pho', 'beef', 0.2, 0.1)
    expect(cart.pho.adjustments).toEqual({ beef: 0.2 })
    expect(withAdjustment(cart, 'pho', 'beef', 0.1, 0.1).pho.adjustments).toEqual({})
  })
  it('survives a round trip through an order', () => {
    const details = [
      { item_id: 'pho', qty: 2, ingredient_adjustments: [{ stock_item_id: 'beef', quantity: 0.3 }] },
      { item_id: 'tea', qty: 1 },
    ]
    expect(cartDetails(cartFromDetails(details))).toEqual(details)
  })
  it('adds up repeated lines of one dish', () => {
    expect(cartFromDetails([{ item_id: 'tea', qty: 1 }, { item_id: 'tea', qty: 2 }]).tea.qty).toBe(3)
  })
  it('totals per price tier, falling back to retail', () => {
    const cart = { pho: { qty: 2 }, tea: { qty: 1 } }
    expect(cartSubtotal(cart, [PHO, TEA], 'retail')).toBe(110_000)
    expect(cartSubtotal(cart, [PHO, TEA], 'wholesale')).toBe(100_000)
    expect(effectivePrice(TEA, 'wholesale')).toBe(10_000)
  })
  it('counts stock already held by the order being edited', () => {
    expect(stockLimit({ max_orderable_qty: 3 }, 2)).toBe(5)
    expect(stockLimit({ ingredients_available: false }, 2)).toBe(2)
    expect(stockLimit({})).toBeNull()
    expect(stockLimit({ off_menu: true })).toBe(0)
  })
  it('keeps dishes that left the menu visible', () => {
    const [gone] = offMenuItems([{ item_id: 'old', name: 'Old', unit_price: 5 }, { item_id: 'pho' }], [PHO])
    expect(gone).toMatchObject({ id: 'old', name: 'Old', off_menu: true })
  })
})

describe('checkout', () => {
  it('validates discounts', () => {
    expect(discountError({ type: 'none', value: '' })).toBeNull()
    expect(discountError({ type: 'percent', value: '101' })).toBe('orders.err_discount_pct')
    expect(discountError({ type: 'fixed', value: '' })).toBe('orders.err_discount_fixed')
    expect(discountError({ type: 'fixed', value: '5000' })).toBeNull()
  })
  it('sends nulls to clear a discount', () => {
    expect(discountBody({ type: 'none', value: '10' })).toEqual({ discount_type: null, discount_value: null })
  })
  it('compares discounts by meaning, not by input type', () => {
    expect(sameDiscount({ type: 'percent', value: '10' }, { type: 'percent', value: 10 })).toBe(true)
    expect(sameDiscount({ type: 'none', value: '10' }, { type: 'none', value: '' })).toBe(true)
  })
  it('needs both parts in a mixed payment', () => {
    expect(paymentValid({ method: 'mixed', cash: '' }, 100)).toBe(false)
    expect(paymentValid({ method: 'mixed', cash: 100 }, 100)).toBe(false)
    expect(paymentValid({ method: 'mixed', cash: 40 }, 100)).toBe(true)
    expect(paymentBody({ method: 'cash', cash: 40 })).toEqual({ payment_method: 'cash' })
  })
})

describe('orders', () => {
  it('lets only superadmins edit a paid order, and nobody a cancelled one', () => {
    const staff = { canEdit: true, isSuperadmin: false }
    expect(canEditOrder({ status: 'pending' }, staff)).toBe(true)
    expect(canEditOrder({ status: 'completed' }, staff)).toBe(false)
    expect(canEditOrder({ status: 'completed' }, { canEdit: true, isSuperadmin: true })).toBe(true)
    expect(canEditOrder({ status: 'cancelled' }, { canEdit: true, isSuperadmin: true })).toBe(false)
  })
  it('adds totals that arrive as strings', () => {
    expect(sumTotals([{ total: '10000.00' }, { total: 2500.5 }])).toBe(12_500.5)
  })
  it('points the kitchen at the quickest unserved dish', () => {
    const lines = [
      { name: 'slow', qty: 1, prep_minutes: 20 },
      { name: 'served', qty: 1, served_qty: 1, prep_minutes: 1 },
      { name: 'quick', qty: 2, served_qty: 1, prep_minutes: 5 },
    ]
    expect(priorityLine(lines).name).toBe('quick')
    expect(priorityLine([{ qty: 1, served_qty: 1 }])).toBeNull()
  })
})
