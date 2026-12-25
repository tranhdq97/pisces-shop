import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRightLeft, Banknote, Eye, History, LogIn, LogOut, Wallet } from 'lucide-react'
import { apiErr } from '../api/apiErr'
import { closeShift, getCurrentShift, getShiftDetail, listShifts, openShift } from '../api/cashier'
import Badge from '../components/Badge'
import Button from '../components/Button'
import Input, { Select, Textarea } from '../components/Input'
import Modal from '../components/Modal'
import MoneyInput from '../components/MoneyInput'
import Notice from '../components/Notice'
import Spinner from '../components/Spinner'
import Table from '../components/Table'
import Tabs from '../components/Tabs'
import { useAuth } from '../hooks/useAuth'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'
import { addDays, formatDateTime, shopToday } from '../lib/dates'
import { currency } from '../lib/money'

const Row = ({ label, value }) => (
  <div className="flex justify-between gap-3 text-sm">
    <span className="text-slate-600">{label}</span>
    <span className="font-medium tabular-nums">{value}</span>
  </div>
)

function MoneyBox({ icon: Icon, title, className, opening, sales, refunded, expected }) {
  const { t } = useT()
  return (
    <div className={`space-y-2 rounded-xl border p-4 ${className}`}>
      <p className="flex items-center gap-2 font-semibold"><Icon size={18} /> {title}</p>
      <Row label={t('cashier.opening')} value={currency(opening)} />
      <Row label={t('cashier.from_sales')} value={currency(sales)} />
      {Number(refunded) > 0 && <Row label={t('cashier.refunded')} value={`−${currency(refunded)}`} />}
      <div className="flex justify-between gap-3 border-t border-current/20 pt-2 font-bold tabular-nums">
        <span>{t('cashier.expected')}</span>
        <span>{currency(expected)}</span>
      </div>
    </div>
  )
}

function SummaryCards({ summary }) {
  const { t } = useT()
  if (!summary) return null
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <MoneyBox
        icon={Banknote} title={t('cashier.cash_section')} className="border-emerald-200 bg-emerald-50 text-emerald-900"
        opening={summary.opening_cash} sales={summary.cash_from_sales}
        refunded={summary.cash_refunded} expected={summary.expected_cash}
      />
      <MoneyBox
        icon={ArrowRightLeft} title={t('cashier.transfer_section')} className="border-blue-200 bg-blue-50 text-blue-900"
        opening={summary.opening_transfer} sales={summary.transfer_from_sales}
        refunded={summary.transfer_refunded} expected={summary.expected_transfer}
      />
    </div>
  )
}

function PaymentsTable({ title, payments }) {
  const { t } = useT()
  const money = (key) => (p) => <span className={p.kind === 'refund' ? 'text-red-700' : ''}>{currency(p[key])}</span>
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
      <Table
        rows={payments}
        emptyText={t('cashier.no_payments')}
        columns={[
          { key: 'created_at', label: t('cashier.col_time'), render: (p) => formatDateTime(p.created_at) },
          {
            key: 'table_name', label: t('cashier.col_table'),
            render: (p) => (
              <span className="flex items-center gap-2">
                {p.table_name ?? t('orders.flow_takeaway')}
                {p.kind === 'refund' && <Badge color="red">{t('cashier.refund_badge')}</Badge>}
              </span>
            ),
          },
          { key: 'payment_method', label: t('cashier.col_method'), render: (p) => t(`tables.payment_${p.payment_method}`) },
          { key: 'total_amount', label: t('cashier.col_total'), align: 'right', render: money('total_amount') },
          { key: 'cash_amount', label: t('cashier.col_cash'), align: 'right', render: money('cash_amount') },
          { key: 'transfer_amount', label: t('cashier.col_transfer'), align: 'right', render: money('transfer_amount') },
        ]}
      />
    </section>
  )
}

