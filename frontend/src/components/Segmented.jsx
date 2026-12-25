/** One-of-many choice shown as pill buttons. `options`: [{ value, label, activeClass? }] */
export default function Segmented({ label, value, onChange, options, disabled }) {
  return (
    <div>
      {label && <p className="mb-2 text-sm font-medium text-slate-700">{label}</p>}
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(o.value)}
              className={`min-h-11 rounded-lg border px-4 text-sm font-medium transition-colors ${
                active
                  ? (o.activeClass ?? 'border-brand-600 bg-brand-600 text-white')
                  : 'border-border bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
