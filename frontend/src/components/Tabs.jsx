/** Underlined page tabs. `tabs`: [{ id, label, icon?, badge? }]; the page renders the active panel itself. */
export default function Tabs({ label, value, onChange, tabs }) {
  return (
    <div role="tablist" aria-label={label} className="flex overflow-x-auto border-b border-border">
      {tabs.map(({ id, label: text, icon: Icon, badge }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className={`flex min-h-11 flex-shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 text-sm font-medium transition-colors ${
            value === id ? 'border-brand-600 text-brand-600' : 'border-transparent text-muted hover:text-slate-800'
          }`}
        >
          {Icon && <Icon size={16} />}
          {text}
          {badge > 0 && <span className="rounded-full bg-red-500 px-1.5 text-xs font-semibold text-white">{badge}</span>}
        </button>
      ))}
    </div>
  )
}
