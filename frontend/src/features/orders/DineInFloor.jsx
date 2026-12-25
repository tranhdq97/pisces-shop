import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Clock, Settings } from 'lucide-react'
import { getTables } from '../../api/tables'
import Button from '../../components/Button'
import Spinner from '../../components/Spinner'
import { useAuth } from '../../hooks/useAuth'
import { useT } from '../../i18n'
import { timeAgo } from '../../lib/dates'
import BillModal from './BillModal'
import ManageTablesModal from './ManageTablesModal'
import { ShiftClosedNotice } from './PaymentFields'
import TableDetailModal from './TableDetailModal'
import { tableStatus } from './tableStatus'
import { useOpenShift } from './useMenu'

const STYLES = {
  free: ['border-emerald-200 bg-emerald-50', 'bg-emerald-100 text-emerald-800'],
  occupied: ['border-amber-300 bg-amber-50', 'bg-amber-100 text-amber-900'],
  needs_clearing: ['border-orange-300 bg-orange-50', 'bg-orange-100 text-orange-800'],
  closed: ['border-slate-200 bg-slate-50 opacity-60', 'bg-slate-200 text-slate-600'],
}

function TableTile({ table, onOpen }) {
  const { t } = useT()
  const status = tableStatus(table)
  const [card, badge] = STYLES[status]
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-xl border-2 p-3 text-center transition-shadow hover:shadow-md ${card}`}
    >
      <span className="w-full break-words text-lg font-bold leading-tight text-slate-800">{table.name}</span>
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge}`}>{t(`tables.status_${status}`)}</span>
      {table.active_order_count > 0 && (
        <span className="text-xs text-amber-900">
          {t('tables.n_orders', { n: table.active_order_count })} · {t('tables.n_items', { n: table.total_items })}
          {table.occupied_since && (
            <span className="mt-0.5 flex items-center justify-center gap-1">
              <Clock size={12} /> {timeAgo(table.occupied_since, t)}
            </span>
          )}
        </span>
      )}
    </button>
  )
}

/** Table map; tapping a table opens its orders, and from there its bill. */
export default function DineInFloor({ onNewOrder, onEditOrder }) {
  const { t } = useT()
  const { can } = useAuth()
  const canPay = can('tables.pay')
  const [openId, setOpenId] = useState(null)
  const [billing, setBilling] = useState(false)
  const [managing, setManaging] = useState(false)

  const { data: tables = [], isLoading } = useQuery({
    queryKey: ['tables'], queryFn: getTables, refetchInterval: 15_000,
  })
  const { shiftOpen, isLoading: shiftLoading } = useOpenShift({ enabled: canPay })
  const open = tables.find((x) => x.id === openId)
  const close = () => { setOpenId(null); setBilling(false) }

  if (isLoading) return <Spinner />
  return (
    <section className="space-y-4">
      {canPay && !shiftLoading && !shiftOpen && <ShiftClosedNotice />}
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{t('tables.count', { n: tables.length })}</p>
        {can('tables.edit') && (
          <Button size="sm" variant="secondary" onClick={() => setManaging(true)}>
            <Settings size={16} /> {t('orders.manage_tables')}
          </Button>
        )}
      </div>

      {tables.length === 0 && <p className="py-16 text-center text-sm text-muted">{t('tables.no_tables')}</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
        {tables.map((table) => <TableTile key={table.id} table={table} onOpen={() => setOpenId(table.id)} />)}
      </div>

      {open && !billing && (
        <TableDetailModal
          table={open} shiftOpen={shiftOpen} onClose={close}
          onNewOrder={() => { close(); onNewOrder(open.id) }}
          onEditOrder={onEditOrder}
          onBill={() => setBilling(true)}
        />
      )}
      {open && billing && <BillModal table={open} shiftOpen={shiftOpen} onClose={close} />}
      {managing && <ManageTablesModal tables={tables} onClose={() => setManaging(false)} />}
    </section>
  )
}