function ShiftDetailModal({ shiftId, onClose }) {
  const { t } = useT()
  const { data: shift, isLoading } = useQuery({
    queryKey: ['cashier-shift-detail', shiftId],
    queryFn: () => getShiftDetail(shiftId),
  })
  return (
    <Modal open onClose={onClose} title={t('cashier.detail_title')} maxWidth="max-w-3xl">
      {isLoading ? <Spinner /> : !shift ? <Notice tone="error">{t('common.load_failed')}</Notice> : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge color={shift.status === 'open' ? 'green' : 'gray'}>{t(`cashier.status_${shift.status}`)}</Badge>
            <span className="text-xs text-muted">{t('cashier.shift_id', { id: shift.id.slice(0, 8) })}</span>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {[
              ['cashier.opened_at', formatDateTime(shift.created_at)],
              ['cashier.opened_by', shift.opened_by_name ?? '—'],
              ['cashier.closed_at', formatDateTime(shift.closed_at)],
              ['cashier.closed_by', shift.closed_by_name ?? '—'],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-border bg-slate-50 px-3 py-2">
                <dt className="text-xs text-muted">{t(label)}</dt>
                <dd className="font-medium text-slate-800">{value}</dd>
              </div>
            ))}
          </dl>
          {shift.close_notes && (
            <Notice><strong className="font-semibold">{t('cashier.close_notes_label')}:</strong> {shift.close_notes}</Notice>
          )}
          <SummaryCards summary={shift.summary} />
          <PaymentsTable title={t('cashier.all_payments', { n: shift.payments.length })} payments={shift.payments} />
        </div>
      )}
    </Modal>
  )
}

const SHIFT_PAGE = 30

function ShiftHistory() {
  const { t } = useT()
  const [from, setFrom] = useState(() => addDays(shopToday(), -30))
  const [to, setTo] = useState(shopToday)
  const [status, setStatus] = useState('')
  const [limit, setLimit] = useState(SHIFT_PAGE)
  const [detailId, setDetailId] = useState(null)

  const { data, isLoading } = useQuery({
    queryKey: ['cashier-shifts', from, to, status, limit],
    queryFn: () => listShifts({
      date_from: from || undefined, date_to: to || undefined, status: status || undefined, limit,
    }),
    placeholderData: (previous) => previous,
  })
  const shifts = data?.items ?? []
  const total = data?.total ?? 0

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="grid grid-cols-2 items-end gap-3 sm:flex">
        <Input label={t('cashier.filter_from')} type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        <Input label={t('cashier.filter_to')} type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        <Select label={t('cashier.filter_status')} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t('cashier.filter_all')}</option>
          <option value="closed">{t('cashier.status_closed')}</option>
          <option value="open">{t('cashier.status_open')}</option>
        </Select>
        <p className="pb-3 text-sm text-muted sm:ml-auto">{t('cashier.history_count', { n: total })}</p>
      </div>

      {isLoading ? <Spinner /> : (
        <Table
          rows={shifts}
          emptyText={t('cashier.history_empty')}
          columns={[
            { key: 'created_at', label: t('cashier.col_opened'), render: (s) => formatDateTime(s.created_at) },
            { key: 'closed_at', label: t('cashier.col_closed'), render: (s) => formatDateTime(s.closed_at) },
            {
              key: 'staff', label: t('cashier.col_staff'),
              render: (s) => [s.opened_by_name ?? '—', s.closed_by_name].filter(Boolean).join(' → '),
            },
            { key: 'payments', label: t('cashier.col_payments'), align: 'right', render: (s) => s.summary.payment_count },
            { key: 'cash', label: t('cashier.col_cash_expected'), align: 'right', render: (s) => currency(s.summary.expected_cash) },
            { key: 'transfer', label: t('cashier.col_transfer_expected'), align: 'right', render: (s) => currency(s.summary.expected_transfer) },
            {
              key: 'detail', label: '', align: 'right',
              render: (s) => (
                <Button size="sm" variant="ghost" onClick={() => setDetailId(s.id)}><Eye size={16} /> {t('cashier.view_detail')}</Button>
              ),
            },
          ]}
        />
      )}
      {total > shifts.length && limit < 100 && (
        <div className="text-center">
          <Button variant="secondary" onClick={() => setLimit((n) => Math.min(100, n + SHIFT_PAGE))}>
            {t('common.load_more', { shown: shifts.length, total })}
          </Button>
        </div>
      )}
      {detailId && <ShiftDetailModal shiftId={detailId} onClose={() => setDetailId(null)} />}
    </div>
  )
}

function useShiftMutation(mutationFn, onDone) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => {
      for (const key of ['cashier-shift', 'cashier-shifts', 'cashier-shift-detail']) {
        qc.invalidateQueries({ queryKey: [key] })
      }
      onDone()
    },
    onError: () => {}, // shown in the dialog
  })
}

