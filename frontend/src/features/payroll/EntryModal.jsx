import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createWorkEntry, getPayrollPeople, updateWorkEntry } from '../../api/payroll'
import FormModal from '../../components/FormModal'
import Input, { Select } from '../../components/Input'
import Segmented from '../../components/Segmented'
import { useT } from '../../i18n'
import { shopToday } from '../../lib/dates'
import { noToast } from '../../lib/noToast'
import { defaultDay, invalidatePayroll, isWorked, numberOrNull, roleLabel } from './payroll'

const NOTE_HINT = { leave: 'payroll.leave_note_ph', scheduled: 'payroll.schedule_note_ph' }

/**
 * Add or edit one line of the timesheet. `types`: entry types to choose from; with a single
 * type the choice is hidden. `assign`: pick the staff member (managers planning a shift).
 */
export default function EntryModal({ title, entry, types, assign = false, period, submitLabel, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [form, setForm] = useState({
    user_id: '',
    work_date: entry?.work_date ?? defaultDay(period, shopToday()),
    entry_type: entry?.entry_type ?? types[0],
    ot_multiplier: entry?.ot_multiplier ?? '1.5',
    hours_worked: entry?.hours_worked ?? (assign ? '8' : ''),
    note: entry?.note ?? '',
  })
  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) })
  const { data: people = [] } = useQuery({ queryKey: ['payroll-people'], queryFn: getPayrollPeople, enabled: assign })

  const type = form.entry_type
  const saveMut = useMutation({
    mutationFn: () => {
      const body = {
        work_date: form.work_date,
        entry_type: type,
        ot_multiplier: type === 'overtime' ? Number(form.ot_multiplier) : null,
        hours_worked: type === 'leave' ? null : numberOrNull(form.hours_worked),
        note: form.note.trim() || null,
        ...(assign && { user_id: form.user_id }),
      }
      return entry ? updateWorkEntry(entry.id, body) : createWorkEntry(body)
    },
    onSuccess: () => { invalidatePayroll(qc); onClose() },
    onError: noToast,
  })

  return (
    <FormModal title={title} onClose={onClose} onSubmit={saveMut.mutate} mutation={saveMut} submitLabel={submitLabel}>
      {assign && (
        <Select label={t('payroll.col_staff')} {...field('user_id')} required autoFocus>
          <option value="">{t('payroll.select_staff')}</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({roleLabel(p.role, t)})</option>)}
        </Select>
      )}
      <Input label={t('payroll.col_date')} type="date" {...field('work_date')} required />
      {types.length > 1 && (
        <Segmented
          label={t('payroll.entry_type_label')} value={type}
          onChange={(value) => setForm((f) => ({ ...f, entry_type: value }))}
          options={types.map((value) => ({ value, label: t(`payroll.entry_${value}`) }))}
        />
      )}
      {type === 'overtime' && (
        <Input label={t('payroll.ot_multiplier_label')} type="number" inputMode="decimal" min="1" max="10" step="0.1" {...field('ot_multiplier')} required />
      )}
      {type !== 'leave' && (
        <Input
          label={t(type === 'scheduled' ? 'payroll.planned_hours' : 'payroll.col_hours')}
          type="number" inputMode="decimal" min={isWorked({ entry_type: type }) ? '0.25' : '0'} max="24" step="0.25"
          {...field('hours_worked')} required={isWorked({ entry_type: type })}
        />
      )}
      <Input label={t('payroll.col_note')} {...field('note')} placeholder={NOTE_HINT[type] && t(NOTE_HINT[type])} />
    </FormModal>
  )
}
