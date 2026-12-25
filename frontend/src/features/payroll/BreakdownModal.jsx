import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCheck, CreditCard, Plus, Trash2 } from 'lucide-react'
import { confirmFromBreakdown, createAdjustment, deleteAdjustment } from '../../api/payroll'
import Badge from '../../components/Badge'
import Button from '../../components/Button'
import FormModal from '../../components/FormModal'
import IconButton from '../../components/IconButton'
import Input from '../../components/Input'
import Modal from '../../components/Modal'
import MoneyInput from '../../components/MoneyInput'
import Segmented from '../../components/Segmented'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import { currency } from '../../lib/money'
import { noToast } from '../../lib/noToast'
import { StatusBadge } from './badges'
import PaidDateModal from './PaidDateModal'
import { formatHours, invalidatePayroll, roleLabel } from './payroll'

function AdjustmentModal({ period, userId, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [type, setType] = useState('bonus')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const saveMut = useMutation({
    mutationFn: () => createAdjustment(period.year, period.month, {
      user_id: userId, adj_type: type, amount: Number(amount), reason: reason.trim() || null,
    }),
    onSuccess: () => { invalidatePayroll(qc); onClose() },
    onError: noToast,
  })
  return (
    <FormModal title={t('payroll.add_adj_modal')} onClose={onClose} onSubmit={saveMut.mutate} mutation={saveMut} disabled={!(Number(amount) > 0)}>
      <Segmented
        label={t('payroll.adj_type_label')} value={type} onChange={setType}
        options={['bonus', 'deduction'].map((value) => ({ value, label: t(`payroll.adj_${value}`) }))}
      />
      <MoneyInput label={t('payroll.adj_amount_label')} value={amount} onValueChange={setAmount} required autoFocus />
      <Input label={t('payroll.adj_reason_label')} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
    </FormModal>
  )
}

function Line({ label, detail, amount, className = '', children }) {
  return (
    <div className={`flex min-h-11 items-center justify-between gap-3 px-4 py-2 ${className}`}>
      <div className="min-w-0 break-words">
        {label}
        {detail && <p className="text-xs tabular-nums text-muted">{detail}</p>}
      </div>
      <div className="flex flex-shrink-0 items-center gap-1">
        <span className="tabular-nums">{amount}</span>
        {children}
      </div>
    </div>
  )
}

/** One person's salary for the month: how it adds up, bonuses and deductions, confirm and pay. */
export default function BreakdownModal({ breakdown: b, period, canEdit, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const [dialog, setDialog] = useState(null) // 'adjust' | 'pay'
  const isDraft = b.payroll_status === 'draft'
  const settings = b.month_payroll_settings

  const onSuccess = () => invalidatePayroll(qc)
  const deleteMut = useMutation({ mutationFn: deleteAdjustment, onSuccess })
  const confirmMut = useMutation({ mutationFn: () => confirmFromBreakdown(period.year, period.month, b.user_id), onSuccess })
  const removeAdjustment = async (a) => {
    if (await confirm({ message: t('payroll.delete_adj_confirm'), danger: true })) deleteMut.mutate(a.id)
  }
  const confirmSalary = async () => {
    if (await confirm({ message: t('payroll.confirm_salary_ask', { name: b.user_name, amount: currency(b.net) }) })) confirmMut.mutate()
  }

  return (
    <>
      <Modal open onClose={onClose} title={t('payroll.breakdown_detail', { name: b.user_name })}>
        <div className="mb-3 flex items-center justify-between text-sm text-muted">
          {roleLabel(b.user_role, t)}
          <StatusBadge status={b.payroll_status} />
        </div>

        <div className="mb-4 divide-y divide-border overflow-hidden rounded-xl border border-border text-sm">
          {(b.regular_hours > 0 || b.monthly_base_salary != null) && (
            <Line
              label={t(b.hourly_rate ? 'payroll.breakdown_regular' : 'payroll.breakdown_monthly')}
              detail={b.hourly_rate && `${formatHours(b.regular_hours)} × ${currency(b.hourly_rate)}`}
              amount={currency(b.regular_pay)}
            />
          )}
          {b.ot_lines.map((line) => (
            <Line
              key={line.multiplier} label={t('payroll.breakdown_ot', { mult: line.multiplier })}
              detail={`${formatHours(line.hours)} × ${currency(line.hourly_rate)} × ${line.multiplier}`}
              amount={currency(line.amount)}
            />
          ))}
          {b.ot_hourly_is_derived_from_monthly && settings && (
            <p className="px-4 py-2 text-xs text-muted">
              {t('payroll.ot_monthly_equiv_note_detail', {
                std: settings.standard_monthly_hours, eff: settings.effective_working_days, hpd: settings.hours_per_day,
                nom: settings.working_days_per_month, off: settings.extra_off_days_in_month,
              })}
            </p>
          )}
          <Line className="bg-slate-50 font-semibold" label={t('payroll.breakdown_gross')} amount={currency(b.gross)} />
          {b.adjustments.map((a) => (
            <Line
              key={a.id} detail={a.created_by}
              label={<><Badge color={a.adj_type === 'bonus' ? 'green' : 'red'}>{t(`payroll.adj_${a.adj_type}`)}</Badge> {a.reason}</>}
              amount={`${a.adj_type === 'bonus' ? '+' : '−'}${currency(a.amount)}`}
            >
              {canEdit && isDraft && (
                <IconButton icon={Trash2} tone="danger" label={t('common.delete')} disabled={deleteMut.isPending} onClick={() => removeAdjustment(a)} />
              )}
            </Line>
          ))}
          <Line className="bg-brand-50 text-base font-bold" label={t('payroll.breakdown_net')} amount={currency(b.net)} />
        </div>

        {canEdit && b.payroll_status !== 'paid' && (
          <div className="flex flex-wrap justify-end gap-2">
            {isDraft ? (
              <>
                <Button variant="secondary" onClick={() => setDialog('adjust')}><Plus size={16} /> {t('payroll.add_adjustment')}</Button>
                <Button onClick={confirmSalary} disabled={confirmMut.isPending}><CheckCheck size={16} /> {t('payroll.confirm_salary')}</Button>
              </>
            ) : (
              <Button onClick={() => setDialog('pay')}><CreditCard size={16} /> {t('payroll.mark_paid')}</Button>
            )}
          </div>
        )}
      </Modal>
      {dialog === 'adjust' && <AdjustmentModal period={period} userId={b.user_id} onClose={() => setDialog(null)} />}
      {dialog === 'pay' && <PaidDateModal period={period} userId={b.user_id} name={b.user_name} amount={b.net} onClose={() => setDialog(null)} />}
    </>
  )
}