function OpenShiftModal({ onClose }) {
  const { t } = useT()
  const [cash, setCash] = useState('')
  const [transfer, setTransfer] = useState('')
  const openMut = useShiftMutation(openShift, onClose)
  return (
    <Modal open onClose={onClose} title={t('cashier.open_shift_modal')} maxWidth="max-w-md">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          openMut.mutate({ opening_cash: Number(cash) || 0, opening_transfer: Number(transfer) || 0 })
        }}
      >
        <MoneyInput label={t('cashier.opening_cash_label')} value={cash} onValueChange={setCash} autoFocus />
        <MoneyInput label={t('cashier.opening_transfer_label')} value={transfer} onValueChange={setTransfer} />
        <Notice tone="error">{openMut.error && apiErr(openMut.error, t)}</Notice>
        <div className="flex justify-end">
          <Button type="submit" disabled={openMut.isPending}>{t(openMut.isPending ? 'common.saving' : 'cashier.open_shift')}</Button>
        </div>
      </form>
    </Modal>
  )
}

function CloseShiftModal({ summary, onClose, onClosed }) {
  const { t } = useT()
  const [notes, setNotes] = useState('')
  const closeMut = useShiftMutation(closeShift, onClosed)
  return (
    <Modal open onClose={onClose} title={t('cashier.close_shift_modal')} maxWidth="max-w-md">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); closeMut.mutate({ close_notes: notes.trim() || null }) }}>
        {summary && (
          <Notice>
            <p>{t('cashier.close_summary_cash', { amount: currency(summary.expected_cash) })}</p>
            <p>{t('cashier.close_summary_transfer', { amount: currency(summary.expected_transfer) })}</p>
            <p className="pt-1 text-xs text-muted">{t('cashier.close_saved_hint')}</p>
          </Notice>
        )}
        <Textarea
          label={t('cashier.close_notes_label')} placeholder={t('cashier.close_notes_ph')} rows={3} maxLength={2000}
          value={notes} onChange={(e) => setNotes(e.target.value)}
        />
        <Notice tone="error">{closeMut.error && apiErr(closeMut.error, t)}</Notice>
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={closeMut.isPending}>{t(closeMut.isPending ? 'common.saving' : 'cashier.close_shift')}</Button>
        </div>
      </form>
    </Modal>
  )
}

function CurrentShift({ onClosed }) {
  const { t } = useT()
  const { can } = useAuth()
  const [dialog, setDialog] = useState(null) // 'open' | 'close'
  const { data: shift, isLoading } = useQuery({
    queryKey: ['cashier-shift'], queryFn: getCurrentShift, refetchInterval: 15_000,
  })
  if (isLoading) return <Spinner />
  const canManage = can('cashier.manage')

  if (!shift) {
    return (
      <div className="space-y-4 py-16 text-center">
        <Wallet size={48} className="mx-auto text-slate-300" />
        <p className="text-sm text-muted">{t('cashier.no_shift')}</p>
        {canManage && <Button onClick={() => setDialog('open')}><LogIn size={16} /> {t('cashier.open_shift')}</Button>}
        {dialog === 'open' && <OpenShiftModal onClose={() => setDialog(null)} />}
      </div>
    )
  }
  const { summary, recent_payments: payments = [] } = shift
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{t('cashier.shift_open_since')}</p>
          <p className="font-semibold text-slate-800">{formatDateTime(shift.created_at)}</p>
          {shift.opened_by_name && <p className="text-xs text-muted">{t('cashier.opened_by')}: {shift.opened_by_name}</p>}
        </div>
        {canManage && (
          <Button variant="secondary" onClick={() => setDialog('close')}><LogOut size={16} /> {t('cashier.close_shift')}</Button>
        )}
      </div>
      <SummaryCards summary={summary} />
      <p className="text-center text-sm text-muted">{t('cashier.handover_hint')}</p>
      {payments.length > 0 && (
        <PaymentsTable
          title={t('cashier.recent_payments', { n: (summary?.payment_count ?? 0) + (summary?.refund_count ?? 0) })}
          payments={payments}
        />
      )}
      {dialog === 'close' && <CloseShiftModal summary={summary} onClose={() => setDialog(null)} onClosed={onClosed} />}
    </div>
  )
}

export default function Cashier() {
  const { t } = useT()
  usePageTitle(t('nav.cashier'))
  const [tab, setTab] = useState('current')
  return (
    <div className="space-y-6">
      <Tabs
        label={t('nav.cashier')} value={tab} onChange={setTab}
        tabs={[
          { id: 'current', label: t('cashier.tab_current'), icon: Wallet },
          { id: 'history', label: t('cashier.tab_history'), icon: History },
        ]}
      />
      {tab === 'current' ? <CurrentShift onClosed={() => setTab('history')} /> : <ShiftHistory />}
    </div>
  )
}
