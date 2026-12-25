import { formatTime } from '../../lib/dates'
import { currency } from '../../lib/money'
import { useT } from '../../i18n'
import Adjustments from './Adjustments'

/** One order inside a table's detail or bill. `badges` and `footer` are optional slots. */
export default function OrderSummary({ order, index, badges, footer }) {
  const { t } = useT()
  const discount = Number(order.discount_amount)
  return (
    <section className="overflow-hidden rounded-lg border border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2 text-xs font-medium text-muted">
        <span>{t('orders.order_n', { n: index + 1 })} · {formatTime(order.created_at)}</span>
        {badges}
      </div>
      <ul className="divide-y divide-slate-100 text-sm">
        {order.details.map((line, i) => (
          <li key={i} className="flex items-baseline gap-3 px-3 py-1.5">
            <div className="min-w-0 flex-1 break-words">
              {line.name}
              <Adjustments list={line.ingredient_adjustments} />
            </div>
            <span className="text-muted">×{line.qty}</span>
            <span className="whitespace-nowrap font-medium tabular-nums">{currency(line.subtotal)}</span>
          </li>
        ))}
        {discount > 0 && (
          <li className="flex justify-between px-3 py-1.5 text-amber-800">
            <span>{t('orders.discount_line')}</span>
            <span className="tabular-nums">−{currency(discount)}</span>
          </li>
        )}
      </ul>
      {order.note && (
        <p className="whitespace-pre-wrap break-words border-t border-amber-100 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t('orders.note_label')} {order.note}
        </p>
      )}
      {footer}
    </section>
  )
}
