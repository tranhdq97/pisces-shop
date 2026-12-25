/**
 * Pure cart helpers. A cart maps menu item id → { qty, adjustments? }, where `adjustments`
 * maps stock item id → quantity per portion (only the ones that differ from the recipe).
 */
import { roundMoney } from '../../lib/money'
import { effectivePrice } from './pricing'

export const cartQty = (cart, id) => cart[id]?.qty ?? 0

export function withQty(cart, id, qty) {
  if (qty > 0) return { ...cart, [id]: { ...cart[id], qty } }
  const rest = { ...cart }
  delete rest[id]
  return rest
}

export function withAdjustment(cart, id, stockItemId, quantity, recipeQuantity) {
  const adjustments = { ...cart[id]?.adjustments }
  if (Math.abs(quantity - recipeQuantity) < 1e-9) delete adjustments[stockItemId]
  else adjustments[stockItemId] = quantity
  return { ...cart, [id]: { ...cart[id], adjustments } }
}

export const isCustomized = (line) => Object.keys(line?.adjustments ?? {}).length > 0

export const cartDetails = (cart) =>
  Object.entries(cart).map(([item_id, line]) => ({
    item_id,
    qty: line.qty,
    ...(isCustomized(line) && {
      ingredient_adjustments: Object.entries(line.adjustments).map(([stock_item_id, quantity]) => ({
        stock_item_id, quantity,
      })),
    }),
  }))

export function cartFromDetails(details) {
  const cart = {}
  for (const d of details) {
    const adjustments = Object.fromEntries(
      (d.ingredient_adjustments ?? []).map((a) => [a.stock_item_id, a.quantity]),
    )
    cart[d.item_id] = {
      qty: cartQty(cart, d.item_id) + d.qty,
      adjustments: { ...cart[d.item_id]?.adjustments, ...adjustments },
    }
  }
  return cart
}

export const cartSubtotal = (cart, items, tier) =>
  roundMoney(items.reduce((sum, item) => sum + effectivePrice(item, tier) * cartQty(cart, item.id), 0))

/**
 * Portions that can be sold, or null when stock does not limit the dish. `held` is what the
 * order being edited already took from stock: saving gives that back first.
 */
export function stockLimit(item, held = 0) {
  if (item.off_menu) return 0
  if (item.max_orderable_qty != null) return Math.max(0, Number(item.max_orderable_qty)) + held
  return item.ingredients_available === false ? held : null
}

/** Dishes on the order that left the menu since, shaped like menu items so they stay visible. */
export const offMenuItems = (details, items) => {
  const known = new Set(items.map((i) => i.id))
  return details
    .filter((d) => !known.has(d.item_id))
    .map((d) => ({ id: d.item_id, name: d.name, price: d.unit_price, off_menu: true }))
}
