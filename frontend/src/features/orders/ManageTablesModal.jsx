import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { apiErr } from '../../api/apiErr'
import { createTable, deleteTable, updateTable } from '../../api/tables'
import Button from '../../components/Button'
import IconButton from '../../components/IconButton'
import Input from '../../components/Input'
import Modal from '../../components/Modal'
import Notice from '../../components/Notice'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import { tableStatus } from './tableStatus'

function TableForm({ table, nextOrder, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [name, setName] = useState(table?.name ?? '')
  const [sortOrder, setSortOrder] = useState(table?.sort_order ?? nextOrder)
  const [active, setActive] = useState(table?.is_active ?? true)

  const saveMut = useMutation({
    mutationFn: (body) => (table ? updateTable(table.id, { ...body, is_active: active }) : createTable(body)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tables'] })
      onClose()
    },
    onError: () => {}, // shown in the form
  })

  return (
    <Modal open onClose={onClose} title={t(table ? 'tables.edit_table_modal' : 'tables.new_table_modal')} maxWidth="max-w-md">
      <form
        className="space-y-4"
        onSubmit={(e) => { e.preventDefault(); saveMut.mutate({ name: name.trim(), sort_order: Number(sortOrder) }) }}
      >
        <Notice tone="error">{saveMut.error && apiErr(saveMut.error, t)}</Notice>
        <Input label={t('tables.table_name')} value={name} onChange={(e) => setName(e.target.value)} required autoFocus maxLength={50} placeholder={t('tables.name_ph')} />
        <Input label={t('tables.sort_order')} type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
        {table && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-700">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-brand-600" />
            {t('tables.toggle_active')}
          </label>
        )}
        <div className="flex justify-end">
          <Button type="submit" disabled={saveMut.isPending}>{t(saveMut.isPending ? 'common.saving' : 'common.save')}</Button>
        </div>
      </form>
    </Modal>
  )
}

export default function ManageTablesModal({ tables, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const [editing, setEditing] = useState(null) // table | 'new'

  const deleteMut = useMutation({
    mutationFn: deleteTable,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tables'] }),
  })
  const remove = async (table) => {
    if (await confirm({ message: t('tables.delete_confirm', { name: table.name }), danger: true })) {
      deleteMut.mutate(table.id)
    }
  }

  return (
    <>
      <Modal open onClose={onClose} title={t('orders.manage_tables')}>
        <div className="space-y-2">
          <Button onClick={() => setEditing('new')}><Plus size={16} /> {t('tables.new_table')}</Button>
          <ul className="divide-y divide-border">
            {tables.map((table) => (
              <li key={table.id} className="flex items-center gap-1 py-1">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium text-slate-800">{table.name}</p>
                  <p className="text-xs text-muted">{t(`tables.status_${tableStatus(table)}`)}</p>
                </div>
                <IconButton icon={Pencil} label={`${t('common.edit')} ${table.name}`} onClick={() => setEditing(table)} />
                <IconButton icon={Trash2} tone="danger" label={`${t('common.delete')} ${table.name}`} disabled={deleteMut.isPending} onClick={() => remove(table)} />
              </li>
            ))}
          </ul>
        </div>
      </Modal>
      {editing && (
        <TableForm
          table={editing === 'new' ? null : editing}
          nextOrder={Math.max(0, ...tables.map((x) => x.sort_order + 1))}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
