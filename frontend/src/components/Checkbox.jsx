/** Checkbox with a label that is part of the 44px touch target. */
export default function Checkbox({ label, checked, onChange, disabled, className = '' }) {
  return (
    <label className={`flex min-h-11 items-center gap-3 text-sm text-slate-700 ${disabled ? 'opacity-60' : 'cursor-pointer'} ${className}`}>
      <input
        type="checkbox" checked={checked} disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-5 flex-shrink-0 accent-brand-600"
      />
      <span className="min-w-0 break-words">{label}</span>
    </label>
  )
}
