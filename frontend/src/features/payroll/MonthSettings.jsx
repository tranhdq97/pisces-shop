import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Settings2, X } from 'lucide-react'
import { apiErr } from '../../api/apiErr'
import { getPayrollMonthSettings, putPayrollMonthSettings } from '../../api/payroll'
import Button from '../../components/Button'
import CollapsibleSection from '../../components/CollapsibleSection'
import Input from '../../components/Input'
import Notice from '../../components/Notice'
import { useT } from '../../i18n'
import { formatDay } from '../../lib/dates'
import { noToast } from '../../lib/noToast'
import { toast } from '../../lib/toast'
import { invalidatePayroll, monthRange } from './payroll'

function SettingsForm({ period, settings, canEdit }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [days, setDays] = useState(settings.working_days_per_month)
  const [hours, setHours] = useState(settings.hours_per_day)
  const [offDates, setOffDates] = useState(settings.extra_off_dates)
  const [newOff, setNewOff] = useState('')
  const { from, to } = monthRange(period)
  const saveMut = useMutation({
    mutationFn: () => putPayrollMonthSettings(period.year, period.month, {
      working_days_per_month: Number(days), hours_per_day: Number(hours), extra_off_dates: offDates,
    }),
    onSuccess: () => { invalidatePayroll(qc); toast.success(t('common.saved')) },
    onError: noToast,
  })
  const addOff = () => {
    setOffDates([...new Set([...offDates, newOff])].sort())
    setNewOff('')
  }

  return (
    <form className="space-y-4 text-sm" onSubmit={(e) => { e.preventDefault(); saveMut.mutate() }}>
      <p className="text-muted">{t('payroll.month_settings_intro')}</p>
      <p className="tabular-nums text-slate-600">
        {t('payroll.month_settings_calendar_ref', {
          m: period.month, y: period.year, cal: settings.calendar_days_in_month, mf: settings.mon_fri_workdays_in_month,
        })}
      </p>
      <div className="grid max-w-xl gap-4 sm:grid-cols-2">
        <Input label={t('payroll.month_settings_working_days')} type="number" inputMode="decimal" min="0.25" max="31" step="0.25" required disabled={!canEdit} value={days} onChange={(e) => setDays(e.target.value)} />
        <Input label={t('payroll.month_settings_hours_per_day')} type="number" inputMode="decimal" min="0.5" max="24" step="0.5" required disabled={!canEdit} value={hours} onChange={(e) => setHours(e.target.value)} />
      </div>
      {(canEdit || offDates.length > 0) && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <Input label={t('payroll.month_settings_extra_off')} type="date" min={from} max={to} disabled={!canEdit} value={newOff} onChange={(e) => setNewOff(e.target.value)} />
            {canEdit && <Button variant="secondary" onClick={addOff} disabled={!newOff || newOff < from || newOff > to}>{t('payroll.month_settings_add_off')}</Button>}
          </div>
          {offDates.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {offDates.map((day) => (
                <li key={day} className="inline-flex min-h-11 items-center rounded-lg bg-slate-100 pl-3 tabular-nums">
                  {formatDay(day)}
                  {canEdit ? (
                    <button
                      type="button" aria-label={`${t('common.delete')} ${formatDay(day)}`}
                      onClick={() => setOffDates(offDates.filter((d) => d !== day))}
                      className="flex h-11 w-11 items-center justify-center text-muted hover:text-red-600"
                    >
                      <X size={14} />
                    </button>
                  ) : <span className="w-3" />}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p className="tabular-nums text-muted">
        {t('payroll.month_settings_preview', {
          nom: settings.working_days_per_month, off: settings.extra_off_days_in_month, eff: settings.effective_working_days,
          h: settings.hours_per_day, std: settings.standard_monthly_hours,
        })}
      </p>
      <Notice tone="error">{saveMut.error && apiErr(saveMut.error, t)}</Notice>
      {canEdit && <Button type="submit" disabled={saveMut.isPending}>{saveMut.isPending ? t('common.saving') : t('common.save')}</Button>}
    </form>
  )
}

/** How a monthly salary turns into an hourly rate for overtime. */
export default function MonthSettings({ period, canEdit }) {
  const { t } = useT()
  const { data } = useQuery({
    queryKey: ['payroll-month-settings', period.year, period.month],
    queryFn: () => getPayrollMonthSettings(period.year, period.month),
  })
  if (!data) return null
  return (
    <CollapsibleSection title={t('payroll.month_settings_title')} icon={Settings2} defaultOpen={false}>
      <SettingsForm key={`${period.year}-${period.month}`} period={period} settings={data} canEdit={canEdit} />
    </CollapsibleSection>
  )
}
