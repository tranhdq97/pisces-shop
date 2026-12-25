/** Inline message box. Renders nothing without children, so `<Notice tone="error">{error}</Notice>` is enough. */
const tones = {
  error: 'border-red-200 bg-red-50 text-red-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  info: 'border-border bg-slate-50 text-slate-600',
}

export default function Notice({ tone = 'info', className = '', children }) {
  if (!children) return null
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={`whitespace-pre-line rounded-lg border px-4 py-3 text-sm leading-relaxed ${tones[tone]} ${className}`}
    >
      {children}
    </div>
  )
}
