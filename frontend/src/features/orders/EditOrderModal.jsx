import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiErr } from '../../api/apiErr'
import { updatePayment } from '../../api/cashier'
import { getOrderPayment, patchOrderDiscount, updateOrder } from '../../api/orders'
import Button from '../../components/Button'
import Input from '../../components/Input'
import Modal from '../../components/Modal'
import Notice from '../../components/Notice'
import Spinner from '../../components/Spinner'
import { useAuth } from '../../hooks/useAuth'
import { useT } from '../../i18n'
import { invalidateSales } from '../../lib/invalidate'
import { currency, discountAmount, roundMoney } from '../../lib/money'
import { toast } from '../../lib/toast'
import { cartDetails, cartFromDetails, cartQty, cartSubtotal, offMenuItems } from './cart'
import { discountBody, discountError, discountOf, paymentBody, paymentValid, sameDiscount } from './checkout'
import DiscountFields from './DiscountFields'
import ItemSelector from './ItemSelector'
import PaymentFields from './PaymentFields'
import PriceTierToggle from './PriceTierToggle'
import { canSellWholesale, itemsEditable, orderPriceTier, orderTitle } from './pricing'
import TotalLine from './TotalLine'
import { useMenu } from './useMenu'

const paymentOf = (p) => ({
  method: p.payment_method,
  cash: p.payment_method === 'mixed' ? Number(p.cash_amount) : '',
})

/** Mount with `key={order.id}` only while open: the form starts from `order` and later polls do not reset it. */
export default function EditOrderModal({ order, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const { user, isSuperadmin, refreshUser } = useAuth()
  useEffect(() => { refreshUser() }, [refreshUser])

  const editItems = itemsEditable(order)
  const isPaid = order.status === 'completed' && isSuperadmin
  const savedTier = orderPriceTier(order)
  const savedDiscount = discountOf(order)

  const [cart, setCart] = useState(() => cartFromDetails(order.details))
  const [held] = useState(() => Object.fromEntries(Object.entries(cart).map(([id, line]) => [id, line.qty])))
  const [pickedTier, setPickedTier] = useState(null)
  const [note, setNote] = useState(order.note ?? '')
  const [discount, setDiscount] = useState(savedDiscount)
  const [editedPayment, setEditedPayment] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const wholesaleAllowed = canSellWholesale(user)
  // A retail-only editor saves the order at retail; the warning below says so.
  const priceTier = wholesaleAllowed ? (pickedTier ?? savedTier) : 'retail'

  const { categories, items: menu, isLoading: menuLoading } = useMenu({ enabled: editItems })
  const items = editItems && !menuLoading ? [...menu, ...offMenuItems(order.details, menu)] : menu
  const removed = items.filter((i) => i.off_menu && cartQty(cart, i.id) > 0).map((i) => i.name)

  const { data: savedPayment, isLoading: paymentLoading } = useQuery({
    queryKey: ['order-payment', order.id],
    queryFn: () => getOrderPayment(order.id),
    enabled: isPaid,
    meta: { silent: true }, // old orders have no payment; said below
  })
  const payment = editedPayment ?? (savedPayment && paymentOf(savedPayment))

  const subtotal = editItems ? cartSubtotal(cart, items, priceTier) : Number(order.subtotal)
  const off = discountAmount(subtotal, discount.type, discount.value)

  const itemsChanged = editItems && (
    priceTier !== savedTier
    || JSON.stringify(cartDetails(cart)) !== JSON.stringify(cartDetails(cartFromDetails(order.details)))
  )
  const discountChanged = !sameDiscount(discount, savedDiscount)
  const nextNote = note.trim() || null
  const noteChanged = nextNote !== (order.note ?? null)
  const paymentTotal = Number(savedPayment?.total_amount ?? 0)

  const submit = async (e) => {
    e.preventDefault()
    const problem = (editItems && Object.keys(cart).length === 0 && 'orders.err_items')
      || discountError(discount)
      || (editedPayment && !paymentValid(editedPayment, paymentTotal) && 'tables.mixed_cash_invalid')
    if (problem) { setError(t(problem)); return }
    setError('')
    setSaving(true)
    try {
      if (itemsChanged) {
        await updateOrder(order.id, { details: cartDetails(cart), price_tier: priceTier, note: nextNote })
      } else if (noteChanged) {
        await updateOrder(order.id, { note: nextNote })
      }
      // The payment split is checked against the total on screen, so fix it before the discount moves it.
      if (editedPayment) await updatePayment(savedPayment.id, paymentBody(editedPayment))
      if (discountChanged) await patchOrderDiscount(order.id, discountBody(discount))
      toast.success(t('common.saved'))
      onClose()
    } catch (err) {
      setError(apiErr(err, t))
    } finally {
      // Also after a failure: an earlier step may already be saved.
      invalidateSales(qc)
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={`${t('orders.edit_order')} — ${orderTitle(order, t)}`} maxWidth="max-w-2xl">
      <form onSubmit={submit} className="space-y-5">
        {editItems && wholesaleAllowed && <PriceTierToggle value={priceTier} onChange={setPickedTier} />}
        {editItems && priceTier !== savedTier && (
          <Notice tone="warning">
            {t('orders.price_tier_change_warn', {
              from: t(`users.price_tier_${savedTier}`), to: t(`users.price_tier_${priceTier}`),
            })}
          </Notice>
        )}

        {editItems ? (
          menuLoading ? <Spinner /> : (
            <>
              {removed.length > 0 && (
                <Notice tone="warning">{t('orders.off_menu_warn', { names: removed.join(', ') })}</Notice>
              )}
              <ItemSelector
                categories={categories} items={items} cart={cart} setCart={setCart}
                priceTier={priceTier} held={held} startOnSelected
              />
            </>
          )
        ) : (
          <div>
            <ul className="space-y-1 text-sm text-slate-600">
              {order.details.map((d, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span>{d.qty}× {d.name}</span>
                  <span className="text-muted">{currency(d.subtotal)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">{t('orders.items_locked_hint')}</p>
          </div>
        )}

        <Input
          label={t('orders.note_opt')} placeholder={t('orders.note_ph')} maxLength={500}
          value={note} onChange={(e) => setNote(e.target.value)}
        />
        <DiscountFields value={discount} onChange={setDiscount} />

        {isPaid && (paymentLoading ? <Spinner /> : !savedPayment ? (
          <Notice>{t('orders.payment_not_found')}</Notice>
        ) : (
          <div className="space-y-3 rounded-xl border border-border p-4">
            <p className="text-sm font-semibold text-slate-700">{t('orders.edit_payment')}</p>
            <p className="text-sm text-slate-600">{t('orders.payment_modal_total', { amount: currency(paymentTotal) })}</p>
            <Notice tone="warning">{t('orders.payment_edit_warn')}</Notice>
            <PaymentFields value={payment} onChange={setEditedPayment} total={paymentTotal} />
          </div>
        ))}

        <Notice tone="error">{error}</Notice>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <TotalLine subtotal={subtotal} discount={off} total={roundMoney(subtotal - off)} />
          <Button type="submit" size="lg" disabled={saving || (editItems && menuLoading)}>
            {t(saving ? 'orders.saving_items' : 'orders.save_order')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
