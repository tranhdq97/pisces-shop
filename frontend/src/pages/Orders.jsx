import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Armchair, Download, Plus, ShoppingBag } from 'lucide-react'
import { deleteOrder, getOrders, serveOrderItem, updateStatus } from '../api/orders'
import { getTables } from '../api/tables'
import Button from '../components/Button'
import Input, { Select } from '../components/Input'
import Segmented from '../components/Segmented'
import Spinner from '../components/Spinner'
import CancelPaidModal from '../features/orders/CancelPaidModal'
import DineInFloor from '../features/orders/DineInFloor'
import EditOrderModal from '../features/orders/EditOrderModal'
import NewOrderModal from '../features/orders/NewOrderModal'
import OrderCard from '../features/orders/OrderCard'
import TakeawayPayModal from '../features/orders/TakeawayPayModal'
import { orderTitle } from '../features/orders/pricing'
import { useAuth } from '../hooks/useAuth'
import { useConfirm } from '../hooks/useConfirm'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'
import { formatDateTime, formatDayHeading, shopDay, shopToday } from '../lib/dates'
import { invalidateSales } from '../lib/invalidate'
import { exportCsv } from '../utils/exportCsv'

const STATUSES = ['pending', 'in_progress', 'delivered', 'completed', 'cancelled']
const OPEN_STATUSES = ['pending', 'in_progress', 'delivered']
const PAGE = 60
const MAX_LIMIT = 200 // server cap per request

async function fetchAllOrders(params) {
  const orders = []
  for (;;) {
    const page = await getOrders({ ...params, limit: MAX_LIMIT, skip: orders.length })
    orders.push(...page.items)
    if (page.items.length === 0 || orders.length >= page.total) return orders
  }
}

function useOrderActions(setDialog) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const options = { onSettled: () => invalidateSales(qc) }
  const statusMut = useMutation({ mutationFn: ({ id, status }) => updateStatus(id, status), ...options })
  const deleteMut = useMutation({ mutationFn: deleteOrder, ...options })
  const serveMut = useMutation({ mutationFn: ({ id, itemId, qty }) => serveOrderItem(id, itemId, qty), ...options })

  const { mutate: setStatus } = statusMut
  const { mutate: remove } = deleteMut
  const { mutate: serve } = serveMut
  const actions = useMemo(() => ({
    setStatus: (order, status) => setStatus({ id: order.id, status }),
    serve: (order, line, qty) => serve({ id: order.id, itemId: line.item_id, qty }),
    edit: (order) => setDialog({ type: 'edit', order }),
    pay: (order) => setDialog({ type: 'pay', order }),
    cancelPaid: (order) => setDialog({ type: 'cancelPaid', order }),
    cancel: async (order) => {
      const ok = await confirm({
        message: t('orders.cancel_confirm', { order: orderTitle(order, t) }),
        confirmLabel: t('orders.cancel_order_btn'),
        danger: true,
      })
      if (ok) setStatus({ id: order.id, status: 'cancelled' })
    },
    remove: async (order) => {
      if (await confirm({ message: t('orders.delete_confirm'), danger: true })) remove(order.id)
    },
  }), [confirm, remove, serve, setDialog, setStatus, t])

  const busyId = (statusMut.isPending && statusMut.variables.id)
    || (serveMut.isPending && serveMut.variables.id)
    || (deleteMut.isPending && deleteMut.variables)
  return { actions, busyId }
}

