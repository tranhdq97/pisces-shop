import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { deleteEntry, getAllEntries, getItemEntries } from '../../api/inventory'
import DateRange from '../../components/DateRange'
import IconButton from '../../components/IconButton'
import Spinner from '../../components/Spinner'
import Table from '../../components/Table'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import { formatDayHeading, formatTime, shopDay, shopToday } from '../../lib/dates'
import { invalidateSales } from '../../lib/invalidate'
import { currency } from '../../lib/money'
import { formatQty } from '../../lib/quantity'

/** Movements made by orders: they carry an English note and follow the order, so staff cannot delete them. */
const isFromOrder = (entry) => entry.created_by === 'system'

function noteText(entry, t) {
  const [, action, id] = (isFromOrder(entry) && entry.note?.match(/^Order (reserve|restore) #(\w+)$/)) || []
  if (!action) return entry.note || '—'
  return t(action === 'reserve' ? 'inv.used_by_order' : 'inv.returned_by_order', { id })
}

/** Stock movements of one ingredient, or of all when `item` is omitted, grouped by day. */
export default function StockLog({ item, canEdit }) {
  const { t, lang } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const [range, setRange] = useState(() => ({ from: shopToday(), to: shopToday() }))
  const params = { date_from: range.from, date_to: range.to }

  const { data: entries = [], isLoading } = useQuery({
    queryKey: item ? ['inventory-entries', item.id, range] : ['inventory-log', range],
    queryFn: () => (item ? getItemEntries(item.id, params) : getAllEntries(params)),
  })
  const deleteMut = useMutation({ mutationFn: deleteEntry, onSuccess: () => invalidateSales(qc) })
  const remove = async (entry) => {
    if (await confirm({ message: t('inv.delete_entry_confirm'), danger: true })) deleteMut.mutate(entry.id)
  }

  const oneDay = range.from === range.to
  const columns = [
    { key: 'when', label: t('inv.col_when'), render: (e) => formatTime(e.created_at) },
    ...(item ? [] : [{ key: 'item', label: t('inv.col_item'), render: (e) => <span className="font-medium">{e.item_name}</span> }]),
    {
      key: 'quantity', label: t('inv.col_qty'), align: 'right',
      render: (e) => (
        <span className={`font-semibold ${e.quantity > 0 ? 'text-emerald-700' : 'text-red-600'}`}>
          {e.quantity > 0 ? '+' : ''}{formatQty(e.quantity)} {item?.unit ?? e.item_unit}
        </span>
      ),
    },
    { key: 'unit_price', label: t('inv.col_unit_price'), align: 'right', render: (e) => (e.unit_price != null ? currency(e.unit_price) : '—') },
    { key: 'total_cost', label: t('inv.col_total_cost'), align: 'right', render: (e) => (e.total_cost != null ? currency(e.total_cost) : '—') },
    { key: 'note', label: t('inv.col_note'), wrap: true, render: (e) => noteText(e, t) },
    { key: 'supplier', label: t('inv.col_supplier'), render: (e) => e.supplier_name ?? '—' },
    { key: 'who', label: t('inv.col_who'), render: (e) => (isFromOrder(e) ? t('inv.system') : e.created_by ?? '—') },
    ...(canEdit ? [{
      key: 'actions', label: '', align: 'right',
      render: (e) => !isFromOrder(e) && <IconButton icon={Trash2} tone="danger" label={t('common.delete')} disabled={deleteMut.isPending} onClick={() => remove(e)} />,
    }] : []),
  ]

  const days = {} // day → entries; the API sorts newest first
  for (const entry of entries) (days[shopDay(entry.created_at)] ??= []).push(entry)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <DateRange value={range} onChange={setRange} />
        {!isLoading && <p className="text-sm text-muted">{t('inv.log_count', { n: entries.length })}</p>}
      </div>
      {isLoading ? <Spinner /> : oneDay || entries.length === 0 ? (
        <Table rows={entries} columns={columns} emptyText={t('inv.no_entries')} />
      ) : (
        Object.entries(days).map(([day, rows]) => (
          <section key={day} className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-600 first-letter:uppercase">{formatDayHeading(day, lang)}</h3>
            <Table rows={rows} columns={columns} />
          </section>
        ))
      )}
    </div>
  )
}
