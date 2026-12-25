import { useT } from '../i18n'
import { shopToday } from '../lib/dates'
import Button from './Button'
import Input from './Input'

/** From/to pickers with a "today" shortcut. `value`: { from, to } day strings; `onChange` gets the same shape. */
export default function DateRange({ value, onChange }) {
  const { t } = useT()
  const today = shopToday()
  const isToday = value.from === today && value.to === today
  // An emptied date field would mean "all history": keep the last valid day instead.
  const set = (key) => (e) => e.target.value && onChange({ ...value, [key]: e.target.value })
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Input label={t('common.from')} type="date" value={value.from} max={value.to} onChange={set('from')} />
      <Input label={t('common.to')} type="date" value={value.to} min={value.from} onChange={set('to')} />
      {!isToday && <Button variant="ghost" onClick={() => onChange({ from: today, to: today })}>{t('common.today')}</Button>}
    </div>
  )
}
