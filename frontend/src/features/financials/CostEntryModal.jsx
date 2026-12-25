import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiErr } from '../../api/apiErr'
import { createEntry } from '../../api/financials'
import Button from '../../components/Button'
import Input, { Select } from '../../components/Input'
import Modal from '../../components/Modal'
import MoneyInput from '../../components/MoneyInput'
import Notice from '../../components/Notice'
import { useT } from '../../i18n'
import { shopToday } from '../../lib/dates'
import { currency } from '../../lib/money'
import { invalidateCosts } from './invalidateCosts'

/** Today when the open month is the current one, else the first of that month. */
function defaultDate(year, month) {
  const prefix = `${year}-${String(month).padStart(2, '0')}`
  const today = shopToday()
  return today.startsWith(prefix) ? today : `${prefix}-01`
}

export default function CostEntryModal({ year, month, templates, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [templateId, setTemplateId] = useState('')
  const [name, setName] = useState('')
  const [unitAmount, setUnitAmount] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [date, setDate] = useState(() => defaultDate(year, month))
  const [note, setNote] = useState('')
  const total = Math.round(Number(unitAmount) * Number(quantity)) || 0

  const saveMut = useMutation({
    mutationFn: () => createEntry(year, month, {
      template_id: templateId || null,
      name: name.trim(),
      amount: total,
      quantity: Number(quantity),
      note: note.trim() || null,
      entry_date: date || null,
    }),
    onSuccess: () => { invalidateCosts(qc); onClose() },
    onError: () => {}, // shown in the form
  })

  const pickTemplate = (id) => {
    const template = templates.find((x) => x.id === id)
    setTemplateId(id)
    setName(template?.name ?? '')
    if (template?.default_amount != null) setUnitAmount(Number(template.default_amount))
  }

  return (
    <Modal open onClose={onClose} title={t('fin.add_cost_title')}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); saveMut.mutate() }}>
        {templates.length > 0 && (
          <Select label={t('fin.template_select_label')} value={templateId} onChange={(e) => pickTemplate(e.target.value)}>
            <option value="">{t('fin.template_custom')}</option>
            {templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </Select>
        )}
        <Input label={t('fin.col_name')} value={name} onChange={(e) => setName(e.target.value)} required />
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <MoneyInput label={t('fin.unit_amount_label')} value={unitAmount} onValueChange={setUnitAmount} required />
          <Input label={t('fin.col_quantity')} type="number" inputMode="numeric" min={1} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
        </div>
        {total > 0 && <p className="text-sm tabular-nums text-muted">{t('fin.line_total_preview', { amount: currency(total) })}</p>}
        <Input label={t('fin.entry_date_label')} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Input label={t('fin.col_note')} placeholder={t('fin.note_ph')} value={note} onChange={(e) => setNote(e.target.value)} />
        <Notice tone="error">{saveMut.error && apiErr(saveMut.error, t)}</Notice>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={!name.trim() || total <= 0 || saveMut.isPending}>
            {t(saveMut.isPending ? 'common.saving' : 'common.save')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
