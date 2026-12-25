import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, ReceiptText, ShoppingCart, Trash2, TrendingDown, TrendingUp, Users, Wallet } from 'lucide-react'
import { apiErr } from '../api/apiErr'
import { deleteEntry, getPnL, getTemplates, getYearlyPnL } from '../api/financials'
import Button from '../components/Button'
import Card, { KpiCard } from '../components/Card'
import CollapsibleSection from '../components/CollapsibleSection'
import IconButton from '../components/IconButton'
import Notice from '../components/Notice'
import PeriodPicker from '../components/PeriodPicker'
import Segmented from '../components/Segmented'
import Spinner from '../components/Spinner'
import Table from '../components/Table'
import CostEntryModal from '../features/financials/CostEntryModal'
import { invalidateCosts } from '../features/financials/invalidateCosts'
import PnlChart from '../features/financials/PnlChart'
import TemplatesSection from '../features/financials/TemplatesSection'
import { useAuth } from '../hooks/useAuth'
import { useConfirm } from '../hooks/useConfirm'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'
import { addMonths, formatDay, formatMonth, shopMonth } from '../lib/dates'
import { currency } from '../lib/money'

function Summary({ data, monthly }) {
  const { t } = useT()
  const profitable = data.net_profit >= 0
  const Icon = profitable ? TrendingUp : TrendingDown
  const note = (key) => (monthly ? t(key) : undefined)
  return (
    <>
      <Card className="flex flex-wrap items-center gap-4 p-5">
        <div className={`rounded-lg p-2.5 ${profitable ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}`}><Icon size={22} /></div>
        <div className="flex-1">
          <p className="text-sm text-muted">{t('fin.net_profit')}</p>
          <p className={`text-3xl font-bold tabular-nums ${profitable ? 'text-emerald-700' : 'text-red-600'}`}>{currency(data.net_profit)}</p>
        </div>
        <p className="text-sm text-muted">{t('fin.total_cost')}: <span className="font-medium text-slate-700">{currency(data.total_cost)}</span></p>
      </Card>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label={t('fin.revenue')} value={currency(data.revenue)} icon={<TrendingUp size={20} />} color="green" sub={note('fin.revenue_note')} />
        <KpiCard label={t('fin.inventory_cost')} value={currency(data.inventory_cost)} icon={<ShoppingCart size={20} />} color="orange" sub={note('fin.inventory_note')} />
        <KpiCard label={t('fin.payroll_cost')} value={currency(data.payroll_cost)} icon={<Users size={20} />} color="purple" sub={note('fin.payroll_note')} />
        <KpiCard label={t('fin.custom_cost_total')} value={currency(data.custom_cost_total)} icon={<ReceiptText size={20} />} color="yellow" />
      </div>
    </>
  )
}

const newestFirst = (a, b) =>
  (b.entry_date ?? '').localeCompare(a.entry_date ?? '') || b.created_at.localeCompare(a.created_at)

function CostEntries({ entries, canEdit, onAdd }) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const deleteMut = useMutation({ mutationFn: deleteEntry, onSuccess: () => invalidateCosts(qc) })
  const remove = async (entry) => {
    const message = `${entry.name} — ${currency(entry.amount)}`
    if (await confirm({ title: t('fin.delete_entry_confirm'), message, danger: true })) deleteMut.mutate(entry.id)
  }
  return (
    <CollapsibleSection
      title={t('fin.section_entries')} icon={Wallet}
      action={canEdit && <Button size="sm" onClick={onAdd}><Plus size={14} /> {t('fin.add_cost_btn')}</Button>}
    >
      <Table
        rows={[...entries].sort(newestFirst)}
        emptyText={t('fin.no_entries')}
        columns={[
          { key: 'entry_date', label: t('fin.col_entry_date'), render: (e) => formatDay(e.entry_date) },
          { key: 'name', label: t('fin.col_name'), wrap: true },
          { key: 'quantity', label: t('fin.col_quantity'), align: 'right' },
          { key: 'unit', label: t('fin.unit_amount_label'), align: 'right', render: (e) => currency(Math.round(e.amount / e.quantity)) },
          { key: 'amount', label: t('fin.col_amount'), align: 'right', render: (e) => currency(e.amount) },
          { key: 'note', label: t('fin.col_note'), wrap: true, render: (e) => e.note || '—' },
          { key: 'created_by', label: t('fin.col_created_by'), render: (e) => e.created_by || '—' },
          ...(canEdit ? [{
            key: 'actions', label: '', align: 'right',
            render: (e) => <IconButton icon={Trash2} tone="danger" label={t('common.delete')} onClick={() => remove(e)} />,
          }] : []),
        ]}
      />
    </CollapsibleSection>
  )
}

export default function Financials() {
  const { t, lang } = useT()
  usePageTitle(t('fin.title'))
  const { can } = useAuth()
  const canEdit = can('financials.edit')
  const [mode, setMode] = useState('month')
  const [period, setPeriod] = useState(shopMonth)
  const [adding, setAdding] = useState(false)
  const { year, month } = period
  const monthly = mode === 'month'

  const monthQuery = useQuery({
    queryKey: ['financials-pnl', year, month], queryFn: () => getPnL(year, month),
    enabled: monthly, placeholderData: keepPreviousData, meta: { silent: true },
  })
  const yearQuery = useQuery({
    queryKey: ['financials-yearly', year], queryFn: () => getYearlyPnL(year),
    enabled: !monthly, placeholderData: keepPreviousData, meta: { silent: true },
  })
  const { data: templates = [] } = useQuery({ queryKey: ['financials-templates'], queryFn: getTemplates })
  const { data, error, isLoading, isPlaceholderData } = monthly ? monthQuery : yearQuery

  const label = monthly ? formatMonth(period, lang) : String(year)
  const chartRows = monthly
    ? data?.daily_breakdown.map((d) => ({ ...d, name: d.day }))
    : data?.monthly_breakdown.map((m) => ({ ...m, name: formatMonth({ year, month: m.month }, lang, 'short') }))

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={mode} onChange={setMode}
          options={[{ value: 'month', label: t('fin.mode_month') }, { value: 'year', label: t('fin.mode_year') }]}
        />
        <PeriodPicker
          label={label}
          onStep={(n) => setPeriod(addMonths(period, monthly ? n : n * 12))}
          prevLabel={t(monthly ? 'fin.prev_month' : 'fin.prev_year')}
          nextLabel={t(monthly ? 'fin.next_month' : 'fin.next_year')}
        />
      </div>

      {isLoading && <Spinner />}
      <Notice tone="error">{error && apiErr(error, t)}</Notice>
      {data && (
        <div className={`space-y-5 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}>
          <Summary data={data} monthly={monthly} />
          <PnlChart title={label} rows={chartRows} note={monthly ? t('fin.daily_cost_note') : null} />
          {monthly && <CostEntries entries={data.custom_costs} canEdit={canEdit} onAdd={() => setAdding(true)} />}
        </div>
      )}
      <TemplatesSection templates={templates} canEdit={canEdit} />

      {adding && (
        <CostEntryModal year={year} month={month} templates={templates.filter((x) => x.is_active)} onClose={() => setAdding(false)} />
      )}
    </div>
  )
}
