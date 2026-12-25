import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import Button from '../../components/Button'
import IconButton from '../../components/IconButton'
import Spinner from '../../components/Spinner'
import Table from '../../components/Table'
import { useAuth } from '../../hooks/useAuth'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import { formatDateTime, formatDay } from '../../lib/dates'
import { EntryTypeBadge, StatusBadge } from './badges'
import EntryModal from './EntryModal'
import { formatHours, isWorked } from './payroll'
import { useWorkEntries } from './useWorkEntries'

function Section({ title, action, children }) {
  return (
    <section className="space-y-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export default function HoursTab({ period }) {
  const { t } = useT()
  const { user, can } = useAuth()
  const confirm = useConfirm()
  const canSubmit = can('payroll.hours_submit')
  const canApprove = can('payroll.hours_approve')
  const { entries, isLoading, busy, approve, reject, remove } = useWorkEntries(period)
  const [editing, setEditing] = useState(null) // entry | 'new'
  if (isLoading) return <Spinner />

  const mine = entries.filter((e) => e.user_id === user.id && isWorked(e))
  const others = entries.filter((e) => e.user_id !== user.id)
  const pending = others.filter((e) => e.status === 'pending')
  const approved = others.filter((e) => e.status === 'approved' && isWorked(e))

  const undoApproval = async (entry) => {
    if (await confirm({ message: t('payroll.undo_approval_confirm', { name: entry.user_name }), danger: true })) reject(entry)
  }

  const staff = { key: 'staff', label: t('payroll.col_staff'), render: (e) => <span className="font-medium">{e.user_name}</span> }
  const date = { key: 'date', label: t('payroll.col_date'), render: (e) => formatDay(e.work_date) }
  const type = { key: 'type', label: t('payroll.col_type'), render: (e) => <EntryTypeBadge entry={e} /> }
  const hours = { key: 'hours', label: t('payroll.col_hours'), align: 'right', render: (e) => <span className="font-semibold">{formatHours(e.hours_worked)}</span> }
  const note = { key: 'note', label: t('payroll.col_note'), wrap: true, render: (e) => e.note || '—' }
  const approval = (e) => t('payroll.approved_by_at', { name: e.approved_by ?? '—', time: formatDateTime(e.approved_at) })

  return (
    <div className="space-y-8">
      <Section
        title={t('payroll.section_mine')}
        action={canSubmit && <Button onClick={() => setEditing('new')}><Plus size={16} /> {t('payroll.add_entry')}</Button>}
      >
        <Table
          rows={mine} emptyText={t('payroll.no_entries')}
          columns={[
            date, type, hours, note,
            {
              key: 'status', label: t('payroll.col_status'),
              render: (e) => (
                <>
                  <StatusBadge status={e.status} />
                  {e.status === 'approved' && <p className="mt-0.5 text-xs text-muted">{approval(e)}</p>}
                </>
              ),
            },
            {
              key: 'actions', label: '', align: 'right',
              render: (e) => e.status === 'pending' && (
                <>
                  <IconButton icon={Pencil} label={t('common.edit')} onClick={() => setEditing(e)} />
                  <IconButton icon={Trash2} tone="danger" label={t('common.delete')} disabled={busy} onClick={() => remove(e)} />
                </>
              ),
            },
          ]}
        />
      </Section>

      {canApprove && (
        <Section title={`${t('payroll.section_approval')} (${pending.length})`}>
          <Table
            rows={pending} emptyText={t('payroll.no_pending_approval')}
            columns={[
              staff, date, type, hours, note,
              {
                key: 'actions', label: '', align: 'right',
                render: (e) => (
                  <span className="inline-flex gap-2">
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => reject(e)}>{t('payroll.reject_entry')}</Button>
                    <Button size="sm" variant="success" disabled={busy} onClick={() => approve(e)}>{t('payroll.approve_entry')}</Button>
                  </span>
                ),
              },
            ]}
          />
        </Section>
      )}

      {canApprove && approved.length > 0 && (
        <Section title={t('payroll.section_approved')}>
          <Table
            rows={approved}
            columns={[
              staff, date, type, hours, note,
              { key: 'approval', label: t('payroll.col_status'), render: (e) => <span className="text-xs text-muted">{approval(e)}</span> },
              {
                key: 'actions', label: '', align: 'right',
                render: (e) => <Button size="sm" variant="ghost" disabled={busy} onClick={() => undoApproval(e)}>{t('payroll.undo_approval')}</Button>,
              },
            ]}
          />
        </Section>
      )}

      {editing && (
        <EntryModal
          title={t(editing === 'new' ? 'payroll.add_entry_modal' : 'payroll.edit_entry_modal')}
          entry={editing === 'new' ? null : editing} types={['regular', 'overtime']}
          period={period} onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}
