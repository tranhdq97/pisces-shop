import { Plus, Trash2 } from 'lucide-react'
import Button from '../../components/Button'
import IconButton from '../../components/IconButton'
import Input, { Select } from '../../components/Input'
import { useT } from '../../i18n'
import { emptyOption, isIncomplete, newSlot } from './slots'

function OptionRow({ option, stockItems, used, onChange, onRemove, showErrors }) {
  const { t } = useT()
  const set = (key) => (e) => onChange({ ...option, [key]: e.target.value })
  const unit = stockItems.find((s) => s.id === option.stock_item_id)?.unit
  const bad = showErrors && isIncomplete(option)
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="min-w-40 flex-1">
        <Select
          aria-label={t('recipes.stock_item')} value={option.stock_item_id} onChange={set('stock_item_id')}
          error={bad && !option.stock_item_id ? t('recipes.pick_ingredient') : undefined}
        >
          <option value="">{t('recipes.select_item')}</option>
          {stockItems.map((s) => (
            <option key={s.id} value={s.id} disabled={s.id !== option.stock_item_id && used.has(s.id)}>{s.name} ({s.unit})</option>
          ))}
        </Select>
      </div>
      <div className="w-28">
        <Input
          type="number" inputMode="decimal" min="0" step="any"
          aria-label={t('recipes.qty')} placeholder={unit ?? t('recipes.qty')}
          value={option.quantity} onChange={set('quantity')}
          error={bad && !(Number(option.quantity) > 0) ? t('recipes.enter_qty') : undefined}
        />
      </div>
      <div className="min-w-32 flex-1">
        <Input aria-label={t('recipes.notes')} placeholder={t('recipes.notes')} value={option.notes} onChange={set('notes')} />
      </div>
      <IconButton icon={Trash2} tone="danger" label={t('common.delete')} onClick={onRemove} />
    </div>
  )
}

export default function IngredientsEditor({ slots, onChange, stockItems, showErrors }) {
  const { t } = useT()
  const used = new Set(slots.flatMap((s) => s.options.map((o) => o.stock_item_id)).filter(Boolean))
  const setOptions = (slot, options) =>
    onChange(options.length ? slots.map((s) => (s === slot ? { ...s, options } : s)) : slots.filter((s) => s !== slot))

  return (
    <div className="space-y-3">
      {slots.length === 0 && <p className="py-4 text-center text-sm text-muted">{t('recipes.no_ingredients')}</p>}
      {slots.map((slot) => (
        <div key={slot._key} className="space-y-2 rounded-lg border border-border p-3">
          {slot.options.map((option, i) => (
            <div key={option._key} className="space-y-2">
              {i > 0 && <p className="text-xs font-semibold text-amber-800">{t('recipes.or_badge')}</p>}
              <OptionRow
                option={option} stockItems={stockItems} used={used} showErrors={showErrors}
                onChange={(next) => setOptions(slot, slot.options.map((o) => (o === option ? next : o)))}
                onRemove={() => setOptions(slot, slot.options.filter((o) => o !== option))}
              />
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setOptions(slot, [...slot.options, { ...emptyOption(), quantity: slot.options[0].quantity }])}>
            <Plus size={14} /> {t('recipes.add_or_alternative')}
          </Button>
          {slot.options.length > 1 && <p className="text-xs text-muted">{t('recipes.or_hint')}</p>}
        </div>
      ))}
      <Button variant="secondary" onClick={() => onChange([...slots, newSlot()])}><Plus size={16} /> {t('recipes.add_ingredient')}</Button>
    </div>
  )
}
