import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Clock } from 'lucide-react'
import { putPayrollRoleDefault } from '../../api/payroll'
import Button from '../../components/Button'
import CollapsibleSection from '../../components/CollapsibleSection'
import Input from '../../components/Input'
import { useT } from '../../i18n'
import { toast } from '../../lib/toast'
import { invalidatePayroll, numberOrNull, roleLabel } from './payroll'
import { useRoleDefaults } from './useRoleDefaults'

function RoleRow({ row, canEdit }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [form, setForm] = useState({
    working_days_per_month: row.working_days_per_month ?? '',
    hours_per_day: row.hours_per_day ?? '',
    weekly_hours: row.weekly_hours ?? '',
  })
  const field = (key) => ({
    type: 'number', inputMode: 'decimal', disabled: !canEdit, value: form[key],
    onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })),
  })
  const label = roleLabel(row.role, t)
  const saveMut = useMutation({
    mutationFn: () => putPayrollRoleDefault(row.role, Object.fromEntries(Object.entries(form).map(([k, v]) => [k, numberOrNull(v)]))),
    onSuccess: () => { invalidatePayroll(qc); toast.success(t('payroll.role_defaults_saved', { role: label })) },
  })
  return (
    <form
      aria-label={label} onSubmit={(e) => { e.preventDefault(); saveMut.mutate() }}
      className="grid grid-cols-3 items-end gap-3 border-t border-border pt-3 first:border-0 first:pt-0 sm:grid-cols-[8rem_repeat(3,1fr)_auto]"
    >
      <p className="col-span-3 self-center font-medium text-slate-800 sm:col-span-1">{label}</p>
      <Input label={t('payroll.role_defaults_days_col')} min="0.25" max="31" step="0.25" {...field('working_days_per_month')} />
      <Input label={t('payroll.role_defaults_hpd_col')} min="0.5" max="24" step="0.5" {...field('hours_per_day')} />
      <Input label={t('payroll.role_defaults_weekly_col')} min="0" max="168" step="0.5" {...field('weekly_hours')} />
      {canEdit && <Button type="submit" variant="secondary" className="col-span-3 justify-center sm:col-span-1" disabled={saveMut.isPending}>{t('common.save')}</Button>}
    </form>
  )
}

/** Usual working days and hours for each role; a staff profile can override them. */
export default function RoleDefaults({ canEdit }) {
  const { t } = useT()
  const { data: rows = [] } = useRoleDefaults()
  if (rows.length === 0) return null
  return (
    <CollapsibleSection title={t('payroll.role_defaults_title')} icon={Clock} defaultOpen={false}>
      <p className="text-sm text-muted">{t('payroll.role_defaults_intro')}</p>
      <div className="space-y-3 text-sm">
        {rows.map((row) => <RoleRow key={row.role} row={row} canEdit={canEdit} />)}
      </div>
    </CollapsibleSection>
  )
}
