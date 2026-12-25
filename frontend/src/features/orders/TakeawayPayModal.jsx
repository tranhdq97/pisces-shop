import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiErr } from '../../api/apiErr'
import { payTakeawayOrder } from '../../api/orders'
import Button from '../../components/Button'
import Modal from '../../components/Modal'
import Notice from '../../components/Notice'
import { useT } from '../../i18n'
import { invalidateSales } from '../../lib/invalidate'
import { toast } from '../../lib/toast'
import { DEFAULT_PAYMENT, paymentBody, paymentValid } from './checkout'
import PaymentFields, { ShiftClosedNotice } from './PaymentFields'
import TotalLine from './TotalLine'
import { useOpenShift } from './useMenu'

export default function TakeawayPayModal({ order, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [payment, setPayment] = useState(DEFAULT_PAYMENT)
  const [error, setError] = useState('')
  const { shiftOpen, isLoading } = useOpenShift()
  const total = Number(order.total)

  const payMut = useMutation({
    mutationFn: () => payTakeawayOrder(order.id, paymentBody(payment)),
    onSuccess: () => {
      invalidateSales(qc)
      toast.success(t('orders.paid_toast'))
      onClose()
    },
    onError: (e) => setError(apiErr(e, t)),
  })

  return (
    <Modal open onClose={onClose} title={t('orders.pay_takeaway_title')} maxWidth="max-w-md">
      <div className="space-y-4">
        <TotalLine subtotal={Number(order.subtotal)} discount={Number(order.discount_amount)} total={total} />
        {!isLoading && !shiftOpen && <ShiftClosedNotice />}
        <PaymentFields value={payment} onChange={setPayment} total={total} />
        <Notice tone="error">{error}</Notice>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            disabled={!shiftOpen || !paymentValid(payment, total) || payMut.isPending}
            onClick={() => payMut.mutate()}
          >
            {t(payMut.isPending ? 'tables.paying' : 'orders.pay_takeaway_btn')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
