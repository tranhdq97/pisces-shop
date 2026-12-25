import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { addItemEntry } from '../../api/inventory'
import FormModal from '../../components/FormModal'
import Input from '../../components/Input'
import MoneyInput from '../../components/MoneyInput'
import Segmented from '../../components/Segmented'
import { useT } from '../../i18n'
import { invalidateSales } from '../../lib/invalidate'
import { currency } from '../../lib/money'
import { noToast } from '../../lib/noToast'
import { formatQty } from '../../lib/quantity'

/** Record stock coming in, or going out other than through an order (waste, own use, recount). */
export default function StockMoveModal({ item, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [direction, setDirection] = useState('in')
  const [quantity, setQuantity] = useState('')
  const [unitPrice, setUnitPrice] = useState(item.default_unit_price ?? '')
  const [note, setNote] = useState('')

  const incoming = direction === 'in'
  const amount = Number(quantity)
  const after = Number(item.current_quantity) + (incoming ? amount : -amount)
  const saveMut = useMutation({
    mutationFn: () => addItemEntry(item.id, {
      quantity: incoming ? amount : -amount,
      unit_price: unitPrice === '' ? null : Number(unitPrice),
      note: note.trim() || null,
    }),
    onSuccess: () => { invalidateSales(qc); onClose() },
    onError: noToast,
  })

  return (
    <FormModal
      title={t('inv.add_entry_modal', { name: item.name })}
      onClose={onClose} onSubmit={saveMut.mutate} mutation={saveMut} disabled={!(amount > 0) || after < 0}
    >
      <Segmented
        label={t('inv.direction')} value={direction} onChange={setDirection}
        options={[{ value: 'in', label: t('inv.direction_in') }, { value: 'out', label: t('inv.direction_out') }]}
      />
      <Input
        label={`${t('inv.col_qty')} (${item.unit})`} type="number" inputMode="decimal" min="0" step="any" required autoFocus
        value={quantity} onChange={(e) => setQuantity(e.target.value)}
        error={after < 0 ? t('inv.not_enough', { n: formatQty(item.current_quantity), unit: item.unit }) : undefined}
      />
      {incoming && (
        <MoneyInput label={t('inv.entry_unit_price')} placeholder="0" value={unitPrice} onValueChange={setUnitPrice} />
      )}
      <Input label={t('inv.entry_note')} value={note} onChange={(e) => setNote(e.target.value)} placeholder={incoming ? t('inv.entry_note_ph') : ''} />
      <dl className="space-y-1 rounded-lg bg-slate-50 px-4 py-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted">{t('inv.current_qty')}</dt>
          <dd className="tabular-nums">{formatQty(item.current_quantity)} {item.unit}</dd>
        </div>
        <div className="flex justify-between font-semibold">
          <dt>{t('inv.after_qty')}</dt>
          <dd className="tabular-nums">{formatQty(after)} {item.unit}</dd>
        </div>
        {incoming && amount > 0 && Number(unitPrice) > 0 && (
          <div className="flex justify-between">
            <dt className="text-muted">{t('inv.col_total_cost')}</dt>
            <dd className="tabular-nums">{currency(amount * Number(unitPrice))}</dd>
          </div>
        )}
      </dl>
    </FormModal>
  )
}
