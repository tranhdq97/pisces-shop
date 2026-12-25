import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiErr } from '../../api/apiErr'
import { createOrder } from '../../api/orders'
import { getTables } from '../../api/tables'
import Button from '../../components/Button'
import Input, { Select } from '../../components/Input'
import Modal from '../../components/Modal'
import Notice from '../../components/Notice'
import Segmented from '../../components/Segmented'
import { useAuth } from '../../hooks/useAuth'
import { useT } from '../../i18n'
import { invalidateSales } from '../../lib/invalidate'
import { discountAmount, roundMoney } from '../../lib/money'
import { toast } from '../../lib/toast'
import { cartDetails, cartSubtotal } from './cart'
import { DEFAULT_PAYMENT, NO_DISCOUNT, discountBody, discountError, paymentBody, paymentValid } from './checkout'
import DiscountFields from './DiscountFields'
import ItemSelector from './ItemSelector'
import PaymentFields, { ShiftClosedNotice } from './PaymentFields'
import PriceTierToggle from './PriceTierToggle'
import { canSellWholesale, defaultPriceTier } from './pricing'
import TotalLine from './TotalLine'
import { useMenu, useOpenShift } from './useMenu'

/** Mount only while open, so every order starts from a blank form. */
export default function NewOrderModal({ flow, initialTableId = '', onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const { user, can, refreshUser } = useAuth()
  const isTakeaway = flow === 'takeaway'

  const [tableId, setTableId] = useState(initialTableId)
  const [pickedTier, setPickedTier] = useState(null)
  const [cart, setCart] = useState({})
  const [note, setNote] = useState('')
  const [discount, setDiscount] = useState(NO_DISCOUNT)
  const [payNow, setPayNow] = useState(false)
  const [payment, setPayment] = useState(DEFAULT_PAYMENT)
  const [error, setError] = useState('')

  // An admin may have just changed this seller's price tier.
  useEffect(() => { refreshUser() }, [refreshUser])
  const wholesaleAllowed = canSellWholesale(user)
  const priceTier = wholesaleAllowed ? (pickedTier ?? defaultPriceTier(user)) : 'retail'

  const { categories, items } = useMenu()
  const { data: tables = [], isSuccess: tablesLoaded } = useQuery({
    queryKey: ['tables'], queryFn: getTables, enabled: !isTakeaway,
  })
  const activeTables = tables.filter((tb) => tb.is_active)
  const noTables = !isTakeaway && tablesLoaded && activeTables.length === 0
  const { shiftOpen, isLoading: shiftLoading } = useOpenShift({ enabled: isTakeaway && payNow })

  const subtotal = cartSubtotal(cart, items, priceTier)
  const off = discountAmount(subtotal, discount.type, discount.value)
  const total = roundMoney(subtotal - off)

  const createMut = useMutation({
    mutationFn: createOrder,
    onSuccess: () => {
      invalidateSales(qc)
      toast.success(t(payNow ? 'orders.paid_toast' : 'orders.created_toast'))
      onClose()
    },
    onError: (e) => {
      setError(apiErr(e, t))
      qc.invalidateQueries({ queryKey: ['items', 'available'] })
    },
  })

  const submit = (e) => {
    e.preventDefault()
    const problem = (!isTakeaway && !tableId && 'orders.err_table')
      || (Object.keys(cart).length === 0 && 'orders.err_items')
      || discountError(discount)
      || (payNow && !paymentValid(payment, total) && 'tables.mixed_cash_invalid')
    if (problem) { setError(t(problem)); return }
    setError('')
    createMut.mutate({
      order_flow: flow,
      table_id: isTakeaway ? undefined : tableId,
      note: note.trim() || undefined,
      details: cartDetails(cart),
      price_tier: priceTier,
      ...discountBody(discount),
      ...(payNow && paymentBody(payment)),
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`${t('orders.new_order')} — ${t(isTakeaway ? 'orders.flow_takeaway' : 'orders.flow_dine_in')}`}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={submit} className="space-y-5">
        {!isTakeaway && (noTables ? (
          <Notice tone="warning">{t('orders.no_tables_msg')}</Notice>
        ) : (
          <Select label={t('orders.table_number')} value={tableId} onChange={(e) => setTableId(e.target.value)} required>
            <option value="">{t('orders.select_table_ph')}</option>
            {activeTables.map((tb) => <option key={tb.id} value={tb.id}>{tb.name}</option>)}
          </Select>
        ))}

        {wholesaleAllowed && <PriceTierToggle value={priceTier} onChange={setPickedTier} />}
        <ItemSelector categories={categories} items={items} cart={cart} setCart={setCart} priceTier={priceTier} />
        <DiscountFields value={discount} onChange={setDiscount} />
        <Input
          label={t('orders.note_opt')} placeholder={t('orders.note_ph')} maxLength={500}
          value={note} onChange={(e) => setNote(e.target.value)}
        />

        {isTakeaway && can('tables.pay') && (
          <div className="space-y-3 rounded-xl border border-border p-4">
            <Segmented
              value={payNow}
              onChange={setPayNow}
              options={[
                { value: false, label: t('orders.takeaway_hold') },
                { value: true, label: t('orders.takeaway_pay_now') },
              ]}
            />
            <p className="text-xs text-muted">{t(payNow ? 'orders.takeaway_pay_now_hint' : 'orders.takeaway_hold_hint')}</p>
            {payNow && !shiftLoading && !shiftOpen && <ShiftClosedNotice />}
            {payNow && <PaymentFields value={payment} onChange={setPayment} total={total} />}
          </div>
        )}

        <Notice tone="error">{error}</Notice>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <TotalLine subtotal={subtotal} discount={off} total={total} />
          <Button type="submit" size="lg" disabled={createMut.isPending || noTables || (payNow && !shiftOpen)}>
            {createMut.isPending ? t('orders.placing') : t(payNow ? 'orders.place_takeaway_pay' : 'orders.place_order')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
