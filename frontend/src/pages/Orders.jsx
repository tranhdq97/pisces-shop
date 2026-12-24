import { useState, useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Clock, Ban, Pencil, User, Trash2, Download, CheckCircle2, Tag, Banknote, Armchair, ShoppingBag } from 'lucide-react'
import Layout from '../components/Layout'
import Modal from '../components/Modal'
import Button from '../components/Button'
import Badge from '../components/Badge'
import Input from '../components/Input'
import MoneyInput from '../components/MoneyInput'
import Spinner from '../components/Spinner'
import DineInFloor from '../components/DineInFloor'
import ItemThumb from '../components/ItemThumb'
import { getOrders, getOrderFormDefaults, createOrder, updateStatus, updateOrder, deleteOrder, serveOrderItem, patchOrderDiscount, getOrderPayment, payTakeawayOrder } from '../api/orders'
import { updatePayment } from '../api/cashier'
import { getCategories, getItems } from '../api/menu'
import { getRecipe } from '../api/recipes'
import { getTables } from '../api/tables'
import { getCurrentShift } from '../api/cashier'
import { getAllUsers } from '../api/auth'
import { useT } from '../i18n'
import { useAuth } from '../hooks/useAuth'
import { apiErr } from '../api/apiErr'
import { exportCsv } from '../utils/exportCsv'

const currency = (n) =>
  Number(n).toLocaleString('vi-VN', { style: 'currency', currency: 'VND' })

function roundMoney(n) {
  return Math.round(Number(n) * 100) / 100
}

/** Client preview; mirrors backend caps (percent 0–100, fixed capped at subtotal). */
function previewDiscountAmount(subtotal, discountType, discountValueRaw) {
  const sub = Number(subtotal)
  if (!discountType || discountValueRaw === '' || discountValueRaw == null) return 0
  const v = Number(discountValueRaw)
  if (Number.isNaN(v) || v < 0) return 0
  if (discountType === 'percent') {
    const pct = Math.min(100, v)
    return roundMoney(Math.min(sub, (sub * pct) / 100))
  }
  if (discountType === 'fixed') return roundMoney(Math.min(sub, v))
  return 0
}

function orderTotals(order) {
  if (order?.subtotal != null && order?.total != null) {
    const da = Number(order.discount_amount ?? 0)
    return {
      subtotal: Number(order.subtotal),
      discountAmount: da,
      total: Number(order.total),
      hasDiscount: Boolean(order.discount_type && da > 0),
    }
  }
  const subtotal = (order?.details ?? []).reduce((s, d) => s + Number(d.subtotal), 0)
  return { subtotal, discountAmount: 0, total: subtotal, hasDiscount: false }
}

/** Mirrors backend resolve_price_tier: wholesale-tier users and superadmins may pick wholesale. */
function canSellWholesale(user) {
  if (user?.can_sell_wholesale === true) return true
  return user?.price_tier === 'wholesale' || user?.role === 'superadmin'
}

function defaultPriceTier(user) {
  return user?.price_tier === 'wholesale' ? 'wholesale' : 'retail'
}

/** Items without a wholesale price fall back to retail, same as the server. */
function effectivePrice(item, tier) {
  return tier === 'wholesale' && item?.wholesale_price != null
    ? Number(item.wholesale_price)
    : Number(item?.price ?? 0)
}

function orderPriceTier(order) {
  return (order?.details ?? []).some((d) => d.price_tier === 'wholesale') ? 'wholesale' : 'retail'
}

