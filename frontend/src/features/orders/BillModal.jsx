import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, Printer } from 'lucide-react'
import { apiErr } from '../../api/apiErr'
import { payTable } from '../../api/tables'
import Button from '../../components/Button'
import Input from '../../components/Input'
import Modal from '../../components/Modal'
import Notice from '../../components/Notice'
import Spinner from '../../components/Spinner'
import { useT } from '../../i18n'
import { invalidateSales } from '../../lib/invalidate'
import { currency, discountAmount, roundMoney } from '../../lib/money'
import { toast } from '../../lib/toast'
import { DEFAULT_PAYMENT, NO_DISCOUNT, discountBody, discountError, paymentBody, paymentValid } from './checkout'
import DiscountFields from './DiscountFields'
import OrderSummary from './OrderSummary'
import PaymentFields, { ShiftClosedNotice } from './PaymentFields'
import { sumTotals } from './pricing'
import { printBill } from './printBill'
import TotalLine from './TotalLine'
import { useTableOrders } from './useTableOrders'

export default function BillModal({ table, shiftOpen, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const { orders, isLoading } = useTableOrders(table.id)
  const [discount, setDiscount] = useState(NO_DISCOUNT)
  const [payment, setPayment] = useState(DEFAULT_PAYMENT)
  const [people, setPeople] = useState('')
  const [error, setError] = useState('')

  const subtotal = sumTotals(orders)
  const off = discountAmount(subtotal, discount.type, discount.value)
  const total = roundMoney(subtotal - off)
  const split = Number.parseInt(people, 10)

  const payMut = useMutation({
    mutationFn: () => payTable(table.id, {
      ...paymentBody(payment),
      ...discountBody(discount),
      // The server refuses if someone added a dish since this total was shown.
      expected_total: total,
    }),
    onSuccess: () => {
      invalidateSales(qc)
      toast.success(t('orders.paid_toast'))
      onClose()
    },
    onError: (e) => {
      setError(apiErr(e, t))
      qc.invalidateQueries({ queryKey: ['table-orders', table.id] })
    },
  })

  const pay = () => {
    const problem = discountError(discount) || (!paymentValid(payment, total) && 'tables.mixed_cash_invalid')
    setError(problem ? t(problem) : '')
    if (!problem) payMut.mutate()
  }

  return (
    <Modal open onClose={onClose} title={t(shiftOpen ? 'tables.bill_title' : 'tables.bill_preview_title', { name: table.name })}>
      {isLoading ? <Spinner /> : orders.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">{t('tables.bill_no_orders')}</p>
      ) : (
        <div className="space-y-5">
          {orders.map((order, i) => <OrderSummary key={order.id} order={order} index={i} />)}

          <DiscountFields value={discount} onChange={setDiscount} />
          {shiftOpen
            ? <PaymentFields value={payment} onChange={setPayment} total={total} />
            : <ShiftClosedNotice />}

          <div className="space-y-1">
            <Input
              label={t('tables.split_count_label')} type="number" inputMode="numeric" min={2} step={1}
              value={people} onChange={(e) => setPeople(e.target.value)}
            />
            {split >= 2 && (
              <p className="text-sm font-medium text-slate-700">
                {t('tables.split_per_person', { amount: currency(Math.ceil(total / split)) })}
              </p>
            )}
          </div>

          <Notice tone="error">{error}</Notice>
          <div className="space-y-3 border-t border-border pt-3">
            <TotalLine subtotal={subtotal} discount={off} total={total} />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary" className="flex-1 justify-center"
                onClick={() => printBill({ tableName: table.name, orders, total, t })}
              >
                <Printer size={16} /> {t('tables.bill_print')}
              </Button>
              {shiftOpen && (
                <Button className="flex-1 justify-center whitespace-nowrap" onClick={pay} disabled={payMut.isPending}>
                  <CheckCircle size={16} /> {t(payMut.isPending ? 'tables.paying' : 'tables.bill_confirm_pay')}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
