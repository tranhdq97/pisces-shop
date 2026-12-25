import { useState } from 'react'
import Button from '../../components/Button'
import Modal from '../../components/Modal'
import Stepper from '../../components/Stepper'
import { useT } from '../../i18n'

/** How many portions of one dish are being brought to the table. */
export default function ServeModal({ name, remaining, onServe, onClose }) {
  const { t } = useT()
  const [qty, setQty] = useState(remaining)
  return (
    <Modal open onClose={onClose} title={t('orders.serve_modal_title', { name })} maxWidth="max-w-xs" alwaysCenter>
      <div className="space-y-5">
        <div className="flex flex-col items-center gap-2">
          <p className="text-sm font-medium text-slate-700">{t('orders.serve_qty_label')}</p>
          <Stepper name={name} value={qty} onStep={(s) => setQty(qty + s)} canDecrease={qty > 1} canIncrease={qty < remaining} />
          <p className="text-xs text-muted">{t('orders.serve_remaining', { n: remaining })}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="success" className="flex-1 justify-center" onClick={() => { onServe(qty); onClose() }}>
            {t(qty === remaining ? 'orders.serve_all_btn' : 'orders.serve_partial_btn', { n: qty })}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