function PriceTierToggle({ value, onChange, t }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium text-slate-700">{t('orders.price_tier_label')}</span>
      <div role="radiogroup" className="inline-flex rounded-lg border border-border p-0.5 bg-white">
        {['retail', 'wholesale'].map((opt) => {
          const active = value === opt
          return (
            <button
              key={opt}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(opt)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                active
                  ? opt === 'wholesale' ? 'bg-purple-600 text-white' : 'bg-slate-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t(`users.price_tier_${opt}`)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Cart line: { qty, ingredientAdjustments?: { [stockItemId]: number } } */
function cartEntryQty(cart, id) {
  const e = cart[id]
  if (!e) return 0
  return typeof e === 'number' ? e : (e.qty ?? 0)
}

function setCartEntryQty(cart, id, qty) {
  const prev = cart[id]
  const extras = typeof prev === 'object' && prev ? { ingredientAdjustments: prev.ingredientAdjustments } : {}
  if (qty <= 0) {
    const { [id]: _, ...rest } = cart
    return rest
  }
  if (typeof prev === 'object' && prev) return { ...cart, [id]: { ...prev, qty } }
  return { ...cart, [id]: { qty, ...extras } }
}

function cartToDetails(cart) {
  return Object.entries(cart)
    .map(([item_id, val]) => {
      const qty = cartEntryQty({ [item_id]: val }, item_id)
      const detail = { item_id, qty }
      const adj = typeof val === 'object' && val?.ingredientAdjustments
      if (adj && Object.keys(adj).length) {
        detail.ingredient_adjustments = Object.entries(adj).map(([stock_item_id, quantity]) => ({
          stock_item_id,
          quantity: Number(quantity),
        }))
      }
      return detail
    })
    .filter((d) => d.qty > 0)
}

function orderDetailsToCart(details) {
  const cart = {}
  for (const d of details ?? []) {
    const entry = { qty: d.qty }
    if (d.ingredient_adjustments?.length) {
      entry.ingredientAdjustments = Object.fromEntries(
        d.ingredient_adjustments.map((a) => [a.stock_item_id, a.quantity]),
      )
    }
    cart[d.item_id] = entry
  }
  return cart
}

function ingredientStep(baseQty) {
  const n = Number(baseQty)
  if (n >= 10) return 1
  if (n >= 1) return 0.1
  return 0.01
}

function fmtIngredientQty(n) {
  const v = Number(n)
  if (Number.isNaN(v)) return '0'
  return Number(v.toFixed(3)).toString()
}

/** Cap cart qty to max_orderable_qty from API (AND + OR substitute groups). */
function clampCartToMaxStock(cart, items) {
  if (!items?.length) return cart
  let changed = false
  const next = { ...cart }
  for (const id of Object.keys(next)) {
    const row = items.find((i) => i.id === id)
    if (!row) continue
    if (row.max_orderable_qty == null || row.max_orderable_qty === undefined) continue
    const cap = Math.max(0, Number(row.max_orderable_qty))
    const qty = cartEntryQty(next, id)
    if (qty > cap) {
      changed = true
      if (cap <= 0) delete next[id]
      else next[id] = typeof next[id] === 'number' ? { qty: cap } : { ...next[id], qty: cap }
    }
  }
  return changed ? next : cart
}

function timeAgo(iso, t) {
  const mins = Math.floor((Date.now() - new Date(iso)) / 60000)
  if (mins < 1) return t('orders.just_now')
  if (mins < 60) return t('orders.mins_ago', { n: mins })
  return t('orders.hours_ago', { n: Math.floor(mins / 60) })
}

const todayStr = () => new Date().toLocaleDateString('en-CA')
const fmtDayHeader = (isoDay) =>
  new Date(isoDay + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })

const ALL_STATUSES = ['pending', 'in_progress', 'delivered', 'completed', 'cancelled']
const OPEN_STATUSES = ['pending', 'in_progress', 'delivered']
const PAYMENT_METHODS = ['transfer', 'cash', 'mixed']
const DEFAULT_PAYMENT_METHOD = 'transfer'

// ──────────────────────────────────────────────────────────────────────────────
function OrderCard({
  order, onAction, onEditOrder, onDelete, onCancelCompleted,
  onServeItem, onPayTakeaway, servingItem, t, canEdit, canStart, canPay, isSuperadmin, usersMap,
}) {
  const [serveDialog, setServeDialog] = useState(null) // { itemId, name, remaining }
  const [serveQty, setServeQty] = useState(1)

  const { subtotal, discountAmount, total, hasDiscount } = orderTotals(order)

  function handleServeClick(d, remaining) {
    if (remaining === 1) {
      onServeItem(order.id, d.item_id, 1)
    } else {
      setServeDialog({ itemId: d.item_id, name: d.name, remaining })
      setServeQty(remaining)
    }
  }

  // Each action has an optional `perm` to control which permission is needed.
  // perm: 'start' | 'edit' | 'superadmin'
  // action: 'delete' | 'cancel_completed' (else falls back to status transition)
  const isTakeaway = order.order_flow === 'takeaway'
  const completeLabel = isTakeaway ? 'orders.complete_ready_btn' : 'orders.deliver_btn'
  const ACTIONS = {
    pending:     [{ labelKey: 'orders.start',       status: 'in_progress', variant: 'primary', perm: 'start' },
                  { labelKey: 'orders.cancel_btn',  status: 'cancelled',   variant: 'danger',  perm: 'edit'  }],
    in_progress: [{ labelKey: completeLabel,        status: 'delivered',   variant: 'success', perm: 'edit'  },
                  { labelKey: 'orders.cancel_btn',  status: 'cancelled',   variant: 'danger',  perm: 'edit'  }],
    delivered:   [{ labelKey: 'orders.cancel_btn',  status: 'cancelled',   variant: 'danger',  perm: 'edit'  }],
    completed:   [{ labelKey: 'orders.cancel_completed_btn', action: 'cancel_completed', variant: 'danger', perm: 'superadmin' }],
    cancelled:   [{ labelKey: 'orders.delete_btn', action: 'delete', variant: 'danger', perm: 'edit' }],
  }
  const showTakeawayPay = isTakeaway && canPay && !['completed', 'cancelled'].includes(order.status)

  const actions = (ACTIONS[order.status] ?? []).filter((a) => {
    if (a.perm === 'start') return canStart
    if (a.perm === 'superadmin') return isSuperadmin
    return canEdit
  })
  const canEditOrder = canEditOrderFor(order, { canEdit, isSuperadmin })

  return (
    <>
      <div className="bg-card rounded-xl border border-border p-4 space-y-3">
        <div className="flex items-start justify-between">
          <div>
            <p className="font-semibold text-slate-800">
              {order.order_flow === 'takeaway'
                ? t('orders.flow_takeaway')
                : t('orders.table', { n: order.table_name ?? order.table_id })}
            </p>
            <p className="text-xs text-muted flex items-center gap-1 mt-0.5">
              <Clock size={12} /> {timeAgo(order.created_at, t)}
            </p>
            {order.created_by_id && usersMap[order.created_by_id] && (
              <p className="text-xs text-muted flex items-center gap-1 mt-0.5">
                <User size={11} /> {t('orders.created_by', { name: usersMap[order.created_by_id] })}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1 flex-wrap justify-end">
            {orderPriceTier(order) === 'wholesale' && (
              <Badge color="purple">{t('users.price_tier_wholesale')}</Badge>
            )}
            {order.order_flow === 'takeaway' && (
              <Badge color="purple">{t('orders.flow_takeaway')}</Badge>
            )}
            <Badge variant="status" value={order.status} />
          </div>
        </div>

        <ul className="text-sm text-slate-600 space-y-1">
          {order.details.map((d) => {
            const servedQty = d.served_qty ?? 0
            const remaining = d.qty - servedQty
            const done = remaining <= 0
            const showServe = canEdit && order.status === 'in_progress' && !done
            const isServing = servingItem?.orderId === order.id && servingItem?.itemId === d.item_id
            return (
              <li key={d.item_id} className="flex items-center gap-2">
                {order.status === 'in_progress' && (
                  done
                    ? <CheckCircle2 size={14} className="text-emerald-500 flex-shrink-0" />
                    : <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-300 flex-shrink-0" />
                )}
                <span className={`flex-1 ${done ? 'line-through text-muted' : ''}`}>
                  {d.qty}× {d.name}
                  {d.ingredient_adjustments?.length > 0 && (
                    <span className="block text-xs text-amber-700 font-normal mt-0.5">
                      {d.ingredient_adjustments.map((a) => (
                        <span key={a.stock_item_id} className="block">
                          {a.stock_item_name}: {fmtIngredientQty(a.quantity)} {a.stock_item_unit}
                          {' '}
                          <span className="text-amber-600/80">
                            ({t('orders.ingredient_was', { n: fmtIngredientQty(a.recipe_quantity) })})
                          </span>
                        </span>
                      ))}
                    </span>
                  )}
                  {servedQty > 0 && !done && (
                    <span className="ml-1.5 text-xs text-amber-600 font-medium">
                      ({t('orders.served_progress', { served: servedQty, total: d.qty })})
                    </span>
                  )}
                </span>
                {done && d.served_by && (
                  <span className="text-xs text-muted">{d.served_by}</span>
                )}
                {showServe && (
                  <button
                    onClick={() => handleServeClick(d, remaining)}
                    disabled={isServing}
                    className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-md transition-colors flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {t('kitchen.serve_btn')}
                  </button>
                )}
                {!showServe && order.status !== 'in_progress' && (
                  <span className="text-muted">{currency(d.subtotal)}</span>
                )}
              </li>
            )
          })}
        </ul>

        {order.note && (
          <p className="text-sm text-amber-800 bg-amber-50 rounded-lg px-3 py-2 break-words whitespace-pre-wrap">
            {t('orders.note_label')} {order.note}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border">
          <div className="text-sm min-w-0">
            {hasDiscount ? (
              <div className="space-y-0.5">
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-muted">
                  <span>{t('orders.subtotal')}</span>
                  <span className="font-medium text-slate-700">{currency(subtotal)}</span>
                </div>
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-amber-800">
                  <span>{t('orders.discount_line')}</span>
                  <span className="font-medium">−{currency(discountAmount)}</span>
                </div>
                <p className="font-bold text-slate-800 pt-0.5">{t('orders.total')} {currency(total)}</p>
              </div>
            ) : (
              <p className="font-bold text-slate-800">{currency(total)}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {canEditOrder && (
              <Button size="sm" variant="secondary" onClick={() => onEditOrder(order)}>
                <Pencil size={13} /> {t('orders.edit_order')}
              </Button>
            )}
            {showTakeawayPay && (
              <Button size="sm" variant="primary" onClick={() => onPayTakeaway(order)}>
                <Banknote size={13} /> {t('orders.pay_takeaway_btn')}
              </Button>
            )}
            {actions.map((a) => (
              <Button
                key={a.action ?? a.status}
                size="sm"
                variant={a.variant}
                onClick={() => {
                  if (a.action === 'delete') return onDelete(order.id)
                  if (a.action === 'cancel_completed') return onCancelCompleted(order)
                  return onAction(order.id, a.status)
                }}
              >
                {t(a.labelKey)}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {serveDialog && (
        <Modal open onClose={() => setServeDialog(null)} title={t('orders.serve_modal_title', { name: serveDialog.name })} maxWidth="max-w-xs" alwaysCenter>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-700 block mb-2">
                {t('orders.serve_qty_label')}
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setServeQty((q) => Math.max(1, q - 1))}
                  disabled={serveQty <= 1}
                  className="w-11 h-11 rounded-xl border-2 border-slate-200 text-xl font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex-shrink-0 flex items-center justify-center"
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={serveDialog.remaining}
                  value={serveQty}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    if (!isNaN(v)) setServeQty(Math.min(serveDialog.remaining, Math.max(1, v)))
                  }}
                  className="flex-1 text-center text-2xl font-bold text-slate-800 border-2 border-slate-200 rounded-xl h-11 focus:outline-none focus:border-brand-500"
                />
                <button
                  type="button"
                  onClick={() => setServeQty((q) => Math.min(serveDialog.remaining, q + 1))}
                  disabled={serveQty >= serveDialog.remaining}
                  className="w-11 h-11 rounded-xl border-2 border-slate-200 text-xl font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex-shrink-0 flex items-center justify-center"
                >
                  +
                </button>
              </div>
              <p className="text-xs text-muted mt-2 text-center">
                {t('orders.serve_remaining', { n: serveDialog.remaining })}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="success"
                className="flex-1"
                onClick={() => { onServeItem(order.id, serveDialog.itemId, serveQty); setServeDialog(null) }}
                disabled={serveQty < 1 || serveQty > serveDialog.remaining}
              >
                {serveQty >= serveDialog.remaining
                  ? t('orders.serve_all_btn', { n: serveDialog.remaining })
                  : t('orders.serve_partial_btn', { n: serveQty })}
              </Button>
              <Button variant="secondary" onClick={() => setServeDialog(null)}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}

// ──────────────────────────────────────────────────────────────────────────────
function IngredientCustomizePanel({ itemId, itemName, cart, setCart, t }) {
  const { data: recipe, isLoading } = useQuery({
    queryKey: ['recipe', itemId],
    queryFn: () => getRecipe(itemId),
    enabled: Boolean(itemId),
  })

  const entry = cart[itemId]
  const overrides = (typeof entry === 'object' && entry?.ingredientAdjustments) || {}

  const setOverride = (stockItemId, baseQty, delta) => {
    const step = ingredientStep(baseQty)
    setCart((c) => {
      const cur = c[itemId]
      const qty = cartEntryQty(c, itemId)
      const prevAdj = typeof cur === 'object' && cur?.ingredientAdjustments ? { ...cur.ingredientAdjustments } : {}
      const current = prevAdj[stockItemId] ?? baseQty
      const nextVal = Math.max(0, Math.round((current + delta * step) * 1000) / 1000)
      const nextAdj = { ...prevAdj }
      if (Math.abs(nextVal - baseQty) <= 1e-9) delete nextAdj[stockItemId]
      else nextAdj[stockItemId] = nextVal
      return {
        ...c,
        [itemId]: {
          qty,
          ...(Object.keys(nextAdj).length ? { ingredientAdjustments: nextAdj } : {}),
        },
      }
    })
  }

  if (isLoading) {
    return <p className="text-xs text-muted px-3 py-2">{t('orders.ingredients_loading')}</p>
  }
  if (!recipe?.ingredients?.length) {
    return <p className="text-xs text-muted px-3 py-2">{t('orders.no_recipe_ingredients')}</p>
  }

  const orGroups = new Map()
  const andIngredients = []
  for (const ing of recipe.ingredients) {
    if (ing.substitute_group != null) {
      const g = ing.substitute_group
      if (!orGroups.has(g)) orGroups.set(g, [])
      orGroups.get(g).push(ing)
    } else {
      andIngredients.push(ing)
    }
  }

  return (
    <div className="mx-3 mb-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 space-y-1.5">
      <p className="text-xs font-medium text-amber-900">{t('orders.customize_ingredients', { name: itemName })}</p>
      {andIngredients.map((ing) => {
        const base = Number(ing.quantity)
        const effective = overrides[ing.stock_item_id] ?? base
        const changed = Math.abs(effective - base) > 1e-9
        return (
          <div key={ing.stock_item_id} className="flex items-center justify-between gap-2 text-xs">
            <span className={`min-w-0 truncate ${changed ? 'text-amber-900 font-medium' : 'text-slate-600'}`}>
              {ing.stock_item_name}
              <span className="text-muted ml-1">({ing.stock_item_unit})</span>
            </span>
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={() => setOverride(ing.stock_item_id, base, -1)}
                disabled={effective <= 0}
                className="h-6 w-6 rounded border border-amber-200 text-slate-600 hover:bg-amber-100 text-sm font-bold disabled:opacity-30"
              >
                −
              </button>
              <span className="w-14 text-center font-medium tabular-nums">{fmtIngredientQty(effective)}</span>
              <button
                type="button"
                onClick={() => setOverride(ing.stock_item_id, base, 1)}
                className="h-6 w-6 rounded border border-amber-200 text-slate-600 hover:bg-amber-100 text-sm font-bold"
              >
                +
              </button>
            </div>
          </div>
        )
      })}
      {[...orGroups.entries()].map(([groupId, opts]) => (
        <div key={`or-${groupId}`} className="text-xs text-slate-600 border-l-2 border-amber-300 pl-2">
          <p className="font-medium text-amber-800">{t('orders.or_substitutes_label')}</p>
          <p className="text-muted mt-0.5">
            {opts
              .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
              .map((o) => o.stock_item_name)
              .join(` ${t('recipes.or_badge')} `)}
          </p>
          <p className="text-muted mt-0.5">{t('orders.or_substitutes_hint')}</p>
        </div>
      ))}
    </div>
  )
}

function ItemSelector({ categories, items, cart, setCart, t, priceTier = 'retail' }) {
  const [search, setSearch] = useState('')
  const [activeCat, setActiveCat] = useState(null)
  const [customizeItemId, setCustomizeItemId] = useState(null)
  const effectiveCat = activeCat ?? categories[0]?.id

  const visibleItems = items.filter((i) =>
    i.category_id === effectiveCat &&
    (search === '' || i.name.toLowerCase().includes(search.toLowerCase()))
  )

  const setQty = (id, delta) =>
    setCart((c) => {
      const row = items.find((i) => i.id === id)
      const stockOk = row?.ingredients_available !== false
      if (delta > 0 && !stockOk) return c
      const cap =
        row?.max_orderable_qty != null && row?.max_orderable_qty !== undefined
          ? Math.max(0, Number(row.max_orderable_qty))
          : null
      const cur = cartEntryQty(c, id)
      if (delta > 0 && cap != null && cur >= cap) return c
      const next = cur + delta
      if (next <= 0) {
        if (customizeItemId === id) setCustomizeItemId(null)
        return setCartEntryQty(c, id, 0)
      }
      const capped = cap != null && next > cap ? cap : next
      return setCartEntryQty(c, id, capped)
    })

  return (
    <div>
      <p className="text-sm font-medium text-slate-700 mb-2">{t('orders.select_items')}</p>
      <div className="flex gap-1 flex-wrap mb-2">
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setActiveCat(c.id)}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
              effectiveCat === c.id
                ? 'bg-brand-500 text-white border-brand-500'
                : 'bg-white text-slate-600 border-border hover:bg-slate-50'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>
      <input
        type="search"
        placeholder={t('orders.search_items')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full h-9 rounded-lg border border-border px-3 text-sm outline-none focus:border-brand-500 mb-2"
      />
      <div className="space-y-1 max-h-64 overflow-y-auto">
        {visibleItems.map((item) => {
          const qty = cartEntryQty(cart, item.id)
          const entry = cart[item.id]
          const hasCustom =
            typeof entry === 'object'
            && entry?.ingredientAdjustments
            && Object.keys(entry.ingredientAdjustments).length > 0
          const stockOk = item.ingredients_available !== false
          const cap =
            item.max_orderable_qty != null && item.max_orderable_qty !== undefined
              ? Math.max(0, Number(item.max_orderable_qty))
              : null
          const atCap = cap != null && qty >= cap
          const expanded = customizeItemId === item.id
          return (
            <div key={item.id}>
              <div
                className={`flex items-center justify-between rounded-lg px-3 py-2 ${
                  stockOk ? 'hover:bg-slate-50' : 'bg-slate-50/80 opacity-75'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 pr-2">
                <ItemThumb src={item.image_url} alt={item.name} size={40} />
                <div className="min-w-0">
                  <p className={`text-sm ${stockOk ? 'text-slate-700' : 'text-slate-500'}`}>{item.name}</p>
                  {priceTier === 'wholesale' && item.wholesale_price != null ? (
                    <p className="text-xs">
                      <span className="font-medium text-purple-700">{currency(item.wholesale_price)}</span>
                      <span className="ml-1.5 text-muted line-through">{currency(item.price)}</span>
                    </p>
                  ) : (
                    <p className="text-xs text-muted">
                      {currency(item.price)}
                      {priceTier === 'wholesale' && (
                        <span className="ml-1.5 text-amber-700">({t('orders.no_wholesale_price')})</span>
                      )}
                    </p>
                  )}
                  {cap != null && stockOk && (
                    <p className="text-xs text-slate-500 mt-0.5">{t('orders.max_portions_stock', { n: cap })}</p>
                  )}
                  {!stockOk && (
                    <p className="text-xs font-medium text-amber-700 mt-0.5">{t('orders.sold_out_ingredients')}</p>
                  )}
                  {hasCustom && (
                    <p className="text-xs font-medium text-amber-700 mt-0.5">{t('orders.ingredients_customized')}</p>
                  )}
                </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {qty > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setCustomizeItemId(expanded ? null : item.id)}
                        className={`text-xs px-2 py-1 rounded-md border transition-colors ${
                          expanded || hasCustom
                            ? 'border-amber-300 bg-amber-50 text-amber-800'
                            : 'border-border text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {t('orders.ingredients_btn')}
                      </button>
                      <button type="button" onClick={() => setQty(item.id, -1)}
                        className="h-7 w-7 rounded-full border border-border text-slate-600 hover:bg-slate-100 text-sm font-bold">−</button>
                      <span className="w-5 text-center text-sm font-medium">{qty}</span>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setQty(item.id, 1)}
                    disabled={!stockOk || atCap}
                    title={
                      !stockOk
                        ? t('orders.sold_out_ingredients')
                        : atCap
                          ? t('orders.max_portions_stock', { n: cap })
                          : undefined
                    }
                    className="h-7 w-7 rounded-full bg-brand-500 text-white hover:bg-brand-600 text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-brand-500"
                  >+</button>
                </div>
              </div>
              {expanded && qty > 0 && (
                <IngredientCustomizePanel
                  itemId={item.id}
                  itemName={item.name}
                  cart={cart}
                  setCart={setCart}
                  t={t}
                />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ──────────────────────────────────────────────────────────────────────────────
function NewOrderModal({ open, onClose, t, defaultOrderFlow, forceFlow, prefillTableId }) {
  const qc = useQueryClient()
  const { user, refreshUser } = useAuth()
  const showTierToggle = canSellWholesale(user)
  const canPay = user?.permissions?.includes('tables.pay')
  const userTier = user?.price_tier
  useEffect(() => {
    if (open) refreshUser?.()
  }, [open, refreshUser])
  const [priceTier, setPriceTier] = useState(() => defaultPriceTier(user))
  const [tableId, setTableId] = useState('')
  const [orderFlow, setOrderFlow] = useState('dine_in')
  const [note, setNote]       = useState('')
  const [cart, setCart]       = useState({})
  const [discountMode, setDiscountMode] = useState('none')
  const [discountVal, setDiscountVal] = useState('')
  const [error, setError]     = useState('')
  const [submitBusy, setSubmitBusy] = useState(false)
  const [payNow, setPayNow] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState(DEFAULT_PAYMENT_METHOD)
  const [mixedCash, setMixedCash] = useState('')

  const { data: categories = [] } = useQuery({ queryKey: ['categories'], queryFn: getCategories })
  const { data: items = [] }      = useQuery({ queryKey: ['items', 'available'], queryFn: () => getItems(true) })
  const { data: tables = [] }     = useQuery({ queryKey: ['tables'], queryFn: getTables })

  const isTakeaway = orderFlow === 'takeaway'
  const flowLocked = !!forceFlow

  const { data: openShift } = useQuery({
    queryKey: ['cashier-shift'],
    queryFn: getCurrentShift,
    enabled: open && isTakeaway && payNow,
  })

  useEffect(() => {
    if (!open) return
    setPriceTier(defaultPriceTier({ price_tier: userTier }))
    if (forceFlow) setOrderFlow(forceFlow)
    else if (defaultOrderFlow) setOrderFlow(defaultOrderFlow)
    if (prefillTableId) setTableId(prefillTableId)
    else if (forceFlow === 'takeaway') setTableId('')
  }, [open, forceFlow, defaultOrderFlow, prefillTableId, userTier])

  useEffect(() => {
    if (!open) {
      setPaymentMethod(DEFAULT_PAYMENT_METHOD)
      setMixedCash('')
      setPayNow(false)
      setTableId('')
      setError('')
    }
  }, [open])

  useEffect(() => {
    setCart((c) => clampCartToMaxStock(c, items))
  }, [items])

  const activeTables = tables.filter((tb) => tb.is_active)

  const cartSubtotal = Object.keys(cart).reduce((s, id) => {
    const item = items.find((i) => i.id === id)
    const qty = cartEntryQty(cart, id)
    return s + (item ? effectivePrice(item, priceTier) * qty : 0)
  }, 0)
  const previewDisc = previewDiscountAmount(
    cartSubtotal,
    discountMode === 'none' ? null : discountMode,
    discountVal,
  )
  const grandTotal = roundMoney(cartSubtotal - previewDisc)

  const mutation = useMutation({
    mutationFn: (data) => createOrder(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] })
      qc.invalidateQueries({ queryKey: ['table-orders'] })
      qc.invalidateQueries({ queryKey: ['tables'] })
      qc.invalidateQueries({ queryKey: ['items', 'available'] })
      qc.invalidateQueries({ queryKey: ['cashier-shift'] })
      onClose()
      setCart({}); setTableId(''); setNote(''); setDiscountMode('none'); setDiscountVal(''); setError('')
      setPaymentMethod(DEFAULT_PAYMENT_METHOD); setMixedCash(''); setPayNow(false)
    },
  })

  const mixedCashNum = mixedCash === '' ? 0 : Number(mixedCash)
  const mixedTransfer = Math.max(grandTotal - mixedCashNum, 0)
  const canPayNow =
    openShift && (paymentMethod !== 'mixed' || (mixedCashNum > 0 && mixedCashNum < grandTotal))

  const submit = async (withPayment) => {
    setError('')
    if (!isTakeaway && !tableId) { setError(t('orders.err_table')); return }
    if (isTakeaway && withPayment && !canPayNow) {
      setError(t('tables.no_open_shift'))
      return
    }
    const entries = Object.keys(cart).filter((id) => cartEntryQty(cart, id) > 0)
    if (entries.length === 0) { setError(t('orders.err_items')); return }
    setSubmitBusy(true)
    try {
      await qc.fetchQuery({
        queryKey: ['items', 'available'],
        queryFn: () => getItems(true),
      })
      const fresh = qc.getQueryData(['items', 'available']) ?? items
      const nextCart = clampCartToMaxStock({ ...cart }, fresh)
      setCart(nextCart)
      const details = cartToDetails(nextCart)
      if (details.length === 0) {
        setError(t('orders.err_items'))
        return
      }
      for (const d of details) {
        const row = fresh.find((i) => i.id === d.item_id)
        if (!row || row.ingredients_available === false) {
          setError(t('orders.sold_out_ingredients'))
          return
        }
        const cap =
          row.max_orderable_qty != null && row.max_orderable_qty !== undefined
            ? Math.max(0, Number(row.max_orderable_qty))
            : null
        if (cap != null && d.qty > cap) {
          setError(t('orders.err_qty_exceeds_stock', { name: row.name, n: cap }))
          return
        }
      }
      const body = isTakeaway
        ? { order_flow: 'takeaway', note: note || undefined, details }
        : { order_flow: 'dine_in', table_id: tableId, note: note || undefined, details }
      body.price_tier = showTierToggle ? priceTier : 'retail'
      if (isTakeaway && withPayment) {
        body.payment_method = paymentMethod
        if (paymentMethod === 'mixed') body.cash_amount = mixedCashNum
      }
      if (discountMode === 'percent') {
        if (discountVal === '') {
          setError(t('orders.err_discount_pct'))
          return
        }
        const p = Number(discountVal)
        if (Number.isNaN(p) || p < 0 || p > 100) {
          setError(t('orders.err_discount_pct'))
          return
        }
        body.discount_type = 'percent'
        body.discount_value = p
      } else if (discountMode === 'fixed') {
        if (discountVal === '') {
          setError(t('orders.err_discount_fixed'))
          return
        }
        const f = Number(discountVal)
        if (Number.isNaN(f) || f < 0) {
          setError(t('orders.err_discount_fixed'))
          return
        }
        body.discount_type = 'fixed'
        body.discount_value = f
      }
      await mutation.mutateAsync(body)
    } catch (err) {
      setError(apiErr(err, t))
    } finally {
      setSubmitBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={t('orders.new_order')} maxWidth="max-w-xl">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit(isTakeaway && payNow)
        }}
        className="space-y-4"
      >
        {!flowLocked && (
          <div>
            <p className="text-sm font-medium text-slate-700 mb-2">{t('orders.order_flow_label')}</p>
            <div className="flex gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setOrderFlow('dine_in')}
                className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  !isTakeaway
                    ? 'bg-brand-500 text-white border-brand-500'
                    : 'bg-white text-slate-600 border-border hover:bg-slate-50'
                }`}
              >
                {t('orders.flow_dine_in')}
              </button>
              <button
                type="button"
                onClick={() => setOrderFlow('takeaway')}
                className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  isTakeaway
                    ? 'bg-brand-500 text-white border-brand-500'
                    : 'bg-white text-slate-600 border-border hover:bg-slate-50'
                }`}
              >
                {t('orders.flow_takeaway')}
              </button>
            </div>
            <p className="text-xs text-muted mt-2 leading-relaxed">{t('orders.order_flow_hint')}</p>
          </div>
        )}
        {flowLocked && (
          <p className="text-sm text-slate-600">
            <span className="font-medium">{isTakeaway ? t('orders.flow_takeaway') : t('orders.flow_dine_in')}</span>
            {prefillTableId && !isTakeaway && (
              <span className="text-muted"> — {t('orders.table', { n: tables.find((tb) => tb.id === prefillTableId)?.name ?? '' })}</span>
            )}
          </p>
        )}

        {!isTakeaway &&
          (activeTables.length > 0 ? (
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-slate-700">{t('orders.table_number')}</label>
              <select
                value={tableId}
                onChange={(e) => setTableId(e.target.value)}
                required
                className="h-11 rounded-lg border border-border px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              >
                <option value="">{t('orders.select_table_ph')}</option>
                {activeTables.map((tb) => (
                  <option key={tb.id} value={tb.id}>{tb.name}</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-700">
              {t('orders.no_tables_msg')}
            </div>
          ))}

        {showTierToggle && <PriceTierToggle value={priceTier} onChange={setPriceTier} t={t} />}

        <ItemSelector categories={categories} items={items} cart={cart} setCart={setCart} t={t} priceTier={priceTier} />

        <div>
          <p className="text-sm font-medium text-slate-700 mb-2">{t('orders.discount_mode')}</p>
          <div className="flex gap-2 flex-wrap mb-2">
            {(['none', 'percent', 'fixed']).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  if (m === 'none' || discountMode !== m) setDiscountVal('')
                  setDiscountMode(m)
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  discountMode === m
                    ? 'bg-brand-500 text-white border-brand-500'
                    : 'bg-white text-slate-600 border-border hover:bg-slate-50'
                }`}
              >
                {t(`orders.discount_${m}`)}
              </button>
            ))}
          </div>
          {discountMode !== 'none' && (
            discountMode === 'fixed' ? (
              <MoneyInput
                value={discountVal}
                onValueChange={setDiscountVal}
                placeholder={t('orders.discount_value_ph_fixed')}
                className="h-10 rounded-lg border-border px-3"
              />
            ) : (
              <input
                type="number"
                min={0}
                max={100}
                step={0.01}
                placeholder={t('orders.discount_value_ph_pct')}
                value={discountVal}
                onChange={(e) => setDiscountVal(e.target.value)}
                className="w-full h-10 rounded-lg border border-border px-3 text-sm outline-none focus:border-brand-500"
              />
            )
          )}
        </div>

        <Input
          label={t('orders.note_opt')}
          placeholder={t('orders.note_ph')}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        {isTakeaway && canPay && (
          <div className="rounded-xl border border-border px-4 py-3 space-y-3">
            <div className="flex gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setPayNow(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  !payNow ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-slate-600 border-border'
                }`}
              >
                {t('orders.takeaway_hold')}
              </button>
              <button
                type="button"
                onClick={() => setPayNow(true)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  payNow ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-slate-600 border-border'
                }`}
              >
                {t('orders.takeaway_pay_now')}
              </button>
            </div>
            <p className="text-xs text-muted leading-relaxed">
              {payNow ? t('orders.takeaway_pay_now_hint') : t('orders.takeaway_hold_hint')}
            </p>
            {payNow && (
              <>
                <p className="text-sm font-semibold text-slate-700">{t('tables.payment_method_label')}</p>
                {!openShift && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-800">
                    {t('tables.no_open_shift')}{' '}
                    <Link to="/cashier" className="font-semibold underline">{t('nav.cashier')}</Link>
                  </div>
                )}
                <div className="flex flex-wrap gap-3">
                  {PAYMENT_METHODS.map((m) => (
                    <label key={m} className="flex items-center gap-1.5 text-sm cursor-pointer">
                      <input
                        type="radio"
                        name="takeawayPayment"
                        value={m}
                        checked={paymentMethod === m}
                        onChange={() => { setPaymentMethod(m); setMixedCash('') }}
                        className="accent-brand-500"
                      />
                      {t(`tables.payment_${m}`)}
                    </label>
                  ))}
                </div>
                {paymentMethod === 'mixed' && (
                  <div className="space-y-2">
                    <label className="text-sm text-slate-600">{t('tables.mixed_cash_label')}</label>
                    <MoneyInput value={mixedCash} onValueChange={setMixedCash} />
                    {mixedCashNum > 0 && (
                      <p className="text-sm text-slate-600">
                        {t('tables.mixed_transfer_part', { amount: currency(mixedTransfer) })}
                      </p>
                    )}
                    {grandTotal > 0 && mixedCashNum >= grandTotal && (
                      <p className="text-xs text-red-600">{t('tables.mixed_cash_invalid')}</p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {error && (
          <p className="text-sm text-red-600 whitespace-pre-line leading-relaxed">{error}</p>
        )}

        <div className="space-y-1 pt-2 border-t border-border">
          {previewDisc > 0 ? (
            <div className="text-sm text-muted space-y-0.5">
              <div className="flex justify-between gap-2">
                <span>{t('orders.subtotal')}</span>
                <span className="font-medium text-slate-700">{currency(cartSubtotal)}</span>
              </div>
              <div className="flex justify-between gap-2 text-amber-800">
                <span>{t('orders.discount_line')}</span>
                <span className="font-medium">−{currency(previewDisc)}</span>
              </div>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-slate-800">{t('orders.total')} {currency(grandTotal)}</p>
            <Button
              type="submit"
              disabled={
                submitBusy
                || (!isTakeaway && activeTables.length === 0)
                || (isTakeaway && payNow && !canPayNow)
              }
            >
              {submitBusy
                ? t('orders.placing')
                : isTakeaway
                  ? (payNow ? t('orders.place_takeaway_pay') : t('orders.place_order'))
                  : t('orders.place_order')}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

function TakeawayPayModal({ open, onClose, order, t }) {
  const qc = useQueryClient()
  const [paymentMethod, setPaymentMethod] = useState(DEFAULT_PAYMENT_METHOD)
  const [mixedCash, setMixedCash] = useState('')
  const [error, setError] = useState('')

  const { data: openShift } = useQuery({
    queryKey: ['cashier-shift'],
    queryFn: getCurrentShift,
    enabled: open,
  })

  useEffect(() => {
    if (open) {
      setPaymentMethod(DEFAULT_PAYMENT_METHOD)
      setMixedCash('')
      setError('')
    }
  }, [open])

  const total = order ? orderTotals(order).total : 0
  const mixedCashNum = mixedCash === '' ? 0 : Number(mixedCash)
  const mixedTransfer = Math.max(total - mixedCashNum, 0)
  const canConfirm =
    !!openShift
    && (paymentMethod !== 'mixed' || (mixedCashNum > 0 && mixedCashNum < total))

  const mut = useMutation({
    mutationFn: (body) => payTakeawayOrder(order.id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] })
      qc.invalidateQueries({ queryKey: ['cashier-shift'] })
      onClose()
    },
    onError: (e) => setError(apiErr(e, t)),
  })

  if (!order) return null

  return (
    <Modal open={open} onClose={onClose} title={t('orders.pay_takeaway_title')} maxWidth="max-w-md">
      <div className="space-y-4">
        <p className="text-sm text-slate-700">
          {t('orders.total')} <span className="font-bold">{currency(total)}</span>
        </p>
        {!openShift && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-800">
            {t('tables.no_open_shift')}{' '}
            <Link to="/cashier" className="font-semibold underline">{t('nav.cashier')}</Link>
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          {PAYMENT_METHODS.map((m) => (
            <label key={m} className="flex items-center gap-1.5 text-sm cursor-pointer">
              <input
                type="radio"
                name="takeawayPayLater"
                value={m}
                checked={paymentMethod === m}
                onChange={() => { setPaymentMethod(m); setMixedCash('') }}
                className="accent-brand-500"
              />
              {t(`tables.payment_${m}`)}
            </label>
          ))}
        </div>
        {paymentMethod === 'mixed' && (
          <div className="space-y-2">
            <label className="text-sm text-slate-600">{t('tables.mixed_cash_label')}</label>
            <MoneyInput value={mixedCash} onValueChange={setMixedCash} />
            {mixedCashNum > 0 && (
              <p className="text-sm text-slate-600">
                {t('tables.mixed_transfer_part', { amount: currency(mixedTransfer) })}
              </p>
            )}
          </div>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            disabled={!canConfirm || mut.isPending}
            onClick={() => {
              const body = { payment_method: paymentMethod }
              if (paymentMethod === 'mixed') body.cash_amount = mixedCashNum
              mut.mutate(body)
            }}
          >
            {mut.isPending ? t('tables.paying') : t('orders.pay_takeaway_btn')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

// ──────────────────────────────────────────────────────────────────────────────
function discountStateFromOrder(order) {
  if (!order?.discount_type) return { mode: 'none', val: '' }
  if (order.discount_value == null) return { mode: order.discount_type, val: '' }
  return {
    mode: order.discount_type,
    val: order.discount_type === 'fixed'
      ? Number(order.discount_value)
      : String(order.discount_value),
  }
}

/** Returns `{ body }` for PATCH /discount, or `{ error }` when the input is invalid. */
function buildDiscountBody(mode, val, t) {
  if (mode === 'none') return { body: { discount_type: null, discount_value: null } }
  if (val === '') {
    return { error: t(mode === 'percent' ? 'orders.err_discount_pct' : 'orders.err_discount_fixed') }
  }
  const n = Number(val)
  if (mode === 'percent') {
    if (Number.isNaN(n) || n < 0 || n > 100) return { error: t('orders.err_discount_pct') }
    return { body: { discount_type: 'percent', discount_value: n } }
  }
  if (Number.isNaN(n) || n < 0) return { error: t('orders.err_discount_fixed') }
  return { body: { discount_type: 'fixed', discount_value: n } }
}

function sameDiscount(body, order) {
  const curType = order?.discount_type ?? null
  const curVal = order?.discount_value != null ? Number(order.discount_value) : null
  return body.discount_type === curType
    && (body.discount_type == null || Number(body.discount_value) === curVal)
}

function DiscountFields({ mode, setMode, val, setVal, order, t }) {
  return (
    <div>
      <p className="text-sm font-medium text-slate-700 mb-2">{t('orders.edit_discount')}</p>
      <div className="flex gap-2 flex-wrap mb-2">
        {(['none', 'percent', 'fixed']).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              if (m === 'none') setVal('')
              else if (mode !== m) {
                const init = discountStateFromOrder(order)
                setVal(init.mode === m ? init.val : '')
              }
              setMode(m)
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              mode === m
                ? 'bg-brand-500 text-white border-brand-500'
                : 'bg-white text-slate-600 border-border hover:bg-slate-50'
            }`}
          >
            {t(`orders.discount_${m}`)}
          </button>
        ))}
      </div>
      {mode === 'fixed' && (
        <MoneyInput
          value={val}
          onValueChange={setVal}
          placeholder={t('orders.discount_value_ph_fixed')}
          className="h-10 rounded-lg border-border px-3"
        />
      )}
      {mode === 'percent' && (
        <input
          type="number"
          min={0}
          max={100}
          step={0.01}
          placeholder={t('orders.discount_value_ph_pct')}
          value={val}
          onChange={(e) => setVal(e.target.value)}
          className="w-full h-10 rounded-lg border border-border px-3 text-sm outline-none focus:border-brand-500"
        />
      )}
    </div>
  )
}

function PaymentFields({ payment, isLoading, paymentMethod, setPaymentMethod, mixedCash, setMixedCash, t }) {
  if (isLoading) return <div className="py-4 flex justify-center"><Spinner /></div>
  if (!payment) return <p className="text-sm text-muted">{t('orders.payment_not_found')}</p>
  const total = Number(payment.total_amount)
  const mixedCashNum = mixedCash === '' ? 0 : Number(mixedCash)
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <p className="text-sm font-semibold text-slate-700">{t('orders.edit_payment')}</p>
      <p className="text-sm text-slate-600">
        {t('orders.payment_modal_total', { amount: currency(total) })}
      </p>
      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
        {t('orders.payment_edit_warn')}
      </p>
      <div className="flex flex-wrap gap-3">
        {PAYMENT_METHODS.map((m) => (
          <label key={m} className="flex items-center gap-1.5 text-sm cursor-pointer">
            <input
              type="radio"
              name="editPaymentMethod"
              value={m}
              checked={paymentMethod === m}
              onChange={() => { setPaymentMethod(m); setMixedCash('') }}
              className="accent-brand-500"
            />
            {t(`tables.payment_${m}`)}
          </label>
        ))}
      </div>
      {paymentMethod === 'mixed' && (
        <div className="space-y-2">
          <label className="text-sm text-slate-600">{t('tables.mixed_cash_label')}</label>
          <MoneyInput value={mixedCash} onValueChange={setMixedCash} />
          {mixedCashNum > 0 && (
            <p className="text-sm text-slate-600">
              {t('tables.mixed_transfer_part', { amount: currency(Math.max(total - mixedCashNum, 0)) })}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/** Non-cancelled orders are editable; paid (completed) ones only by a superadmin. */
function canEditOrderFor(order, { canEdit, isSuperadmin }) {
  if (!canEdit || !order || order.status === 'cancelled') return false
  return order.status !== 'completed' || isSuperadmin
}

// ──────────────────────────────────────────────────────────────────────────────
const ITEM_EDITABLE_STATUSES = ['pending', 'in_progress']

function orderTitle(order, t) {
  return order.order_flow === 'takeaway'
    ? t('orders.flow_takeaway')
    : t('orders.table', { n: order.table_name ?? '' })
}

function EditOrderModal({ open, onClose, order, t }) {
  const qc = useQueryClient()
  const { user, refreshUser } = useAuth()
  const showTierToggle = canSellWholesale(user)
  const isSuperadmin = user?.role === 'superadmin'
  useEffect(() => {
    if (open) refreshUser?.()
  }, [open, refreshUser])
  const [error, setError] = useState('')
  const [submitBusy, setSubmitBusy] = useState(false)
  const [note, setNote] = useState('')
  const [discountMode, setDiscountMode] = useState('none')
  const [discountVal, setDiscountVal] = useState('')
  const [paymentMethod, setPaymentMethod] = useState(DEFAULT_PAYMENT_METHOD)
  const [mixedCash, setMixedCash] = useState('')
  const itemsEditable = ITEM_EDITABLE_STATUSES.includes(order?.status)
  const showPayment = order?.status === 'completed' && isSuperadmin

  const { data: payment, isLoading: paymentLoading } = useQuery({
    queryKey: ['order-payment', order?.id],
    queryFn: () => getOrderPayment(order.id),
    enabled: open && showPayment && !!order?.id,
  })

  useEffect(() => {
    if (!payment) return
    setPaymentMethod(payment.payment_method)
    setMixedCash(payment.payment_method === 'mixed' ? String(Number(payment.cash_amount)) : '')
  }, [payment?.id, payment?.payment_method, payment?.cash_amount])

  useEffect(() => {
    const d = discountStateFromOrder(order)
    setDiscountMode(d.mode)
    setDiscountVal(d.val)
  }, [order?.id, order?.discount_type, order?.discount_value])
  const currentTier = orderPriceTier(order)
  // Re-pricing follows the editor: a retail-only editor saves the order at retail.
  const [priceTier, setPriceTier] = useState('retail')
  useEffect(() => {
    setPriceTier(showTierToggle ? currentTier : 'retail')
  }, [order?.id, currentTier, showTierToggle])
  const tierWillChange = itemsEditable && priceTier !== currentTier

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'], queryFn: getCategories, enabled: itemsEditable,
  })
  const { data: items = [] } = useQuery({
    queryKey: ['items', 'available'], queryFn: () => getItems(true), enabled: itemsEditable,
  })

  // Pre-populate cart from existing order details; reset when order changes
  const [cart, setCart] = useState({})
  useEffect(() => {
    if (!order) {
      setCart({})
      return
    }
    const raw = orderDetailsToCart(order.details)
    setCart(clampCartToMaxStock(raw, items))
  }, [order?.id, items])

  useEffect(() => {
    setNote(order?.note ?? '')
    setError('')
  }, [order?.id, order?.note])

  const subtotal = itemsEditable
    ? Object.keys(cart).reduce((s, id) => {
        const item = items.find((i) => i.id === id)
        const qty = cartEntryQty(cart, id)
        return s + (item ? effectivePrice(item, priceTier) * qty : 0)
      }, 0)
    : orderTotals(order).subtotal
  const previewDisc = previewDiscountAmount(
    subtotal,
    discountMode === 'none' ? null : discountMode,
    discountVal,
  )
  const total = roundMoney(subtotal - previewDisc)

  /** Validated item lines for PATCH /items, or null after setting an error. */
  const buildDetails = async () => {
    const entries = Object.keys(cart).filter((id) => cartEntryQty(cart, id) > 0)
    if (entries.length === 0) { setError(t('orders.err_items')); return null }
    await qc.fetchQuery({ queryKey: ['items', 'available'], queryFn: () => getItems(true) })
    const fresh = qc.getQueryData(['items', 'available']) ?? items
    const nextCart = clampCartToMaxStock({ ...cart }, fresh)
    setCart(nextCart)
    const details = cartToDetails(nextCart)
    if (details.length === 0) { setError(t('orders.err_items')); return null }
    for (const d of details) {
      const row = fresh.find((i) => i.id === d.item_id)
      if (!row || row.ingredients_available === false) {
        setError(t('orders.sold_out_ingredients'))
        return null
      }
      const cap =
        row.max_orderable_qty != null && row.max_orderable_qty !== undefined
          ? Math.max(0, Number(row.max_orderable_qty))
          : null
      if (cap != null && d.qty > cap) {
        setError(t('orders.err_qty_exceeds_stock', { name: row.name, n: cap }))
        return null
      }
    }
    return details
  }

  const submit = async (e) => {
    e.preventDefault()
    setError('')

    const disc = buildDiscountBody(discountMode, discountVal, t)
    if (disc.error) { setError(disc.error); return }
    const discountChanged = !sameDiscount(disc.body, order)

    const mixedCashNum = mixedCash === '' ? 0 : Number(mixedCash)
    const paymentChanged = showPayment && !!payment && (
      paymentMethod !== payment.payment_method
      || (paymentMethod === 'mixed' && mixedCashNum !== Number(payment.cash_amount))
    )
    if (paymentChanged && paymentMethod === 'mixed'
      && !(mixedCashNum > 0 && mixedCashNum < Number(payment.total_amount))) {
      setError(t('tables.mixed_cash_invalid'))
      return
    }

    const nextNote = note.trim() || null
    const noteChanged = nextNote !== (order.note ?? null)

    setSubmitBusy(true)
    try {
      if (itemsEditable) {
        const details = await buildDetails()
        if (!details) return
        await updateOrder(order.id, { details, price_tier: priceTier, note: nextNote })
      } else if (noteChanged) {
        await updateOrder(order.id, { note: nextNote })
      }
      if (discountChanged) await patchOrderDiscount(order.id, disc.body)
      if (paymentChanged) {
        const body = { payment_method: paymentMethod }
        if (paymentMethod === 'mixed') body.cash_amount = mixedCashNum
        await updatePayment(payment.id, body)
        qc.invalidateQueries({ queryKey: ['cashier-shift'] })
        qc.invalidateQueries({ queryKey: ['cashier-shifts'] })
        qc.invalidateQueries({ queryKey: ['order-payment', order.id] })
      }
      qc.invalidateQueries({ queryKey: ['orders'] })
      qc.invalidateQueries({ queryKey: ['table-orders'] })
      qc.invalidateQueries({ queryKey: ['items', 'available'] })
      onClose()
    } catch (err) {
      setError(apiErr(err, t))
    } finally {
      setSubmitBusy(false)
    }
  }

  if (!order) return null

  return (
    <Modal open={open} onClose={onClose} title={`${t('orders.edit_order')} — ${orderTitle(order, t)}`} maxWidth="max-w-xl">
      <form onSubmit={submit} className="space-y-4">
        {itemsEditable && showTierToggle && (
          <PriceTierToggle value={priceTier} onChange={setPriceTier} t={t} />
        )}
        {tierWillChange && (
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            {t('orders.price_tier_change_warn', {
              from: t(`users.price_tier_${currentTier}`),
              to: t(`users.price_tier_${priceTier}`),
            })}
          </p>
        )}
        {itemsEditable ? (
          <ItemSelector categories={categories} items={items} cart={cart} setCart={setCart} t={t} priceTier={priceTier} />
        ) : (
          <div>
            <ul className="text-sm text-slate-600 space-y-1">
              {order.details.map((d) => (
                <li key={d.item_id} className="flex justify-between gap-2">
                  <span>{d.qty}× {d.name}</span>
                  <span className="text-muted">{currency(d.subtotal)}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted mt-2">{t('orders.items_locked_hint')}</p>
          </div>
        )}
        <Input
          label={t('orders.note_opt')}
          placeholder={t('orders.note_ph')}
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
        />
        <DiscountFields
          mode={discountMode}
          setMode={setDiscountMode}
          val={discountVal}
          setVal={setDiscountVal}
          order={order}
          t={t}
        />
        {showPayment && (
          <PaymentFields
            payment={payment}
            isLoading={paymentLoading}
            paymentMethod={paymentMethod}
            setPaymentMethod={setPaymentMethod}
            mixedCash={mixedCash}
            setMixedCash={setMixedCash}
            t={t}
          />
        )}
        {error && (
          <p className="text-sm text-red-600 whitespace-pre-line leading-relaxed">{error}</p>
        )}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
          <div className="text-sm">
            {previewDisc > 0 && (
              <p className="text-muted">
                {t('orders.subtotal')} {currency(subtotal)}
                <span className="text-amber-800"> · −{currency(previewDisc)}</span>
              </p>
            )}
            <p className="font-bold text-slate-800">{t('orders.total')} {currency(total)}</p>
          </div>
          <Button type="submit" disabled={submitBusy}>
            {submitBusy ? t('orders.saving_items') : t('orders.save_order')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// ──────────────────────────────────────────────────────────────────────────────
export default function Orders() {
  const { t } = useT()
  const { user } = useAuth()
  const canEdit  = user?.permissions?.includes('orders.edit')
  const canStart = user?.permissions?.includes('orders.start')
  const canPay   = user?.permissions?.includes('tables.pay')
  const isSuperadmin = user?.role === 'superadmin'
  const qc = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const modeParam = searchParams.get('mode')
  const mode = modeParam === 'dine_in' || modeParam === 'takeaway'
    ? modeParam
    : (user?.permissions?.includes('tables.view') || user?.permissions?.includes('orders.view')
      ? 'dine_in'
      : 'takeaway')

  const setMode = (next) => {
    const sp = new URLSearchParams(searchParams)
    sp.set('mode', next)
    setSearchParams(sp, { replace: true })
  }

  const [statusFilter, setStatusFilter] = useState('all') // 'open' | status key | 'all'
  const [tableFilterId, setTableFilterId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [newOrderOpen, setNewOrderOpen] = useState(false)
  const [prefillTableId, setPrefillTableId] = useState('')
  const [editOrder, setEditOrder] = useState(null)
  const [payTakeawayOrderState, setPayTakeawayOrderState] = useState(null)
  const [confirmDelOrder, setConfirmDelOrder] = useState(null)
  const [cancelCompletedOrder, setCancelCompletedOrder] = useState(null)
  const [cancelCompletedRestoreStock, setCancelCompletedRestoreStock] = useState(true)
  const [deductionWarnings, setDeductionWarnings] = useState([])
  const [mutErr, setMutErr] = useState('')

  const { data: allUsers = [] } = useQuery({ queryKey: ['all-users'], queryFn: getAllUsers })
  const usersMap = Object.fromEntries(allUsers.map((u) => [u.id, u.full_name]))

  const { data: tables = [] } = useQuery({
    queryKey: ['tables'],
    queryFn: getTables,
    enabled: mode === 'dine_in',
  })

  const { data: orderFormDefaults } = useQuery({
    queryKey: ['order-form-defaults'],
    queryFn: getOrderFormDefaults,
    staleTime: 60_000,
  })

  const statusesParam = useMemo(() => {
    if (statusFilter === 'open') return OPEN_STATUSES
    if (statusFilter === 'all') return undefined
    return [statusFilter]
  }, [statusFilter])

  const orderQueryParams = useMemo(() => {
    const params = {
      order_flow: mode,
      limit: 200,
    }
    if (statusesParam) params.status = statusesParam
    if (dateFrom) params.date_from = dateFrom
    if (dateTo) params.date_to = dateTo
    if (mode === 'dine_in' && tableFilterId) params.table_id = tableFilterId
    return params
  }, [mode, statusesParam, dateFrom, dateTo, tableFilterId])

  // Takeaway: always list. Dine-in: floor is primary; list when filtering by date/table/status≠all.
  const showOrderList =
    mode === 'takeaway'
    || !!dateFrom
    || !!dateTo
    || !!tableFilterId
    || statusFilter !== 'all'

  const { data, isLoading: listLoading } = useQuery({
    queryKey: ['orders', orderQueryParams],
    queryFn: () => getOrders(orderQueryParams),
    refetchInterval: 15_000,
    enabled: showOrderList || mode === 'takeaway',
  })

  const orders = data?.items ?? []

  const mutation = useMutation({
    mutationFn: ({ id, status }) => updateStatus(id, status),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['orders'] })
      qc.invalidateQueries({ queryKey: ['table-orders'] })
      qc.invalidateQueries({ queryKey: ['tables'] })
      if (data?.deduction_warnings?.length) setDeductionWarnings(data.deduction_warnings)
    },
    onError: (e) => setMutErr(apiErr(e, t)),
  })

  const cancelCompletedMut = useMutation({
    mutationFn: ({ id, restoreStock }) =>
      updateStatus(id, 'cancelled', { restore_stock: restoreStock }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['orders'] })
      if (data?.deduction_warnings?.length) setDeductionWarnings(data.deduction_warnings)
      setCancelCompletedOrder(null)
      setCancelCompletedRestoreStock(true)
    },
    onError: (e) => setMutErr(apiErr(e, t)),
  })

  const deleteMut = useMutation({
    mutationFn: (id) => deleteOrder(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['orders'] }); setConfirmDelOrder(null) },
    onError: (e) => setMutErr(apiErr(e, t)),
  })

  const serveMut = useMutation({
    mutationFn: ({ orderId, itemId, qty }) => serveOrderItem(orderId, itemId, qty),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['orders'] })
      if (data?.deduction_warnings?.length) setDeductionWarnings(data.deduction_warnings)
    },
  })

  const isMultiDay = dateFrom && dateTo && dateFrom !== dateTo
  const ordersByDay = isMultiDay
    ? orders.reduce((acc, o) => {
        const day = new Date(o.created_at).toLocaleDateString('en-CA')
        if (!acc[day]) acc[day] = []
        acc[day].push(o)
        return acc
      }, {})
    : null

  const openNewOrder = (tableId = '') => {
    setPrefillTableId(tableId)
    setNewOrderOpen(true)
  }

  const renderOrderCard = (order) => (
    <OrderCard
      key={order.id}
      order={order}
      t={t}
      canEdit={canEdit}
      canStart={canStart}
      canPay={canPay}
      isSuperadmin={isSuperadmin}
      usersMap={usersMap}
      onAction={(id, status) => mutation.mutate({ id, status })}
      onEditOrder={(o) => setEditOrder(o)}
      onPayTakeaway={(o) => setPayTakeawayOrderState(o)}
      onDelete={(id) => setConfirmDelOrder(id)}
      onCancelCompleted={(o) => { setMutErr(''); setCancelCompletedRestoreStock(true); setCancelCompletedOrder(o) }}
      onServeItem={(orderId, itemId, qty) => serveMut.mutate({ orderId, itemId, qty })}
      servingItem={serveMut.isPending ? serveMut.variables : null}
    />
  )

  return (
    <Layout title={t('nav.orders')}>
      <div className="flex gap-1 bg-card rounded-lg border border-border p-1 mb-4 w-fit">
        <button
          type="button"
          onClick={() => setMode('dine_in')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            mode === 'dine_in' ? 'bg-brand-500 text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Armchair size={15} /> {t('orders.mode_dine_in')}
        </button>
        <button
          type="button"
          onClick={() => setMode('takeaway')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            mode === 'takeaway' ? 'bg-brand-500 text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <ShoppingBag size={15} /> {t('orders.mode_takeaway')}
        </button>
      </div>

      <div className="flex flex-wrap gap-3 mb-5">
        {/* Filters: takeaway = status + dates; dine-in = status + table + dates (all). Always visible on mobile. */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-lg border border-border px-3 text-sm outline-none focus:border-brand-500 w-full sm:w-auto"
        >
          <option value="all">{t('orders.filter_status_all')}</option>
          <option value="open">{t('orders.filter_status_open')}</option>
          {ALL_STATUSES.map((s) => (
            <option key={s} value={s}>{t(`orders.${s}`)}</option>
          ))}
        </select>

        {mode === 'dine_in' && (
          <select
            value={tableFilterId}
            onChange={(e) => setTableFilterId(e.target.value)}
            className="h-10 rounded-lg border border-border px-3 text-sm outline-none focus:border-brand-500 w-full sm:w-auto"
          >
            <option value="">{t('orders.filter_table_all')}</option>
            {tables.map((tb) => (
              <option key={tb.id} value={tb.id}>{tb.name}</option>
            ))}
          </select>
        )}

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <label className="text-sm text-slate-600">{t('common.from')}</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-10 rounded-lg border border-border px-3 text-sm outline-none focus:border-brand-500 min-w-0 flex-1 sm:flex-none"
          />
          <label className="text-sm text-slate-600">{t('common.to')}</label>
          <input
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-10 rounded-lg border border-border px-3 text-sm outline-none focus:border-brand-500 min-w-0 flex-1 sm:flex-none"
          />
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => { setDateFrom(''); setDateTo('') }}
              className="text-sm text-brand-500 hover:underline"
            >
              {t('orders.clear_dates')}
            </button>
          )}
        </div>

        {canEdit && mode === 'takeaway' && (
          <Button onClick={() => openNewOrder('')} className="ml-auto">
            <Plus size={16} /> {t('orders.new_order')}
          </Button>
        )}
        {showOrderList && (
          <Button
            variant="secondary"
            size="sm"
            className={mode === 'dine_in' || !canEdit ? 'ml-auto' : ''}
            onClick={() => {
              const cols = [
                { key: 'order_flow', label: t('orders.csv_flow') },
                { key: 'table_name', label: t('orders.table', { n: '' }).trim() },
                { key: 'status', label: 'Status' },
                { key: 'created_at', label: t('inv.col_when'), render: (r) => new Date(r.created_at).toLocaleString() },
                { key: 'total', label: t('orders.total'), render: (r) => orderTotals(r).total },
              ]
              exportCsv(`orders-${dateFrom || todayStr()}.csv`, orders, cols)
            }}
            disabled={orders.length === 0}
          >
            <Download size={14} /> {t('common.export')}
          </Button>
        )}
      </div>

      {mutErr && (
        <div className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-2 text-sm text-red-600 flex justify-between">
          <span>{mutErr}</span>
          <button type="button" onClick={() => setMutErr('')} className="ml-4 font-bold">×</button>
        </div>
      )}

      {deductionWarnings.length > 0 && (
        <div className="mb-4 rounded-lg bg-amber-50 border border-amber-200 px-4 py-2 text-sm text-amber-700 flex justify-between">
          <div>
            {deductionWarnings.map((w, i) => (
              <p key={i}>{t('orders.deduction_warn', { msg: w })}</p>
            ))}
          </div>
          <button type="button" onClick={() => setDeductionWarnings([])} className="ml-4 font-bold">×</button>
        </div>
      )}

      {mode === 'dine_in' && !dateFrom && !dateTo && (
        <div className="mb-6">
          <DineInFloor
            t={t}
            tableFilterId={tableFilterId}
            onCreateOrder={(tableId) => openNewOrder(tableId)}
            onEditOrder={(order) => {
              setEditOrder(order)
            }}
          />
        </div>
      )}

      {showOrderList && (
        <>
          {listLoading && <Spinner />}
          {!listLoading && orders.length === 0 && (
            <div className="text-center py-12 text-muted text-sm">
              {t('orders.no_orders_generic')}
            </div>
          )}
          {isMultiDay ? (
            <div className="space-y-6">
              {Object.keys(ordersByDay).sort((a, b) => b.localeCompare(a)).map((day) => (
                <div key={day}>
                  <p className="text-xs font-semibold text-muted uppercase tracking-wide mb-3">{fmtDayHeader(day)}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {ordersByDay[day].map(renderOrderCard)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {orders.map(renderOrderCard)}
            </div>
          )}
        </>
      )}

      <NewOrderModal
        open={newOrderOpen}
        onClose={() => { setNewOrderOpen(false); setPrefillTableId('') }}
        t={t}
        defaultOrderFlow={orderFormDefaults?.default_order_flow}
        forceFlow={mode}
        prefillTableId={prefillTableId}
      />
      <TakeawayPayModal
        open={!!payTakeawayOrderState}
        onClose={() => setPayTakeawayOrderState(null)}
        order={payTakeawayOrderState}
        t={t}
      />
      <EditOrderModal open={!!editOrder} onClose={() => setEditOrder(null)} order={editOrder} t={t} />

      <Modal open={!!confirmDelOrder} onClose={() => setConfirmDelOrder(null)} title="">
        <p className="text-sm text-slate-700 mb-6">{t('orders.delete_confirm')}</p>
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setConfirmDelOrder(null)} disabled={deleteMut.isPending}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" onClick={() => deleteMut.mutate(confirmDelOrder)} disabled={deleteMut.isPending}>
            <Trash2 size={14} />
            {deleteMut.isPending ? t('common.saving') : t('common.delete')}
          </Button>
        </div>
      </Modal>

      <Modal
        open={!!cancelCompletedOrder}
        onClose={() => { setCancelCompletedOrder(null); setCancelCompletedRestoreStock(true) }}
        title={t('orders.cancel_completed_title')}
      >
        {cancelCompletedOrder && (
          <div className="space-y-4">
            <p className="text-sm text-slate-700 leading-relaxed">
              {t('orders.cancel_completed_warn', {
                table:
                  cancelCompletedOrder.order_flow === 'takeaway'
                    ? t('orders.flow_takeaway')
                    : (cancelCompletedOrder.table_name ?? '—'),
                total: currency(orderTotals(cancelCompletedOrder).total),
              })}
            </p>
            <label className="flex items-start gap-2 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={cancelCompletedRestoreStock}
                onChange={(e) => setCancelCompletedRestoreStock(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-500 focus:ring-brand-500"
              />
              <span>
                <span className="font-medium">{t('orders.restore_stock_label')}</span>
                <span className="block text-xs text-muted mt-0.5">{t('orders.restore_stock_hint')}</span>
              </span>
            </label>
            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="ghost"
                onClick={() => { setCancelCompletedOrder(null); setCancelCompletedRestoreStock(true) }}
                disabled={cancelCompletedMut.isPending}
              >
                {t('common.cancel')}
              </Button>
              <Button
                variant="danger"
                onClick={() => cancelCompletedMut.mutate({
                  id: cancelCompletedOrder.id,
                  restoreStock: cancelCompletedRestoreStock,
                })}
                disabled={cancelCompletedMut.isPending}
              >
                <Ban size={14} />
                {cancelCompletedMut.isPending ? t('common.saving') : t('orders.cancel_completed_btn')}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </Layout>
  )
}
