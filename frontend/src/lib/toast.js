/** Tiny store so code outside React (query cache, API layer) can raise a toast. See components/Toaster. */
let toasts = []
let nextId = 1
const listeners = new Set()

const emit = () => listeners.forEach((fn) => fn())

function push(toast) {
  // A failing poll repeats every few seconds; show the same problem once.
  const same = toasts.find((x) => x.key === toast.key)
  if (same) return same.id
  const id = nextId++
  toasts = [...toasts, { ...toast, id }].slice(-4)
  emit()
  setTimeout(() => dismiss(id), toast.kind === 'error' ? 8000 : 3500)
  return id
}

export function dismiss(id) {
  toasts = toasts.filter((x) => x.id !== id)
  emit()
}

export const toast = {
  success: (message) => push({ kind: 'success', message, key: `s:${message}` }),
  error: (message) => push({ kind: 'error', message, key: `e:${message}` }),
  /** Translated when rendered, so callers do not need `t`. */
  apiError: (error) =>
    push({
      kind: 'error',
      error,
      key: `a:${error?.response?.data?.code ?? error?.response?.status ?? error?.message}`,
    }),
}

export const toastStore = {
  subscribe: (fn) => {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
  getSnapshot: () => toasts,
}
