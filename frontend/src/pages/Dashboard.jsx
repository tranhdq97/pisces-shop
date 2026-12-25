import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  BarChart2, CalendarDays, CheckCircle, Clock, DollarSign, Percent, ShoppingBag,
  TrendingDown, TrendingUp, Users, UtensilsCrossed, Wallet, XCircle, Zap,
} from 'lucide-react'
import { getSummary } from '../api/dashboard'
import { apiErr } from '../api/apiErr'
import Badge from '../components/Badge'
import { KpiCard } from '../components/Card'
import CollapsibleSection from '../components/CollapsibleSection'
import Input from '../components/Input'
import Notice from '../components/Notice'
import Segmented from '../components/Segmented'
import Spinner from '../components/Spinner'
import Table from '../components/Table'
import Tabs from '../components/Tabs'
import IdeasSection from '../features/dashboard/IdeasSection'
import { formatMinutes, itemTotals, mergeCategoryItems, peak } from '../features/dashboard/stats'
import TrendCharts from '../features/dashboard/TrendCharts'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'
import { shopToday, startOfMonth, startOfWeek, startOfYear } from '../lib/dates'
import { currency } from '../lib/money'

const PRESETS = {
  today: (day) => day,
  this_week: startOfWeek,
  this_month: startOfMonth,
  this_year: startOfYear,
}

const ALL = 'all'

function KpiGrid({ data, byHour, byWeekday }) {
  const { t } = useT()
  const profit = Number(data.total_revenue) - Number(data.inventory_cost)
  const costColor = data.food_cost_ratio > 35 ? 'red' : data.food_cost_ratio > 28 ? 'orange' : 'green'
  return (
    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
      <KpiCard label={t('dash.revenue')} value={currency(data.total_revenue)} icon={<DollarSign size={20} />} color="purple"
        sub={t('dash.avg_order', { val: currency(data.average_order_value) })} />
      <KpiCard label={t('dash.inventory_cost')} value={currency(data.inventory_cost)} icon={<TrendingDown size={20} />} color="orange" />
      <KpiCard label={t('dash.profit')} value={currency(profit)} icon={<Wallet size={20} />} color={profit >= 0 ? 'green' : 'red'}
        sub={t('dash.profit_note')} />
      <KpiCard label={t('dash.total_orders')} value={data.total_orders} icon={<ShoppingBag size={20} />} />
      <KpiCard label={t('dash.completed')} value={data.completed_orders} icon={<CheckCircle size={20} />} color="green" />
      <KpiCard label={t('dash.cancelled')} value={data.cancelled_orders} icon={<XCircle size={20} />} color="red"
        sub={`${t('dash.cancel_rate')}: ${data.cancellation_rate}%`} />
      <KpiCard label={t('dash.food_cost_ratio')} value={`${data.food_cost_ratio}%`} icon={<Percent size={20} />} color={costColor}
        sub={t('dash.food_cost_note')} />
      <KpiCard label={t('dash.avg_items')} value={data.avg_items_per_order} icon={<UtensilsCrossed size={20} />} />
      <KpiCard label={t('dash.table_session')} value={formatMinutes(data.avg_table_session_minutes, t)} icon={<Clock size={20} />} color="purple"
        sub={t('dash.table_session_note')} />
      <KpiCard label={t('dash.peak_hour')} value={peak(byHour, 'count')?.label ?? '—'} icon={<Zap size={20} />} color="yellow" />
      <KpiCard label={t('dash.best_dow')} value={peak(byWeekday, 'revenue')?.label ?? '—'} icon={<CalendarDays size={20} />} />
    </div>
  )
}

const TABLE_SORTS = [
  ['total_sessions', 'dash.tab_by_sessions'],
  ['revenue', 'dash.tab_by_revenue'],
  ['order_count', 'dash.tab_by_orders'],
  ['avg_session_minutes', 'dash.tab_by_duration'],
]

function TablesSection({ tables }) {
  const { t } = useT()
  const [sort, setSort] = useState('total_sessions')
  if (tables.length === 0) return null
  return (
    <CollapsibleSection title={t('dash.section_tables')} icon={BarChart2}>
      <Tabs label={t('dash.section_tables')} value={sort} onChange={setSort} tabs={TABLE_SORTS.map(([id, key]) => ({ id, label: t(key) }))} />
      <Table
        rows={[...tables].sort((a, b) => Number(b[sort]) - Number(a[sort])).map((r) => ({ ...r, id: r.table_id }))}
        columns={[
          { key: 'table_name', label: t('dash.col_table') },
          { key: 'total_sessions', label: t('dash.col_sessions'), align: 'right' },
          { key: 'avg_session_minutes', label: t('dash.col_avg_session'), align: 'right', render: (r) => formatMinutes(r.avg_session_minutes, t) },
          { key: 'order_count', label: t('dash.col_orders'), align: 'right' },
          { key: 'revenue', label: t('dash.col_revenue'), align: 'right', render: (r) => currency(r.revenue) },
        ]}
      />
    </CollapsibleSection>
  )
}