export default function Orders() {
  const { t, lang } = useT()
  usePageTitle(t('nav.orders'))
  const { can } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const flow = searchParams.get('mode') === 'takeaway' ? 'takeaway' : 'dine_in'
  const isDineIn = flow === 'dine_in'

  const [status, setStatus] = useState('all')
  const [tableId, setTableId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [dialog, setDialog] = useState(null) // { type: 'new' | 'edit' | 'pay' | 'cancelPaid', order?, tableId? }
  const [exporting, setExporting] = useState(false)
  const closeDialog = useCallback(() => setDialog(null), [])
  const { actions, busyId } = useOrderActions(setDialog)

  const filtered = Boolean(dateFrom || dateTo || tableId || status !== 'all')
  // The table map answers "what is happening now"; the list appears once something is filtered.
  const showList = !isDineIn || filtered
  const params = {
    order_flow: flow,
    status: status === 'all' ? undefined : status === 'open' ? OPEN_STATUSES : [status],
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    table_id: (isDineIn && tableId) || undefined,
  }

  const { data: tables = [] } = useQuery({ queryKey: ['tables'], queryFn: getTables, enabled: isDineIn })
  const { data, isLoading } = useQuery({
    queryKey: ['orders', params, limit],
    queryFn: () => getOrders({ ...params, limit }),
    refetchInterval: 15_000,
    enabled: showList,
    placeholderData: (previous, query) => (query?.queryKey[1]?.order_flow === flow ? previous : undefined),
  })
  const orders = data?.items ?? []

  const groups = dateFrom === dateTo && dateFrom ? [[null, orders]] : groupByDay(orders, !filtered)

  const runExport = async () => {
    setExporting(true)
    try {
      exportCsv(`orders-${dateFrom || shopToday()}.csv`, await fetchAllOrders(params), [
        { key: 'order_flow', label: t('orders.csv_flow'), render: (o) => t(`orders.flow_${o.order_flow}`) },
        { key: 'table_name', label: t('tables.table_name') },
        { key: 'status', label: t('orders.csv_status'), render: (o) => t(`orders.${o.status}`) },
        { key: 'created_at', label: t('inv.col_when'), render: (o) => formatDateTime(o.created_at) },
        { key: 'total', label: t('tables.bill_total'), render: (o) => Number(o.total) },
      ])
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={flow}
          onChange={(mode) => { setSearchParams({ mode }, { replace: true }); setLimit(PAGE) }}
          options={[
            { value: 'dine_in', label: <span className="flex items-center gap-2"><Armchair size={16} />{t('orders.mode_dine_in')}</span> },
            { value: 'takeaway', label: <span className="flex items-center gap-2"><ShoppingBag size={16} />{t('orders.mode_takeaway')}</span> },
          ]}
        />
        {can('orders.edit') && (
          <Button onClick={() => setDialog({ type: 'new' })}><Plus size={16} /> {t('orders.new_order')}</Button>
        )}
      </div>

      <div className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
        <Select label={t('orders.csv_status')} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">{t('orders.filter_status_all')}</option>
          <option value="open">{t('orders.filter_status_open')}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`orders.${s}`)}</option>)}
        </Select>
        {isDineIn && (
          <Select label={t('tables.table_name')} value={tableId} onChange={(e) => setTableId(e.target.value)}>
            <option value="">{t('orders.filter_table_all')}</option>
            {tables.map((tb) => <option key={tb.id} value={tb.id}>{tb.name}</option>)}
          </Select>
        )}
        <Input label={t('common.from')} type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} />
        <Input label={t('common.to')} type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} />
        {filtered && (
          <Button variant="ghost" onClick={() => { setStatus('all'); setTableId(''); setDateFrom(''); setDateTo('') }}>
            {t('orders.clear_filters')}
          </Button>
        )}
        {showList && (
          <Button variant="secondary" className="sm:ml-auto" onClick={runExport} disabled={exporting || orders.length === 0}>
            <Download size={16} /> {t('common.export')}
          </Button>
        )}
      </div>

      {isDineIn && !filtered && (
        <DineInFloor onNewOrder={(id) => setDialog({ type: 'new', tableId: id })} onEditOrder={actions.edit} />
      )}

      {showList && (isLoading ? <Spinner /> : orders.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted">{t('orders.no_orders_generic')}</p>
      ) : (
        <>
          {groups.map(([day, list]) => (
            <section key={day ?? 'all'}>
              {day && (
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
                  {day === 'open' ? t('orders.open_orders_heading') : formatDayHeading(day, lang)}
                </h2>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((o) => <OrderCard key={o.id} order={o} actions={actions} busy={busyId === o.id} />)}
              </div>
            </section>
          ))}
          {data.total > orders.length && limit < MAX_LIMIT && (
            <div className="text-center">
              <Button variant="secondary" onClick={() => setLimit((n) => Math.min(MAX_LIMIT, n + PAGE))}>
                {t('common.load_more', { shown: orders.length, total: data.total })}
              </Button>
            </div>
          )}
          {data.total > orders.length && limit >= MAX_LIMIT && (
            <p className="text-center text-sm text-muted">{t('orders.narrow_dates', { shown: orders.length, total: data.total })}</p>
          )}
        </>
      ))}

      {dialog?.type === 'new' && <NewOrderModal flow={flow} initialTableId={dialog.tableId} onClose={closeDialog} />}
      {dialog?.type === 'edit' && <EditOrderModal key={dialog.order.id} order={dialog.order} onClose={closeDialog} />}
      {dialog?.type === 'pay' && <TakeawayPayModal order={dialog.order} onClose={closeDialog} />}
      {dialog?.type === 'cancelPaid' && <CancelPaidModal order={dialog.order} onClose={closeDialog} />}
    </div>
  )
}

/** [[heading, orders]], newest day first. With `openFirst`, unfinished orders of any day lead. */
function groupByDay(orders, openFirst) {
  const groups = new Map()
  for (const order of orders) {
    const key = openFirst && OPEN_STATUSES.includes(order.status) ? 'open' : shopDay(order.created_at)
    groups.set(key, [...(groups.get(key) ?? []), order])
  }
  return [...groups].sort(([a], [b]) => (a === 'open' ? -1 : b === 'open' ? 1 : b.localeCompare(a)))
}
