import { Minus, Plus } from 'lucide-react'
import { useT } from '../i18n'

const button =
  'flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-border bg-white text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30'

/** − value + with 44px targets. `name` is what is being counted, for screen readers. */
export default function Stepper({ name, value, onStep, canDecrease = true, canIncrease = true }) {
  const { t } = useT()
  return (
    <div className="flex items-center gap-1">
      <button type="button" className={button} disabled={!canDecrease} onClick={() => onStep(-1)}
        aria-label={t('common.decrease', { name })}>
        <Minus size={16} />
      </button>
      <span className="min-w-9 text-center text-sm font-semibold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className={button} disabled={!canIncrease} onClick={() => onStep(1)}
        aria-label={t('common.increase', { name })}>
        <Plus size={16} />
      </button>
    </div>
  )
}
