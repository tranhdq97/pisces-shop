import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Ban } from 'lucide-react'
import { apiErr } from '../../api/apiErr'
import { updateStatus } from '../../api/orders'
import Button from '../../components/Button'
import Modal from '../../components/Modal'
import Notice from '../../components/Notice'
import { useT } from '../../i18n'
import { invalidateSales } from '../../lib/invalidate'
import { currency } from '../../lib/money'
import { toast } from '../../lib/toast'
import { orderTitle } from './pricing'

/** Cancelling a paid order hands the money back in the open shift. */
export default function CancelPaidModal({ order, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [restoreStock, setRestoreStock] = useState(true)
  const [error, setError] = useState('')
  const amount = currency(order.paid_amount ?? order.total)

  const cancelMut = useMutation({
    mutationFn: () => updateStatus(order.id, 'cancelled', { restore_stock: restoreStock }),
    onSuccess: () => {
      invalidateSales(qc)
      toast.success(t('orders.refunded_toast', { amount }))
      onClose()
    },
    onError: (e) => setError(apiErr(e, t)),
  })

  return (
    <Modal open onClose={onClose} title={t('orders.cancel_completed_title')} maxWidth="max-w-md">
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-slate-700">
          {t('orders.cancel_completed_warn', { order: orderTitle(order, t), total: amount })}
        </p>
        <label className="flex cursor-pointer items-start gap-3 py-1 text-sm text-slate-700">
          <input
            type="checkbox" checked={restoreStock} onChange={(e) => setRestoreStock(e.target.checked)}
            className="mt-0.5 h-5 w-5 flex-shrink-0 accent-brand-600"
          />
          <span>
            <span className="font-medium">{t('orders.restore_stock_label')}</span>
            <span className="mt-0.5 block text-xs text-muted">{t('orders.restore_stock_hint')}</span>
          </span>
        </label>
        <Notice tone="error">{error}</Notice>
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="danger" onClick={() => cancelMut.mutate()} disabled={cancelMut.isPending}>
            <Ban size={16} /> {t(cancelMut.isPending ? 'common.saving' : 'orders.cancel_completed_btn')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
