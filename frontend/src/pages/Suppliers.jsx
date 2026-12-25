import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { createSupplier, deleteSupplier, getSuppliers, updateSupplier } from '../api/suppliers'
import Button from '../components/Button'
import FormModal from '../components/FormModal'
import IconButton from '../components/IconButton'
import Input, { Textarea } from '../components/Input'
import Spinner from '../components/Spinner'
import Table from '../components/Table'
import { useAuth } from '../hooks/useAuth'
import { useConfirm } from '../hooks/useConfirm'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'
import { noToast } from '../lib/noToast'

const KEY = ['suppliers']

function SupplierModal({ supplier, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [name, setName] = useState(supplier?.name ?? '')
  const [phone, setPhone] = useState(supplier?.phone ?? '')
  const [notes, setNotes] = useState(supplier?.notes ?? '')
  const saveMut = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), phone: phone.trim() || null, notes: notes.trim() || null }
      return supplier ? updateSupplier(supplier.id, body) : createSupplier(body)
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: KEY }); onClose() },
    onError: noToast,
  })
  return (
    <FormModal
      title={t(supplier ? 'suppliers.edit_modal' : 'suppliers.new_modal')}
      onClose={onClose} onSubmit={saveMut.mutate} mutation={saveMut} disabled={!name.trim()}
    >
      <Input label={t('suppliers.name_label')} value={name} onChange={(e) => setName(e.target.value)} required autoFocus maxLength={100} />
      <Input label={t('suppliers.phone_label')} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
      <Textarea label={t('suppliers.notes_label')} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
    </FormModal>
  )
}

export default function Suppliers() {
  const { t } = useT()
  usePageTitle(t('suppliers.title'))
  const canEdit = useAuth().can('inventory.edit')
  const qc = useQueryClient()
  const confirm = useConfirm()
  const [editing, setEditing] = useState(null) // supplier | 'new'

  const { data: suppliers = [], isLoading } = useQuery({ queryKey: KEY, queryFn: getSuppliers })
  const deleteMut = useMutation({
    mutationFn: deleteSupplier,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
  const remove = async (supplier) => {
    if (await confirm({ message: t('suppliers.delete_confirm', { name: supplier.name }), danger: true })) deleteMut.mutate(supplier.id)
  }

  if (isLoading) return <Spinner />
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{t('suppliers.count', { n: suppliers.length })}</p>
        {canEdit && <Button onClick={() => setEditing('new')}><Plus size={16} /> {t('suppliers.new_btn')}</Button>}
      </div>
      <Table
        rows={suppliers}
        emptyText={t('suppliers.no_items')}
        columns={[
          { key: 'name', label: t('suppliers.col_name'), render: (s) => <span className="font-medium">{s.name}</span> },
          {
            key: 'phone', label: t('suppliers.col_phone'),
            render: (s) => (s.phone ? <a href={`tel:${s.phone}`} className="text-brand-600 underline">{s.phone}</a> : '—'),
          },
          { key: 'notes', label: t('suppliers.col_notes'), wrap: true, render: (s) => s.notes || '—' },
          ...(canEdit ? [{
            key: 'actions', label: '', align: 'right',
            render: (s) => (
              <>
                <IconButton icon={Pencil} label={`${t('common.edit')} ${s.name}`} onClick={() => setEditing(s)} />
                <IconButton icon={Trash2} tone="danger" label={`${t('common.delete')} ${s.name}`} onClick={() => remove(s)} />
              </>
            ),
          }] : []),
        ]}
      />
      {editing && <SupplierModal supplier={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
