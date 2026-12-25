import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createInventoryItem, updateInventoryItem } from '../../api/inventory'
import { getSuppliers } from '../../api/suppliers'
import FormModal from '../../components/FormModal'
import Input, { Select, Textarea } from '../../components/Input'
import MoneyInput from '../../components/MoneyInput'
import { useT } from '../../i18n'
import { invalidateSales } from '../../lib/invalidate'
import { noToast } from '../../lib/noToast'

const numberOrNull = (value) => (value === '' ? null : Number(value))

export default function StockItemModal({ item, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [form, setForm] = useState({
    name: item?.name ?? '',
    unit: item?.unit ?? '',
    low_stock_threshold: item?.low_stock_threshold ?? '',
    default_unit_price: item?.default_unit_price ?? '',
    notes: item?.notes ?? '',
    supplier_id: item?.supplier_id ?? '',
  })
  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) })

  const { data: suppliers = [] } = useQuery({ queryKey: ['suppliers'], queryFn: getSuppliers })
  const saveMut = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name.trim(),
        unit: form.unit.trim(),
        low_stock_threshold: numberOrNull(form.low_stock_threshold),
        default_unit_price: numberOrNull(form.default_unit_price),
        notes: form.notes.trim() || null,
        supplier_id: form.supplier_id || null,
      }
      return item ? updateInventoryItem(item.id, body) : createInventoryItem(body)
    },
    onSuccess: () => { invalidateSales(qc); onClose() },
    onError: noToast,
  })

  return (
    <FormModal
      title={t(item ? 'inv.edit_item_modal' : 'inv.new_item_modal')}
      onClose={onClose} onSubmit={saveMut.mutate} mutation={saveMut}
      disabled={!form.name.trim() || !form.unit.trim()}
    >
      <Input label={t('inv.item_name')} {...field('name')} required autoFocus maxLength={100} />
      <Input label={t('inv.unit')} {...field('unit')} required maxLength={30} placeholder="kg" />
      <Input label={t('inv.threshold')} type="number" inputMode="decimal" min="0" step="any" {...field('low_stock_threshold')} />
      <MoneyInput
        label={t('inv.default_unit_price')} placeholder="0" value={form.default_unit_price}
        onValueChange={(n) => setForm((f) => ({ ...f, default_unit_price: n }))}
      />
      {suppliers.length > 0 && (
        <Select label={t('inv.supplier_opt')} {...field('supplier_id')}>
          <option value="">—</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      )}
      <Textarea label={t('inv.notes')} rows={2} {...field('notes')} />
    </FormModal>
  )
}
