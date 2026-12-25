import { useQuery } from '@tanstack/react-query'
import { getRecipeCost } from '../../api/recipes'
import Spinner from '../../components/Spinner'
import Table from '../../components/Table'
import { useT } from '../../i18n'
import { currency } from '../../lib/money'
import { formatQty } from '../../lib/quantity'

const marginColor = (pct) => (pct >= 40 ? 'text-emerald-700' : pct >= 20 ? 'text-amber-700' : 'text-red-600')

/** Cost and margin of the recipe as last saved. */
export default function RecipeCost({ menuItemId }) {
  const { t } = useT()
  const { data: cost, isLoading } = useQuery({
    queryKey: ['recipe-cost', menuItemId],
    queryFn: () => getRecipeCost(menuItemId),
    staleTime: 0, // follows every purchase price
  })
  if (isLoading) return <Spinner />
  if (!cost || cost.ingredients.length === 0) return <p className="py-4 text-center text-sm text-muted">{t('recipes.none')}</p>
  return (
    <div className="space-y-3">
      <Table
        rows={cost.ingredients.map((line) => ({ ...line, id: line.stock_item_id }))}
        columns={[
          {
            key: 'name', label: t('common.name'), wrap: true,
            render: (l) => (
              <>
                {l.stock_item_name}
                {l.is_substitute && <span className="ml-2 text-xs font-medium text-amber-800">{t('recipes.or_badge')} {l.priority + 1}</span>}
              </>
            ),
          },
          { key: 'qty', label: t('recipes.qty'), align: 'right', render: (l) => `${formatQty(l.recipe_quantity)} ${l.stock_item_unit}` },
          { key: 'price', label: t('recipes.cost_per_unit'), align: 'right', render: (l) => (l.last_unit_price != null ? currency(l.last_unit_price) : '—') },
          { key: 'cost', label: t('recipes.cost_label'), align: 'right', render: (l) => (l.line_cost != null ? currency(l.line_cost) : '—') },
        ]}
      />
      <dl className="space-y-1.5 rounded-lg border border-border bg-slate-50 px-4 py-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted">{t('recipes.cost_label')}</dt>
          <dd className="font-semibold tabular-nums">{cost.total_cost != null ? currency(cost.total_cost) : '—'}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">{t('recipes.selling_price')}</dt>
          <dd className="font-semibold tabular-nums">{currency(cost.selling_price)}</dd>
        </div>
        <div className="flex justify-between border-t border-border pt-1.5">
          <dt className="font-semibold">{t('recipes.margin_label')}</dt>
          <dd className={`text-base font-bold tabular-nums ${cost.margin_pct != null ? marginColor(cost.margin_pct) : 'text-muted'}`}>
            {cost.margin_pct != null ? `${cost.margin_pct.toFixed(1)}%` : '—'}
          </dd>
        </div>
      </dl>
      <p className="text-xs text-muted">{t(cost.total_cost == null ? 'recipes.cost_missing' : 'recipes.cost_note')}</p>
    </div>
  )
}
