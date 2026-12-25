import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import Card from './Card'

/** Card whose body folds away. `action` sits next to the title and stays visible. */
export default function CollapsibleSection({ title, icon: Icon, action, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen)
  const bodyId = useId()
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 pr-3">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-2 px-4 text-left text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
        >
          {Icon && <Icon size={16} className="flex-shrink-0 text-brand-600" />}
          <span className="min-w-0 flex-1">{title}</span>
          <ChevronDown size={16} className={`flex-shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {action}
      </div>
      {open && <div id={bodyId} className="space-y-3 border-t border-border p-4">{children}</div>}
    </Card>
  )
}
