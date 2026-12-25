import Input from '../../components/Input'
import MoneyInput from '../../components/MoneyInput'
import Segmented from '../../components/Segmented'
import { useT } from '../../i18n'

/** `value`: { type: 'none' | 'percent' | 'fixed', value } — see checkout.js. */
export default function DiscountFields({ value, onChange }) {
  const { t } = useT()
  const setAmount = (amount) => onChange({ ...value, value: amount })
  return (
    <div className="space-y-2">
      <Segmented
        label={t('orders.discount_mode')}
        value={value.type}
        onChange={(type) => type !== value.type && onChange({ type, value: '' })}
        options={['none', 'percent', 'fixed'].map((type) => ({ value: type, label: t(`orders.discount_${type}`) }))}
      />
      {value.type === 'fixed' && (
        <MoneyInput
          aria-label={t('orders.discount_fixed')}
          value={value.value}
          onValueChange={setAmount}
          placeholder={t('orders.discount_value_ph_fixed')}
        />
      )}
      {value.type === 'percent' && (
        <Input
          type="number" inputMode="decimal" min={0} max={100} step="any"
          aria-label={t('orders.discount_percent')}
          value={value.value}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={t('orders.discount_value_ph_pct')}
        />
      )}
    </div>
  )
}
