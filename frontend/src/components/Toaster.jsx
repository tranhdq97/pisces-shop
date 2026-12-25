import { useSyncExternalStore } from 'react'
import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import { useT } from '../i18n'
import { apiErr } from '../api/apiErr'
import { dismiss, toastStore } from '../lib/toast'

export default function Toaster() {
  const { t } = useT()
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.getSnapshot)
  return (
    <div
      aria-live="polite"
      className="fixed inset-x-4 bottom-4 z-[60] flex flex-col items-center gap-2 pointer-events-none sm:left-auto sm:items-end"
    >
      {toasts.map((item) => {
        const isError = item.kind === 'error'
        const Icon = isError ? AlertCircle : CheckCircle2
        return (
          <div
            key={item.id}
            role={isError ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border bg-card px-4 py-3 text-sm shadow-lg ${
              isError ? 'border-red-200 text-red-700' : 'border-emerald-200 text-emerald-800'
            }`}
          >
            <Icon size={18} className="mt-0.5 flex-shrink-0" />
            <p className="flex-1 whitespace-pre-line">{item.error ? apiErr(item.error, t) : item.message}</p>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label={t('common.close')}
              className="-m-2 rounded-lg p-2 text-muted hover:bg-slate-100"
            >
              <X size={16} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
