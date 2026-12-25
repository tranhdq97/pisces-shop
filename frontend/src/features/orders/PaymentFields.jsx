import { Link } from 'react-router-dom'
import MoneyInput from '../../components/MoneyInput'
import Notice from '../../components/Notice'
import Segmented from '../../components/Segmented'
import { useT } from '../../i18n'
import { currency } from '../../lib/money'

/** `value`: { method: 'transfer' | 'cash' | 'mixed', cash } — see checkout.js. */
export default function PaymentFields({ value, onChange, total }) {
  const { t } = useT()
  const cash = Number(value.cash) || 0
  return (
    <div className="space-y-3">
      <Segmented
        label={t('tables.payment_method_label')}
        value={value.method}
        onChange={(method) => onChange({ method, cash: '' })}
        options={['transfer', 'cash', 'mixed'].map((m) => ({ value: m, label: t(`tables.payment_${m}`) }))}
      />
      {value.method === 'mixed' && (
        <>
          <MoneyInput
            label={t('tables.mixed_cash_label')}
            value={value.cash}
            onValueChange={(next) => onChange({ ...value, cash: next })}
            error={cash >= total && cash > 0 ? t('tables.mixed_cash_invalid') : undefined}
          />
          {cash > 0 && cash < total && (
            <p className="text-sm text-slate-600">
              {t('tables.mixed_transfer_part', { amount: currency(total - cash) })}
            </p>
          )}
        </>
      )}
    </div>
  )
}

/** Shown wherever money cannot be taken because the cashier has not opened a shift. */
export function ShiftClosedNotice() {
  const { t } = useT()
  return (
    <Notice tone="warning">
      {t('tables.no_open_shift')}{' '}
      <Link to="/cashier" className="font-semibold underline">{t('nav.cashier')}</Link>
    </Notice>
  )
}
