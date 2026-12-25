import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { upsertStaffProfile } from '../../api/payroll'
import FormModal from '../../components/FormModal'
import Input, { Select, Textarea } from '../../components/Input'
import MoneyInput from '../../components/MoneyInput'
import Notice from '../../components/Notice'
import { useT } from '../../i18n'
import { noToast } from '../../lib/noToast'
import { invalidatePayroll, numberOrNull, roleLabel } from './payroll'
import { useRoleDefaults } from './useRoleDefaults'

const or = (value) => value ?? '—'

/** Salary and working hours of one person. Without `profile`, picks someone from `people` first. */
export default function StaffProfileModal({ profile, people = [], onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [form, setForm] = useState({
    user_id: profile?.user_id ?? '',
    monthly_base_salary: profile?.monthly_base_salary ?? '',
    hourly_rate: profile?.hourly_rate ?? '',
    working_days_per_month: profile?.working_days_per_month ?? '',
    hours_per_day: profile?.hours_per_day ?? '',
    weekly_hours: profile?.weekly_hours ?? '',
    notes: profile?.notes ?? '',
  })
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const field = (key) => ({ value: form[key], onChange: (e) => set(key)(e.target.value) })
  const number = (key) => ({ type: 'number', inputMode: 'decimal', ...field(key) })

  const { data: defaults = [] } = useRoleDefaults()
  const role = profile?.user_role ?? people.find((p) => p.id === form.user_id)?.role
  const norm = defaults.find((d) => d.role === role && (d.working_days_per_month ?? d.weekly_hours ?? d.hours_per_day) != null)
  const hasSalary = Number(form.monthly_base_salary) > 0 || Number(form.hourly_rate) > 0

  const saveMut = useMutation({
    mutationFn: () => upsertStaffProfile(form.user_id, {
      position: profile?.position ?? null, // not on this form; the API replaces the whole profile
      monthly_base_salary: numberOrNull(form.monthly_base_salary),
      hourly_rate: numberOrNull(form.hourly_rate),
      working_days_per_month: numberOrNull(form.working_days_per_month),
      hours_per_day: numberOrNull(form.hours_per_day),
      weekly_hours: numberOrNull(form.weekly_hours),
      notes: form.notes.trim() || null,
    }),
    onSuccess: () => { invalidatePayroll(qc); onClose() },
    onError: noToast,
  })

  return (
    <FormModal
      title={profile ? t('payroll.staff_modal_title', { name: profile.user_name }) : t('payroll.add_staff_modal')}
      onClose={onClose} onSubmit={saveMut.mutate} mutation={saveMut} disabled={!hasSalary}
    >
      {!profile && (
        <Select label={t('payroll.col_staff')} {...field('user_id')} required autoFocus>
          <option value="">{t('payroll.select_staff')}</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({roleLabel(p.role, t)})</option>)}
        </Select>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyInput label={t('payroll.col_monthly_salary')} value={form.monthly_base_salary} onValueChange={set('monthly_base_salary')} />
        <MoneyInput label={t('payroll.col_hourly')} value={form.hourly_rate} onValueChange={set('hourly_rate')} fractionDigits={2} />
      </div>
      <p className="text-xs text-muted">{t('payroll.err_salary_required')}</p>
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium text-slate-700">{t('payroll.staff_schedule_section')}</legend>
        <Notice>
          {norm && t('payroll.staff_role_norm_hint', {
            wd: or(norm.working_days_per_month), hpd: or(norm.hours_per_day), wh: or(norm.weekly_hours),
          })}
        </Notice>
        <div className="grid items-end gap-4 sm:grid-cols-3">
          <Input label={t('payroll.role_defaults_days_col')} min="0.25" max="31" step="0.25" {...number('working_days_per_month')} />
          <Input label={t('payroll.role_defaults_hpd_col')} min="0.5" max="24" step="0.5" {...number('hours_per_day')} />
          <Input label={t('payroll.role_defaults_weekly_col')} min="0" max="168" step="0.5" {...number('weekly_hours')} />
        </div>
        <p className="text-xs text-muted">{t('payroll.staff_schedule_hint')}</p>
      </fieldset>
      <Textarea label={t('payroll.notes_label')} rows={2} {...field('notes')} />
    </FormModal>
  )
}
