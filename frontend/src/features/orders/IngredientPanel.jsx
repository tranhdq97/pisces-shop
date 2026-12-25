import { useQuery } from '@tanstack/react-query'
import { getRecipe } from '../../api/recipes'
import Stepper from '../../components/Stepper'
import { useT } from '../../i18n'
import { withAdjustment } from './cart'
import { formatQty } from '../../lib/quantity'

const stepFor = (quantity) => (quantity >= 10 ? 1 : quantity >= 1 ? 0.1 : 0.01)

/** More or less of each ingredient for one dish on the order. */
export default function IngredientPanel({ item, line, setCart }) {
  const { t } = useT()
  const { data: recipe, isLoading } = useQuery({
    queryKey: ['recipe', item.id],
    queryFn: () => getRecipe(item.id),
  })

  if (isLoading) return <p className="px-3 py-2 text-sm text-muted">{t('orders.ingredients_loading')}</p>
  const ingredients = recipe?.ingredients ?? []
  if (ingredients.length === 0) {
    return <p className="px-3 py-2 text-sm text-muted">{t('orders.no_recipe_ingredients')}</p>
  }

  const adjustable = ingredients.filter((i) => i.substitute_group == null)
  const groupIds = [...new Set(ingredients.map((i) => i.substitute_group).filter((g) => g != null))]
  const substitutes = groupIds.map((g) => ingredients.filter((i) => i.substitute_group === g))

  return (
    <div className="mb-2 space-y-1 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2">
      <p className="text-sm font-medium text-amber-900">{t('orders.customize_ingredients', { name: item.name })}</p>
      {adjustable.map((ing) => {
        const base = Number(ing.quantity)
        const current = line.adjustments?.[ing.stock_item_id] ?? base
        const change = (dir) => {
          const next = Math.max(0, Math.round((current + dir * stepFor(base)) * 1000) / 1000)
          setCart((cart) => withAdjustment(cart, item.id, ing.stock_item_id, next, base))
        }
        return (
          <div key={ing.stock_item_id} className="flex items-center justify-between gap-2 text-sm">
            <span className={`min-w-0 break-words ${current === base ? 'text-slate-600' : 'font-medium text-amber-900'}`}>
              {ing.stock_item_name} <span className="text-muted">({ing.stock_item_unit})</span>
            </span>
            <Stepper name={ing.stock_item_name} value={formatQty(current)} onStep={change} canDecrease={current > 0} />
          </div>
        )
      })}
      {substitutes.map((options) => (
        <div key={options[0].substitute_group} className="border-l-2 border-amber-300 pl-2 text-xs text-slate-600">
          <p className="font-medium text-amber-800">{t('orders.or_substitutes_label')}</p>
          <p>
            {[...options]
              .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
              .map((o) => o.stock_item_name)
              .join(` ${t('recipes.or_badge')} `)}
          </p>
          <p className="text-muted">{t('orders.or_substitutes_hint')}</p>
        </div>
      ))}
    </div>
  )
}
