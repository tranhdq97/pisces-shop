import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Download, History, PackagePlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { deleteInventoryItem, getInventoryItems } from '../api/inventory'
import Button from '../components/Button'
import IconButton from '../components/IconButton'
import Input from '../components/Input'
import Modal from '../components/Modal'
import Spinner from '../components/Spinner'
import Table from '../components/Table'
import Tabs from '../components/Tabs'
import { isLow } from '../features/inventory/isLow'
import StockItemModal from '../features/inventory/StockItemModal'
import StockLog from '../features/inventory/StockLog'
import StockMoveModal from '../features/inventory/StockMoveModal'
import { useAuth } from '../hooks/useAuth'
import { useConfirm } from '../hooks/useConfirm'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'
import { shopToday } from '../lib/dates'
import { invalidateSales } from '../lib/invalidate'
import { currency } from '../lib/money'
import { formatQty } from '../lib/quantity'
import { searchable } from '../lib/text'
import { exportCsv } from '../utils/exportCsv'

function StockItems({ canEdit }) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const [search, setSearch] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)
  const [dialog, setDialog] = useState(null) // { kind: 'edit' | 'move' | 'history', item? }
  const close = () => setDialog(null)

  const { data: items = [], isLoading } = useQuery({ queryKey: ['inventory-items'], queryFn: getInventoryItems })
  const deleteMut = useMutation({ mutationFn: deleteInventoryItem, onSuccess: () => invalidateSales(qc) })
  const remove = async (item) => {
    if (await confirm({ message: t('inv.delete_confirm', { name: item.name }), danger: true })) deleteMut.mutate(item.id)
  }

  if (isLoading) return <Spinner />
  const lowCount = items.filter(isLow).length
  const query = searchable(search.trim())
  const visible = items.filter((i) => (!onlyLow || isLow(i)) && searchable(i.name).includes(query))

  const runExport = () => exportCsv(`inventory-${shopToday()}.csv`, items, [
    { key: 'name', label: t('common.name') },
    { key: 'unit', label: t('common.unit') },
    { key: 'current_quantity', label: t('inv.current_qty') },
    { key: 'low_stock_threshold', label: t('inv.col_threshold') },
    { key: 'default_unit_price', label: t('inv.col_default_price') },
    { key: 'supplier_name', label: t('inv.supplier_label') },
  ])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:w-64">
          <Input type="search" aria-label={t('inv.search')} placeholder={t('inv.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {(lowCount > 0 || onlyLow) && (
          <button
            type="button" aria-pressed={onlyLow} onClick={() => setOnlyLow((on) => !on)}
            className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 text-sm font-medium ${
              onlyLow ? 'border-amber-600 bg-amber-600 text-white' : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            <AlertTriangle size={16} /> {t('inv.low_stock_count', { n: lowCount })}
          </button>
        )}
        <div className="flex gap-2 sm:ml-auto">
          <Button variant="secondary" onClick={runExport} disabled={items.length === 0}><Download size={16} /> {t('common.export')}</Button>
          {canEdit && <Button onClick={() => setDialog({ kind: 'edit' })}><Plus size={16} /> {t('inv.new_item')}</Button>}
        </div>
      </div>

      <Table
        rows={visible}
        emptyText={t(items.length === 0 ? 'inv.no_items' : 'inv.no_match')}
        columns={[
          {
            key: 'name', label: t('common.name'),
            render: (i) => (
              <span className="flex items-center gap-2 font-medium">
                {i.name}
                {isLow(i) && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                    <AlertTriangle size={12} /> {t('inv.low_stock')}
                  </span>
                )}
              </span>
            ),
          },
          {
            key: 'quantity', label: t('inv.current_qty'), align: 'right',
            render: (i) => <span className={`font-semibold ${isLow(i) ? 'text-amber-700' : ''}`}>{formatQty(i.current_quantity)} {i.unit}</span>,
          },
          { key: 'threshold', label: t('inv.col_threshold'), align: 'right', render: (i) => (i.low_stock_threshold != null ? formatQty(i.low_stock_threshold) : '—') },
          { key: 'price', label: t('inv.col_default_price'), align: 'right', render: (i) => (i.default_unit_price != null ? currency(i.default_unit_price) : '—') },
          { key: 'supplier', label: t('inv.supplier_label'), render: (i) => i.supplier_name ?? '—' },
          {
            key: 'actions', label: '', align: 'right',
            render: (item) => (
              <>
                {canEdit && <IconButton icon={PackagePlus} tone="success" label={`${t('inv.add_entry')}: ${item.name}`} onClick={() => setDialog({ kind: 'move', item })} />}
                <IconButton icon={History} label={`${t('inv.history_btn')}: ${item.name}`} onClick={() => setDialog({ kind: 'history', item })} />
                {canEdit && (
                  <>
                    <IconButton icon={Pencil} label={`${t('common.edit')} ${item.name}`} onClick={() => setDialog({ kind: 'edit', item })} />
                    <IconButton icon={Trash2} tone="danger" label={`${t('common.delete')} ${item.name}`} onClick={() => remove(item)} />
                  </>
                )}
              </>
            ),
          },
        ]}
      />

      {dialog?.kind === 'edit' && <StockItemModal item={dialog.item} onClose={close} />}
      {dialog?.kind === 'move' && <StockMoveModal item={dialog.item} onClose={close} />}
      {dialog?.kind === 'history' && (
        <Modal open onClose={close} title={t('inv.history_modal', { name: dialog.item.name })} maxWidth="max-w-4xl">
          <StockLog item={dialog.item} canEdit={canEdit} />
        </Modal>
      )}
    </div>
  )
}

export default function Inventory() {
  const { t } = useT()
  usePageTitle(t('inv.title'))
  const canEdit = useAuth().can('inventory.edit')
  const [tab, setTab] = useState('items')
  return (
    <div className="space-y-4">
      <Tabs
        label={t('inv.title')} value={tab} onChange={setTab}
        tabs={[{ id: 'items', label: t('inv.tab_items') }, { id: 'log', label: t('inv.tab_log') }]}
      />
      {tab === 'items' ? <StockItems canEdit={canEdit} /> : <StockLog canEdit={canEdit} />}
    </div>
  )
}
