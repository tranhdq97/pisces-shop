import { useT } from '../../i18n'
import { formatQty } from '../../lib/quantity'

/** Read-only recipe for people who may not edit it. */
export default function RecipeView({ recipe }) {
  const { t } = useT()
  const { ingredients, steps } = recipe
  return (
    <div className="space-y-5 text-sm">
      <section>
        <h3 className="mb-2 font-semibold text-slate-800">{t('recipes.tab_ingredients')}</h3>
        {ingredients.length === 0 ? <p className="text-muted">{t('recipes.none')}</p> : (
          <ul className="divide-y divide-border">
            {ingredients.map((line, i) => (
              <li key={line.id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0 break-words">
                  {line.substitute_group != null && ingredients[i - 1]?.substitute_group === line.substitute_group && (
                    <span className="mr-2 text-xs font-semibold text-amber-800">{t('recipes.or_badge')}</span>
                  )}
                  {line.stock_item_name}
                  {line.notes && <span className="text-muted"> · {line.notes}</span>}
                </span>
                <span className="flex-shrink-0 tabular-nums">{formatQty(line.quantity)} {line.stock_item_unit}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 className="mb-2 font-semibold text-slate-800">{t('recipes.tab_steps')}</h3>
        {steps.length === 0 ? <p className="text-muted">{t('recipes.none')}</p> : (
          <ol className="list-decimal space-y-2 pl-5">
            {steps.map((step) => <li key={step.id} className="whitespace-pre-line break-words">{step.description}</li>)}
          </ol>
        )}
      </section>
    </div>
  )
}