function StaffSection({ staff }) {
  const { t } = useT()
  const [role, setRole] = useState(ALL)
  const roles = [...new Set(staff.map((s) => s.role))]
  const active = roles.includes(role) ? role : ALL
  return (
    <CollapsibleSection title={t('dash.section_staff')} icon={Users}>
      {roles.length > 1 && (
        <Tabs
          label={t('common.role')} value={active} onChange={setRole}
          tabs={[{ id: ALL, label: t('dash.all_roles') }, ...roles.map((r) => ({ id: r, label: r }))]}
        />
      )}
      <Table
        rows={staff.filter((s) => active === ALL || s.role === active).map((s) => ({ ...s, id: s.user_id }))}
        emptyText={t('dash.no_staff')}
        columns={[
          { key: 'full_name', label: t('common.name') },
          { key: 'role', label: t('common.role'), render: (r) => <Badge variant="role" value={r.role} /> },
          { key: 'hours_worked', label: t('dash.col_hours'), align: 'right', render: (r) => (r.hours_worked > 0 ? `${r.hours_worked}h` : '—') },
          { key: 'orders_taken', label: t('dash.col_orders'), align: 'right' },
          { key: 'revenue_handled', label: t('dash.col_revenue_handled'), align: 'right', render: (r) => currency(r.revenue_handled) },
        ]}
      />
    </CollapsibleSection>
  )
}

function MenuSection({ categories }) {
  const { t } = useT()
  const [picked, setPicked] = useState(ALL)
  const tabs = [
    { id: ALL, name: t('dash.all_categories'), items: mergeCategoryItems(categories) },
    ...categories.map((c) => ({ id: c.category_id, name: c.category_name, items: c.items })),
  ]
  const active = tabs.find((c) => c.id === picked) ?? tabs[0]
  const totals = itemTotals(active.items)
  const cost = (value, complete) => (
    <span title={complete ? undefined : t('dash.cost_missing_hint')}>
      {value == null ? '—' : currency(value)}{value != null && !complete && <span className="text-amber-700"> *</span>}
    </span>
  )
  return (
    <CollapsibleSection title={t('dash.section_menu')} icon={TrendingUp}>
      {categories.length > 0 && (
        <Tabs
          label={t('common.category')} value={active.id} onChange={setPicked}
          tabs={tabs.map((c) => ({ id: c.id, label: `${c.name} (${c.items.reduce((n, x) => n + x.total_qty, 0)})` }))}
        />
      )}
      <Table
        rows={active.items.map((i) => ({ ...i, id: i.item_id }))}
        emptyText={t('dash.no_sales')}
        columns={[
          { key: 'name', label: t('dash.col_item') },
          { key: 'total_qty', label: t('dash.col_qty'), align: 'right' },
          { key: 'total_cost', label: t('dash.col_cost'), align: 'right', render: (r) => cost(r.total_cost, r.cost_complete) },
          { key: 'total_revenue', label: t('dash.col_revenue'), align: 'right', render: (r) => currency(r.total_revenue) },
        ]}
        footer={{
          name: t('dash.total_row'),
          total_qty: totals.qty,
          total_cost: cost(totals.cost, totals.costComplete),
          total_revenue: currency(totals.revenue),
        }}
      />
      {active.items.length > 0 && !totals.costComplete && (
        <p className="text-xs text-amber-800">* {t('dash.cost_missing_hint')}</p>
      )}
    </CollapsibleSection>
  )
}

function Report({ data }) {
  const { t } = useT()
  // The server already groups by the shop's own hours and days.
  const orders = new Map(data.orders_by_hour.map((r) => [r.hour, r.order_count]))
  const revenue = new Map(data.revenue_by_dow.map((r) => [r.dow, Number(r.revenue)]))
  const byHour = Array.from({ length: 24 }, (_, h) => ({ label: `${h}h`, count: orders.get(h) ?? 0 }))
  const byWeekday = Array.from({ length: 7 }, (_, d) => ({ label: t(`dash.dow_${d}`), revenue: revenue.get(d) ?? 0 }))
  const daily = data.daily_revenue.map((r) => ({
    label: `${r.date.slice(8)}/${r.date.slice(5, 7)}`, revenue: Number(r.revenue),
  }))
  return (
    <>
      <KpiGrid data={data} byHour={byHour} byWeekday={byWeekday} />
      <TrendCharts daily={daily} byWeekday={byWeekday} byHour={byHour} />
      <MenuSection categories={data.top_items_by_category} />
      <TablesSection tables={data.top_tables} />
      <StaffSection staff={data.staff_performance} />
    </>
  )
}

export default function Dashboard() {
  const { t } = useT()
  usePageTitle(t('nav.dashboard'))
  const [preset, setPreset] = useState('this_week')
  const [custom, setCustom] = useState(null) // { from, to }

  const today = shopToday()
  const range = preset === 'custom' ? custom : { from: PRESETS[preset](today), to: today }
  const valid = Boolean(range.from && range.to && range.from <= range.to)

  const { data, isLoading, error, isPlaceholderData } = useQuery({
    queryKey: ['dashboard', range.from, range.to],
    queryFn: () => getSummary(range.from, range.to),
    enabled: valid,
    placeholderData: keepPreviousData,
    meta: { silent: true }, // shown in the page
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Segmented
          value={preset}
          onChange={(next) => {
            if (next === 'custom') setCustom(range)
            setPreset(next)
          }}
          options={[...Object.keys(PRESETS), 'custom'].map((key) => ({ value: key, label: t(`dash.${key}`) }))}
        />
        {preset === 'custom' && (
          <div className="flex gap-2">
            <Input label={t('common.from')} type="date" value={custom.from} max={custom.to || today} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            <Input label={t('common.to')} type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
          </div>
        )}
      </div>
      {isLoading && <Spinner />}
      <Notice tone="error">{error && apiErr(error, t)}</Notice>
      {data && (
        <div className={`space-y-4 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}>
          <Report data={data} />
        </div>
      )}
      <IdeasSection />
    </div>
  )
}
