import { useT } from '../../i18n'
import { currency } from '../../lib/money'

/** Subtotal and discount (only when there is one), then the amount to pay. */
export default function TotalLine({ subtotal, discount, total }) {
  const { t } = useT()
  return (
    <div className="min-w-0 text-sm tabular-nums">
      {discount > 0 && (
        <p className="text-muted">
          {t('orders.subtotal')} {currency(subtotal)}{' '}
          <span className="whitespace-nowrap text-amber-800">−{currency(discount)}</span>
        </p>
      )}
      <p className="font-bold text-slate-800">{t('orders.total')} {currency(total)}</p>
    </div>
  )
}
