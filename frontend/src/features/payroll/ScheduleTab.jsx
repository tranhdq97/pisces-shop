import { useState } from 'react'
import { CalendarOff, Pencil, Trash2, Users } from 'lucide-react'
import Button from '../../components/Button'
import IconButton from '../../components/IconButton'
import Spinner from '../../components/Spinner'
import Table from '../../components/Table'
import { useAuth } from '../../hooks/useAuth'
import { useT } from '../../i18n'
import { formatDay } from '../../lib/dates'
import { EntryTypeBadge, StatusBadge } from './badges'
import EntryModal from './EntryModal'
import { formatHours, isWorked } from './payroll'
import { useWorkEntries } from './useWorkEntries'

/** Leave requests and planned shifts. Neither counts towards pay. */
export default function ScheduleTab({ period }) {
  const { t } = useT()
  const { user, can } = useAuth()
  const canApprove = can('payroll.hours_approve')
  const canSubmit = can('payroll.hours_submit')
  const { entries, isLoading, busy, approve, reject, remove } = useWorkEntries(period)
  const [dialog, setDialog] = useState(null) // 'leave' | 'assign' | entry
  const close = () => setDialog(null)
  if (isLoading) return <Spinner />

  const rows = entries
    .filter((e) => !isWorked(e))
    .sort((a, b) => a.work_date.localeCompare(b.work_date) || a.user_name.localeCompare(b.user_name, 'vi'))
  const isMine = (e) => e.user_id === user.id
  const canChange = (e) => (isMine(e) && e.status === 'pending') || (canApprove && e.entry_type === 'scheduled')

  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm text-muted">{t('payroll.schedule_intro')}</p>
      {canSubmit && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setDialog('leave')}><CalendarOff size={16} /> {t('payroll.request_leave')}</Button>
          {canApprove && <Button variant="secondary" onClick={() => setDialog('assign')}><Users size={16} /> {t('payroll.assign_shift')}</Button>}
        </div>
      )}
      <Table
        rows={rows} emptyText={t('payroll.schedule_empty')}
        columns={[
          { key: 'date', label: t('payroll.col_date'), render: (e) => formatDay(e.work_date) },
          { key: 'staff', label: t('payroll.col_staff'), render: (e) => <span className="font-medium">{e.user_name}</span> },
          { key: 'type', label: t('payroll.col_type'), render: (e) => <EntryTypeBadge entry={e} /> },
          { key: 'hours', label: t('payroll.col_hours'), align: 'right', render: (e) => formatHours(e.hours_worked) },
          { key: 'note', label: t('payroll.col_note'), wrap: true, render: (e) => e.note || '—' },
          { key: 'status', label: t('payroll.col_status'), render: (e) => <StatusBadge status={e.status} /> },
          {
            key: 'actions', label: '', align: 'right',
            render: (e) => (
              <span className="inline-flex items-center gap-1">
                {canChange(e) && (
                  <>
                    <IconButton icon={Pencil} label={t('common.edit')} onClick={() => setDialog(e)} />
                    <IconButton icon={Trash2} tone="danger" label={t('common.delete')} disabled={busy} onClick={() => remove(e)} />
                  </>
                )}
                {canApprove && e.entry_type === 'leave' && e.status === 'pending' && !isMine(e) && (
                  <>
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => reject(e)}>{t('payroll.reject_entry')}</Button>
                    <Button size="sm" variant="success" disabled={busy} onClick={() => approve(e)}>{t('payroll.approve_entry')}</Button>
                  </>
                )}
              </span>
            ),
          },
        ]}
      />
      {dialog === 'leave' && (
        <EntryModal title={t('payroll.modal_leave_title')} types={['leave']} submitLabel={t('payroll.submit_leave')} period={period} onClose={close} />
      )}
      {dialog === 'assign' && <EntryModal title={t('payroll.modal_schedule_title')} types={['scheduled']} assign period={period} onClose={close} />}
      {dialog?.id && <EntryModal title={t('payroll.edit_entry_modal')} entry={dialog} types={[dialog.entry_type]} period={period} onClose={close} />}
    </div>
  )
}
