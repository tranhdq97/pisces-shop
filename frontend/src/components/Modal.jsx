// Responsive dialog: bottom sheet on mobile, centered on desktop. Traps focus while open.
// Usage: <Modal open={open} onClose={() => setOpen(false)} title="Edit Item">...</Modal>

import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'
import { useT } from '../i18n'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Open dialogs, topmost last: only that one reacts to the keyboard. */
const stack = []

function useDialog(open, onClose) {
  const ref = useRef(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose })

  useEffect(() => {
    if (!open) return
    const dialog = ref.current
    const opener = document.activeElement
    stack.push(dialog)
    // Keep an autoFocus field focused; otherwise move focus into the dialog.
    if (!dialog.contains(document.activeElement)) dialog.focus()
    document.body.style.overflow = 'hidden'

    const onKeyDown = (e) => {
      if (stack.at(-1) !== dialog) return
      if (e.key === 'Escape') {
        onCloseRef.current?.()
        return
      }
      if (e.key !== 'Tab') return
      const items = [...dialog.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null)
      if (items.length === 0) return
      const active = document.activeElement
      const edge = e.shiftKey ? items[0] : items.at(-1)
      if (active === edge || active === dialog || !dialog.contains(active)) {
        e.preventDefault()
        ;(e.shiftKey ? items.at(-1) : items[0]).focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      stack.splice(stack.indexOf(dialog), 1)
      if (stack.length === 0) document.body.style.overflow = ''
      if (opener?.isConnected) opener.focus()
    }
  }, [open])

  return ref
}

export default function Modal({ open, onClose, title, children, maxWidth = 'max-w-lg', alwaysCenter = false }) {
  const { t } = useT()
  const titleId = useId()
  const ref = useDialog(open, onClose)

  if (!open) return null

  return (
    <div className={`fixed inset-0 z-50 flex ${alwaysCenter ? 'items-center p-4' : 'items-end sm:items-center sm:p-4'} justify-center`}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={`
          relative z-10 w-full ${maxWidth} outline-none
          bg-card ${alwaysCenter ? 'rounded-2xl' : 'rounded-t-2xl sm:rounded-2xl'} shadow-xl
          max-h-[90dvh] flex flex-col
        `}
      >
        <div className="flex items-center justify-between gap-3 pl-6 pr-3 py-2.5 border-b border-border">
          <h2 id={titleId} className="min-w-0 text-base font-semibold text-slate-800">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-muted hover:bg-slate-100 transition-colors"
          >
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain p-6 flex-1">{children}</div>
      </div>
    </div>
  )
}
