import { useT } from '../../i18n'
import { formatQty } from '../../lib/quantity'

/** Ingredient changes the kitchen must follow, one per line. */
export default function Adjustments({ list, className = 'text-xs' }) {
  const { t } = useT()
  if (!list?.length) return null
  return (
    <ul className={`text-amber-800 ${className}`}>
      {list.map((a) => (
        <li key={a.stock_item_id}>
          {a.stock_item_name}: {formatQty(a.quantity)} {a.stock_item_unit}{' '}
          <span className="opacity-80">({t('orders.ingredient_was', { n: formatQty(a.recipe_quantity) })})</span>
        </li>
      ))}
    </ul>
  )
}
