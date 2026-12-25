import Segmented from '../../components/Segmented'
import { useT } from '../../i18n'

export default function PriceTierToggle({ value, onChange }) {
  const { t } = useT()
  return (
    <Segmented
      label={t('orders.price_tier_label')}
      value={value}
      onChange={onChange}
      options={[
        { value: 'retail', label: t('users.price_tier_retail'), activeClass: 'border-slate-700 bg-slate-700 text-white' },
        { value: 'wholesale', label: t('users.price_tier_wholesale'), activeClass: 'border-purple-600 bg-purple-600 text-white' },
      ]}
    />
  )
}
