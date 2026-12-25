import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import {
  acceptSOPViolation, createSOPViolation, getSOPStaffBrief, getSOPTasksForViolations, getSOPViolations, rejectSOPViolation,
} from '../../api/sop'
import Badge from '../../components/Badge'
import Button from '../../components/Button'
import FormModal from '../../components/FormModal'
import Input, { Select, Textarea } from '../../components/Input'
import MoneyInput from '../../components/MoneyInput'
import Spinner from '../../components/Spinner'
import Table from '../../components/Table'
import { useAuth } from '../../hooks/useAuth'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import { formatDateTime, formatDay, shopToday } from '../../lib/dates'
import { currency } from '../../lib/money'
import { noToast } from '../../lib/noToast'
import { toast } from '../../lib/toast'

const KEY = ['sop-violations']
const STATUS_COLOR = { pending: 'yellow', accepted: 'green', rejected: 'gray' }

function ReportModal({ onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [form, setForm] = useState({ category: '', task_id: '', subject_user_id: '', incident_date: shopToday(), note: '' })
  const [penalty, setPenalty] = useState('')
  const field = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) })

  const { data: staff = [] } = useQuery({ queryKey: ['sop-staff-brief'], queryFn: getSOPStaffBrief })
  const { data: tasks = [] } = useQuery({ queryKey: ['sop-tasks-violations'], queryFn: getSOPTasksForViolations })
  const categories = [...new Set(tasks.map((x) => x.category_name))].sort((a, b) => a.localeCompare(b, 'vi'))
  const task = tasks.find((x) => x.id === form.task_id)

  const createMut = useMutation({
    mutationFn: () => createSOPViolation({
      task_id: form.task_id,
      subject_user_id: form.subject_user_id,
      incident_date: form.incident_date,
      note: form.note.trim() || undefined,
      penalty_amount: penalty === '' ? undefined : Number(penalty),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY })
      toast.success(t('sop.violations_sent'))
      onClose()
    },
    onError: noToast,
  })

  return (
    <FormModal title={t('sop.violations_new')} submitLabel={t('sop.violations_submit')} onClose={onClose} onSubmit={createMut.mutate} mutation={createMut}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label={t('sop.violations_category')} required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value, task_id: '' })}>
          <option value="">{t('sop.violations_pick_category')}</option>
          {categories.map((name) => <option key={name} value={name}>{name}</option>)}
        </Select>
        <Select label={t('sop.violations_task')} required disabled={!form.category} {...field('task_id')}>
          <option value="">{t(form.category ? 'sop.violations_pick_task' : 'sop.violations_task_need_category')}</option>
          {tasks.filter((x) => x.category_name === form.category).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
        </Select>
        <Select label={t('sop.violations_subject')} required {...field('subject_user_id')}>
          <option value="">{t('sop.violations_pick_staff')}</option>
          {staff.map((u) => <option key={u.id} value={u.id}>{u.full_name} ({u.role})</option>)}
        </Select>
        <Input label={t('sop.violations_incident_date')} type="date" required max={shopToday()} {...field('incident_date')} />
      </div>
      <MoneyInput label={t('sop.violations_penalty_override')} value={penalty} onValueChange={setPenalty} />
      {task && <p className="text-xs text-muted">{t('sop.violations_default_from_sop')}: {currency(task.penalty_amount)}</p>}
      <Textarea label={t('sop.violations_note')} placeholder={t('sop.violations_note_ph')} rows={3} maxLength={4000} {...field('note')} />
    </FormModal>
  )
}

export default function Violations() {
  const { t } = useT()
  const canReview = useAuth().can('sop.violation_review')
  const qc = useQueryClient()
  const confirm = useConfirm()
  const [reporting, setReporting] = useState(false)
  const { data: reports = [], isLoading } = useQuery({ queryKey: KEY, queryFn: getSOPViolations })
  const reviewMut = useMutation({
    mutationFn: ({ id, accept }) => (accept ? acceptSOPViolation(id) : rejectSOPViolation(id)),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: KEY })
      qc.invalidateQueries({ queryKey: ['salary-breakdown'] })
    },
  })
  const review = async (report, accept) => {
    const vars = { name: report.subject_name, amount: currency(report.penalty_amount) }
    const ok = await confirm({
      message: t(!accept ? 'sop.violations_reject_confirm' : report.penalty_amount > 0 ? 'sop.violations_accept_fine_confirm' : 'sop.violations_accept_confirm', vars),
      confirmLabel: t(accept ? 'sop.violations_accept' : 'sop.violations_reject'),
    })
    if (ok) reviewMut.mutate({ id: report.id, accept })
  }

  if (isLoading) return <Spinner />
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl flex-1 text-xs text-muted">{t('sop.violations_payroll_hint')}</p>
        <Button onClick={() => setReporting(true)}><Plus size={16} /> {t('sop.violations_new')}</Button>
      </div>
      <Table
        rows={reports}
        emptyText={t('sop.violations_empty')}
        columns={[
          { key: 'incident_date', label: t('sop.violations_col_time'), render: (r) => <span title={formatDateTime(r.created_at)}>{formatDay(r.incident_date)}</span> },
          {
            key: 'task_title', label: t('sop.violations_col_sop'), wrap: true,
            render: (r) => <>{r.task_title}<span className="block text-xs text-muted">{r.category_name}</span></>,
          },
          { key: 'subject_name', label: t('sop.violations_col_subject') },
          { key: 'reporter_name', label: t('sop.violations_col_reporter') },
          { key: 'penalty_amount', label: t('sop.violations_col_amount'), align: 'right', render: (r) => currency(r.penalty_amount) },
          {
            key: 'status', label: t('sop.violations_col_status'),
            render: (r) => (
              <>
                <Badge color={STATUS_COLOR[r.status]}>{t(`sop.violations_status_${r.status}`)}</Badge>
                {r.reviewer_name && <span className="block text-xs text-muted">{r.reviewer_name}</span>}
              </>
            ),
          },
          { key: 'note', label: t('sop.violations_col_note'), wrap: true, render: (r) => <span className="whitespace-pre-wrap">{r.note || '—'}</span> },
          ...(canReview ? [{
            key: 'actions', label: t('common.actions'),
            render: (r) => r.status === 'pending' && (
              <div className="flex gap-2">
                <Button size="sm" variant="success" disabled={reviewMut.isPending} onClick={() => review(r, true)}>{t('sop.violations_accept')}</Button>
                <Button size="sm" variant="secondary" disabled={reviewMut.isPending} onClick={() => review(r, false)}>{t('sop.violations_reject')}</Button>
              </div>
            ),
          }] : []),
        ]}
      />
      {reporting && <ReportModal onClose={() => setReporting(false)} />}
    </div>
  )
}
