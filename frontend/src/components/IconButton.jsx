/** Icon-only button with a 44px touch target. `label` is required: it is the accessible name and tooltip. */
const tones = {
  default: 'text-slate-400 hover:bg-slate-100 hover:text-slate-700',
  danger: 'text-slate-400 hover:bg-red-50 hover:text-red-600',
  success: 'text-emerald-600 hover:bg-emerald-50',
}

export default function IconButton({ icon: Icon, label, tone = 'default', size = 16, className = '', ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${tones[tone]} ${className}`}
      {...props}
    >
      <Icon size={size} />
    </button>
  )
}
