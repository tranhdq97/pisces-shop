import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { markPayrollPaid } from '../../api/payroll'
import FormModal from '../../components/FormModal'
import Input from '../../components/Input'
import { useT } from '../../i18n'
import { shopToday } from '../../lib/dates'
import { currency } from '../../lib/money'
import { noToast } from '../../lib/noToast'
import { invalidatePayroll } from './payroll'

/** Marking a payslip as paid cannot be undone, so it always asks for the date first. */
export default function PaidDateModal({ period, userId, name, amount, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [date, setDate] = useState(shopToday)
  const payMut = useMutation({
    mutationFn: () => markPayrollPaid(period.year, period.month, userId, date),
    onSuccess: () => { invalidatePayroll(qc); onClose() },
    onError: noToast,
  })
  return (
    <FormModal title={t('payroll.paid_date_title')} onClose={onClose} onSubmit={payMut.mutate} mutation={payMut} submitLabel={t('payroll.mark_paid')}>
      <p className="text-sm text-slate-700">{t('payroll.mark_paid_confirm', { name, amount: currency(amount) })}</p>
      <Input label={t('payroll.paid_date_label')} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
    </FormModal>
  )
}
